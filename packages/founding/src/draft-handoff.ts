import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { validateVotingRules, votingChamberKeys } from '../../governance/src/voting-rules.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { commitIntent, digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { FoundingProof } from './proof.ts';
import { exactDraft, readDraftOwner } from './draft-history.ts';
import { completeBook } from './book-records.ts';
import { registryDigest } from './configuration-records.ts';
import { applyClauseChanges, draftValidation, indexDraftSections } from './draft-sections.ts';
import { checkFoundingRevision, founderActor, readFoundingRecord, requireClaim, type FoundingDb } from './records.ts';
import type { DraftContent, DraftKind, FoundingGrantInput, Grant, Handoff, Snapshot, Suggestion, Suggestions } from './draft-model.ts';

type GrantRow = { payload: Grant; revoked_at: Date | null; expired: boolean; used: boolean };
const requestTime = () => visualReferenceTime() ?? new Date();
const grantProjection = (parameter: number) => `g.payload, g.revoked_at, g.expires_at <= $${parameter} AS expired,
  EXISTS (SELECT 1 FROM founding_draft_suggestions s WHERE s.workspace_id=g.workspace_id AND s.grant_id=g.id) AS used`;

function projectGrant(row: GrantRow): Grant {
  const { payload, revoked_at, expired, used } = row;
  return revoked_at ? { ...payload, state: 'revoked', revokedAt: revoked_at.toISOString() }
    : { ...payload, state: expired ? 'expired' : used ? 'submitted' : 'active' };
}

async function audit(db: FoundingDb, workspace: string, event: string, actor: string, id: string) {
  await db.query('INSERT INTO founding_draft_events (workspace_id,event,actor_id,target_id) VALUES ($1,$2,$3,$4)', [workspace, event, actor, id]);
}

export function createDraftHandoff(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, workspace: string, config: LocalConfig) {
  const agents = config.foundingDraftAgents.filter(agent => agent.enabled);
  const { issuer } = config;
  const intent = (proof: FoundingProof, operationId: string, idempotencyKey: string, targetId = workspace) =>
    ({ workspaceId: workspace, actorId: founderActor(proof), operationId, idempotencyKey, targetId });

  async function read(proof: FoundingProof | null, suggestionId?: string): Promise<Handoff> {
    const record = await readDraftOwner(pool, workspace, proof);
    const [{ rows: [grant] }, { rows: [suggestion] }] = await Promise.all([
      pool.query<GrantRow>(`SELECT ${grantProjection(2)} FROM founding_draft_grants g WHERE workspace_id=$1
        ORDER BY issued_at DESC,id DESC LIMIT 1`, [workspace, requestTime()]),
      pool.query<{ suggestion: Suggestion }>(`SELECT suggestion FROM founding_draft_suggestions WHERE workspace_id=$1 AND ($2::text IS NULL OR id=$2)
        ORDER BY submitted_at DESC,id DESC LIMIT 1`, [workspace, suggestionId ?? null]),
    ]);
    if (suggestionId && !suggestion) throw unavailableRecord();
    return { currentRevision: record.revision, currentDrafts: record.document_drafts,
      currentVotingConfigurationBase: record.draft.chambers.length ? { configurationId: record.configuration_id,
        chamberRegistrySha256: registryDigest(record.draft.chambers) } : null, grant: grant ? projectGrant(grant) : null,
      suggestion: suggestion?.suggestion ?? null, agents: agents.map(({ id, label }) => ({ id, label })) };
  }

  function authorize(proof: FoundingProof, input: FoundingGrantInput, key: string) {
    return commitIntent(publishing, pool, { ...intent(proof, 'createFoundingDraftGrant', key), normalizedInput: input }, {
      async authorize(tx) { await requireClaim(tx, workspace, proof, { lock: true }); },
      async execute(tx) {
        const record = await readFoundingRecord(tx, workspace);
        checkFoundingRevision(record, input.expectedRevision);
        const agent = agents.find(row => row.id === input.agentId);
        if (!agent) throw unavailableRecord();
        if (input.documents.includes('bylaws') && !record.draft.purposeAndObjectives) throw draftValidation('Save the purpose before authorizing a bylaw suggestion.');
        if (input.documents.includes('voting_configuration') && (!record.draft.chambers.length || !record.draft.bylaws ||
          !('sections' in record.draft.bylaws) || !completeBook(record.draft.bylaws))) {
          throw draftValidation('Save the bylaws and chambers before authorizing a configuration suggestion.');
        }
        const issued = requestTime();
        const { rows: ongoing } = await tx.query(`SELECT 1 FROM founding_draft_grants g WHERE workspace_id=$1
          AND revoked_at IS NULL AND expires_at > $2 AND NOT EXISTS
            (SELECT 1 FROM founding_draft_suggestions s WHERE s.workspace_id=g.workspace_id AND s.grant_id=g.id) LIMIT 1`, [workspace, issued]);
        if (ongoing.length) throw new OperationProblem(409, 'transition_conflict', 'Revoke the current grant before creating another.');
        const grant: Grant = { id: 'founding_grant_' + randomUUID(), agent: { id: agent.id, label: agent.label },
          baseRevision: record.revision, documents: input.documents, baseDrafts: {
            bylaws: input.documents.includes('bylaws') ? record.document_drafts.bylaws : null,
            voting_policy: null,
          }, ...(input.documents.includes('voting_configuration') && { votingConfigurationBase: {
            configurationId: record.configuration_id, chamberRegistrySha256: registryDigest(record.draft.chambers),
          } }), issuedAt: issued.toISOString(), expiresAt: new Date(issued.getTime() + 30 * 60 * 1000).toISOString(), state: 'active',
          chambers: record.draft.chambers.map(({ class: key, name }) => ({ class: key, name })) };
        await tx.query(`INSERT INTO founding_draft_grants (workspace_id,id,agent_id,issuer,client_id,subject,issued_at,expires_at,payload)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [workspace, grant.id, agent.id, issuer.href, agent.clientId, agent.subject, grant.issuedAt, grant.expiresAt, grant]);
        await audit(tx, workspace, 'founding.grant_issued', founderActor(proof), grant.id);
        return grant;
      },
    });
  }

  function revoke(proof: FoundingProof, grantId: string, key: string) {
    return commitIntent(publishing, pool, { ...intent(proof, 'revokeFoundingDraftGrant', key, grantId), normalizedInput: {} }, {
      async authorize(tx) { await requireClaim(tx, workspace, proof, { lock: true }); },
      async execute(tx) {
        const changed = await tx.query(`UPDATE founding_draft_grants SET revoked_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2 AND revoked_at IS NULL`,
          [workspace, grantId]);
        const { rows: [row] } = await tx.query<GrantRow>(`SELECT ${grantProjection(3)} FROM founding_draft_grants g WHERE workspace_id=$1 AND id=$2`,
          [workspace, grantId, requestTime()]);
        if (!row) throw unavailableRecord();
        if (changed.rowCount) await audit(tx, workspace, 'founding.grant_revoked', founderActor(proof), grantId);
        return projectGrant(row);
      },
    });
  }

  function submit(actor: Principal, grantId: string, input: Suggestions, key: string) {
    async function authorized(tx: FoundingDb) {
      const record = await readFoundingRecord(tx, workspace, true);
      const { foundingCredential, id } = actor;
      if (record.state !== 'claimed' || !foundingCredential || actor.workspaceId !== workspace) throw unavailableRecord();
      const { rows: [row] } = await tx.query<GrantRow>(`SELECT ${grantProjection(7)} FROM founding_draft_grants g
        WHERE workspace_id=$1 AND id=$2 AND agent_id=$3 AND issuer=$4 AND client_id=$5 AND subject=$6`,
      [workspace, grantId, id, foundingCredential.issuer, foundingCredential.clientId, foundingCredential.subject, requestTime()]);
      if (!row || row.expired || row.revoked_at) throw unavailableRecord();
      return row;
    }
    return commitIntent(publishing, pool, { workspaceId: workspace, actorId: actor.id, operationId: 'submitFoundingDraftSuggestion',
      targetId: grantId, idempotencyKey: key, normalizedInput: input }, {
      async authorize(tx) { await authorized(tx); },
      async execute(tx) {
        const { payload: grant, used } = await authorized(tx);
        if (used) throw new OperationProblem(409, 'transition_conflict', 'This grant already submitted a suggestion.');
        const suggestion = await buildSuggestion(tx, workspace, grant, input);
        const { receipt } = suggestion;
        await tx.query(`INSERT INTO founding_draft_suggestions (workspace_id,grant_id,id,submitted_at,suggestion)
          VALUES ($1,$2,$3,$4,$5)`, [workspace, grant.id, receipt.id, receipt.submittedAt, suggestion]);
        await audit(tx, workspace, 'founding.suggestion_received', actor.id, receipt.id);
        return receipt;
      },
    });
  }
  return { read, authorize, revoke, submit };
}

async function buildSuggestion(db: FoundingDb, workspace: string, grant: Grant, input: Suggestions): Promise<Suggestion> {
  const candidates: Suggestion['candidates'] = {};
  async function base(kind: DraftKind, submitted: string | null) {
    if (!grant.documents.includes(kind) || grant.baseDrafts[kind] !== submitted) throw draftValidation('The suggestion does not match the granted draft.');
    return submitted ? exactDraft(db, workspace, kind, submitted) : undefined;
  }
  function document(value: NonNullable<Suggestions['bylaws'] | Suggestions['policy']>, prior: Snapshot | undefined): DraftContent {
    if ('document' in value) {
      const { document: wording } = value;
      if (!wording.title.trim() || !wording.summary.trim() || !wording.bodyMarkdown.trim()) throw draftValidation('Provide a title, summary, and wording.');
      return { ...wording, sections: indexDraftSections(wording.bodyMarkdown, prior?.document.sections) };
    }
    if (!prior) throw draftValidation('Submit a complete document when there is no saved draft.');
    return value.changes ? applyClauseChanges(prior.document, value.changes) : prior.document;
  }
  if (input.bylaws) candidates.bylaws = document(input.bylaws, await base('bylaws', input.bylaws.baseDraftId));
  if (input.policy) {
    const prior = await base('voting_policy', input.policy.baseDraftId);
    const rules = input.policy.rules ?? prior?.votingRules;
    if (!rules) throw draftValidation('Provide voting rules for the initial policy.');
    validateVotingRules(rules);
    if (votingChamberKeys(rules).some(key => !grant.chambers.some(chamber => chamber.class === key))) throw draftValidation('Use the chambers pinned to the grant.');
    candidates.voting_policy = { document: document(input.policy, prior), rules };
  }
  if (input.votingConfiguration) {
    const { base: supplied, rules } = input.votingConfiguration;
    if (!grant.documents.includes('voting_configuration') || !grant.votingConfigurationBase ||
      digestJson(supplied) !== digestJson(grant.votingConfigurationBase)) throw draftValidation('The suggestion does not match the granted configuration.');
    validateVotingRules(rules);
    if (votingChamberKeys(rules).some(key => !grant.chambers.some(chamber => chamber.class === key))) throw draftValidation('Use the chambers pinned to the grant.');
    candidates.votingConfiguration = rules;
  }
  const id = 'suggestion_' + randomUUID();
  const reviewPath = sitePath('founding-setup') + '?' + new URLSearchParams({ step: input.bylaws || input.policy ? 'bylaws' : 'voting-policy', handoff: id });
  return { receipt: { id, grantId: grant.id, agent: grant.agent, baseRevision: grant.baseRevision, baseDrafts: grant.baseDrafts,
    ...(input.votingConfiguration && { votingConfigurationBase: grant.votingConfigurationBase }), submittedAt: requestTime().toISOString(), reviewPath }, content: input, candidates };
}

export async function canDiscoverFoundingDraft(db: FoundingDb, principal: Principal) {
  const credential = principal.foundingCredential;
  if (!credential) return false;
  const { rows } = await db.query(`SELECT 1 FROM founding_draft_grants g JOIN installation_founding f USING (workspace_id)
    WHERE g.workspace_id=$1 AND g.agent_id=$2 AND g.issuer=$3 AND g.client_id=$4 AND g.subject=$5
    AND f.state='claimed' AND g.revoked_at IS NULL AND g.expires_at > $6 LIMIT 1`,
  [principal.workspaceId, principal.id, credential.issuer, credential.clientId, credential.subject, requestTime()]);
  return rows.length > 0;
}
