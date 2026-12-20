import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { BrowserSessions } from '../../access/src/browser-sessions.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { normalizeOrganizationName } from '../../runtime/src/installation.ts';
import { commitIntent, digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { exactDraft, ratifiedSource, saveDocumentDrafts } from './draft-history.ts';
import type { CompletionInput } from './draft-model.ts';
import { checkFoundingRevision, forbiddenClaim as forbidden, founderActor, readFoundingRecord as readRecord, sameOwner } from './records.ts';
import { completeBook, validateBook } from './book-records.ts';
import { checkedChambers } from './chapter-links.ts';
import { saveConfiguration } from './configuration-records.ts';
import { editingValues } from './setup-state.ts';
import { activateFoundingDraft } from './activate.ts';
import type { FoundingDraft, FoundingRecord, SaveSetupInput, SetupEditing, SetupState } from './model.ts';
import { setupDigest, type FoundingProof } from './proof.ts';

const setupPath = () => sitePath('founding-setup');
const signInPath = () => `${sitePath('sign-in')}?${new URLSearchParams({ provider: 'teamseed', continue: setupPath() })}`;
const validation = (message: string) => new OperationProblem(422, 'invalid_input', message);
const conflict = () => new OperationProblem(409, 'transition_conflict', 'This setup claim is unavailable.');
function accountLabel(proof: FoundingProof) {
  const label = `${proof.display_name} · ${proof.email}`;
  return [...label].length <= 240 ? label : proof.display_name;
}

function editor(draft: Omit<SetupEditing, 'accountLabel' | 'csrfToken'>, proof: FoundingProof): SetupEditing {
  return { ...draft, accountLabel: accountLabel(proof), csrfToken: proof.csrfToken };
}

export async function installationSetupState(db: Pool, workspaceId: string, proof: FoundingProof | null, participantId?: string): Promise<SetupState> {
  const record = await readRecord(db, workspaceId);
  if (record.state === 'completed' && record.receipt && (sameOwner(record, proof) || participantId === record.receipt.recordedById)) {
    return { state: 'completed', receipt: record.receipt };
  }
  if (record.state === 'legacy' || record.state === 'completed') return { state: 'configured', workspacePath: sitePath('workspace') };
  if (!proof) return { state: 'sign_in', signInPath: signInPath() };
  if (record.state === 'unclaimed') return { state: 'claim', accountLabel: accountLabel(proof), csrfToken: proof.csrfToken };
  return sameOwner(record, proof) ? editor(await editingValues(db, workspaceId, record), proof) : { state: 'unavailable', signInPath: signInPath() };
}

function intent(workspaceId: string, proof: FoundingProof, operationId: string, idempotencyKey: string) {
  return { workspaceId, actorId: founderActor(proof), targetId: workspaceId, operationId, idempotencyKey };
}

export async function claimInstallation(publishing: Pick<PublishingDataAccess, 'commitIntent'>, db: Pool, workspaceId: string, proof: FoundingProof, credential: string, key: string) {
  const credentialDigest = setupDigest(credential);
  const result = await commitIntent(publishing, db, { ...intent(workspaceId, proof, 'claimInstallationSetup', key),
    normalizedInput: { credentialDigest } }, {
    async authorize(tx) {
      const row = await readRecord(tx, workspaceId, true);
      if (row.state !== 'unclaimed' && (row.state !== 'claimed' || !sameOwner(row, proof))) throw conflict();
    },
    async execute(tx) {
      const { rows: [record] } = await tx.query<FoundingRecord>(`UPDATE installation_founding SET state = 'claimed', issuer = $2, subject = $3, redesigned = true,
        credential_digest = NULL, credential_expires_at = NULL, saved_at = clock_timestamp()
        WHERE workspace_id = $1 AND state = 'unclaimed' AND credential_digest = $4 AND credential_expires_at > clock_timestamp() RETURNING *`,
      [workspaceId, proof.issuer, proof.subject, credentialDigest]);
      if (!record) throw validation('The setup credential is unavailable. Ask your installation operator for a fresh credential.');
      return editingValues(tx, workspaceId, record);
    },
  });
  return editor(result, proof);
}

function normalizeDraft(draft: FoundingDraft): FoundingDraft {
  const organizationName = draft.organizationName === undefined ? undefined : normalizeOrganizationName(draft.organizationName);
  if (organizationName === null) throw validation('Enter a cooperative name on one line.');
  const purpose = draft.purposeAndObjectives;
  if (purpose && (!purpose.bodyMarkdown.trim() || new Set(purpose.objectives.map(item => item.id)).size !== purpose.objectives.length
    || purpose.objectives.some(item => !item.title.trim() || !item.bodyMarkdown.trim()))) {
    throw validation('Enter the purpose and a title and wording for each objective.');
  }
  const chambers = draft.chambers.map(chamber => {
    const name = normalizeOrganizationName(chamber.name);
    if (!name) throw validation('Enter each chamber name on one line.');
    return { ...chamber, name };
  });
  if (new Set(chambers.map(chamber => chamber.class)).size !== chambers.length) throw validation('Choose a distinct key for each chamber.');
  return { ...draft, chambers, ...(organizationName && { organizationName }) };
}

export async function saveInstallationDraft(publishing: Pick<PublishingDataAccess, 'commitIntent'>, db: Pool, workspaceId: string, proof: FoundingProof, input: SaveSetupInput, key: string) {
  const normalized = normalizeDraft(input.draft);
  const result = await commitIntent(publishing, db, { ...intent(workspaceId, proof, 'saveInstallationSetup', key),
    normalizedInput: { ...input, draft: normalized } }, {
    async authorize(tx) {
      const record = await readRecord(tx, workspaceId, true);
      if (!sameOwner(record, proof) || record.state !== 'claimed') throw forbidden();
    },
    async execute(tx) {
      const record = await readRecord(tx, workspaceId);
      checkFoundingRevision(record, input.expectedRevision);
      const previous = record.draft.bylaws;
      if (normalized.bylaws && digestJson(normalized.bylaws) !== digestJson(previous ?? null)) {
        if (!normalized.purposeAndObjectives) throw validation('Save the purpose before editing the bylaws.');
        validateBook(normalized.bylaws, previous);
        const newIds = normalized.bylaws.sections.filter(section => !previous?.sections.some(item => item.id === section.id)).map(section => section.id);
        const { rowCount } = await tx.query(`SELECT 1 FROM founding_document_drafts,
          jsonb_array_elements(snapshot->'document'->'sections') AS section WHERE workspace_id=$1 AND kind='bylaws'
          AND section->>'id'=ANY($2::text[]) LIMIT 1`, [workspaceId, newIds]);
        if (rowCount) throw validation('A removed section ID cannot be assigned to new wording.');
      }
      if (!normalized.bylaws && record.document_drafts.bylaws) throw validation('Keep the saved bylaw book.');
      const { documentDrafts, ratifications } = await saveDocumentDrafts(tx, workspaceId, record, { ...input, draft: normalized }, proof.display_name);
      const chambers = await checkedChambers(tx, workspaceId, normalized.chambers, record.draft.chambers, normalized.bylaws, documentDrafts.bylaws);
      const draft = { ...normalized, chambers };
      const configuration = input.votingConfiguration && await saveConfiguration(tx, workspaceId, proof.display_name,
        input.votingConfiguration, record, chambers, draft.bylaws, documentDrafts.bylaws);
      const configurationId = configuration?.id ?? record.configuration_id;
      const configurationApproval = input.configurationApproval !== undefined ? input.configurationApproval
        : configurationId === record.configuration_id ? record.configuration_approval : null;
      if (input.configurationApproval && (configurationId !== record.configuration_id ||
        input.configurationApproval.configurationId !== configurationId || !input.configurationApproval.approvalReference.trim())) {
        throw validation('Record approval against the exact saved voting configuration.');
      }
      if (digestJson([record.draft, record.document_drafts, record.ratifications, record.configuration_id, record.configuration_approval])
        === digestJson([draft, documentDrafts, ratifications, configurationId, configurationApproval])) return editingValues(tx, workspaceId, record);
      const { rows: [saved] } = await tx.query<FoundingRecord>(`UPDATE installation_founding SET draft=$2,
        document_drafts=$3, ratifications=$4, configuration_id=$5, configuration_approval=$6,
        revision=revision+1, saved_at=clock_timestamp() WHERE workspace_id=$1 RETURNING *`,
      [workspaceId, draft, documentDrafts, ratifications, configurationId, configurationApproval]);
      return editingValues(tx, workspaceId, saved);
    },
  });
  return editor(result, proof);
}

export async function completeInstallation(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'workspaces' | 'identities' | 'capabilityGrants'>, sessions: BrowserSessions, db: Pool, workspaceId: string, proof: FoundingProof, input: CompletionInput, key: string,
  sessionParticipantId?: string) {
  const receipt = await commitIntent(publishing, db, { ...intent(workspaceId, proof, 'completeInstallationSetup', key), normalizedInput: input }, {
    async authorize(tx) {
      const record = await readRecord(tx, workspaceId, true);
      if (!sameOwner(record, proof)) throw forbidden();
    },
    async execute(tx: PoolClient) {
      const record = await readRecord(tx, workspaceId);
      checkFoundingRevision(record, input.expectedRevision);
      const mismatch = () => new OperationProblem(409, 'version_conflict', 'Review the current founding inputs.', { currentRevision: record.revision });
      if ('votingPolicyDraftId' in input) {
        if (!record.receipt || record.receipt.recordedInputs || record.document_drafts.bylaws !== input.bylawsDraftId
          || record.document_drafts.voting_policy !== input.votingPolicyDraftId) throw mismatch();
        return record.receipt;
      }
      const current = await editingValues(tx, workspaceId, record);
      if (current.documentDrafts.bylaws !== input.bylawsDraftId || current.votingConfiguration?.id !== input.votingConfigurationId
        || current.chamberRegistrySha256 !== input.chamberRegistrySha256 || current.purposeAndObjectivesSha256 !== input.purposeAndObjectivesSha256) {
        throw mismatch();
      }
      if (record.receipt) return record.receipt;
      const { draft, configurationApproval, votingConfiguration } = current;
      if (current.nextStep !== 'review' || !draft.organizationName || !draft.purposeAndObjectives || !draft.bylaws
        || !completeBook(draft.bylaws) || draft.bylaws.sections.some(section => section.entryKind === 'notes' || section.entryKind === 'unclassified')
        || !votingConfiguration?.rules || configurationApproval?.configurationId !== votingConfiguration.id) {
        throw validation('Finish the founding inputs, resolve drafting notes, and record the exact voting configuration approval.');
      }
      const bylaws = await exactDraft(tx, workspaceId, 'bylaws', input.bylawsDraftId);
      const { rules } = votingConfiguration;
      const title = 'Voting policy';
      const policy = { title, summary: 'Organization-wide rules recorded at founding.',
        bodyMarkdown: '## Decision rule\n\n' + (rules.aggregation.method === 'chamber_consent' ? 'Chamber consent.' : 'Weighted chamber shares.')
          + '\n\nThe structured rules of this exact edition govern the participating chambers.',
        ratifiedOn: configurationApproval.approvedOn, ratificationReference: configurationApproval.approvalReference,
        sourceConfigurationId: votingConfiguration.id };
      await tx.query('UPDATE founding_draft_grants SET revoked_at=clock_timestamp() WHERE workspace_id=$1 AND revoked_at IS NULL', [workspaceId]);
      return activateFoundingDraft(publishing, tx, workspaceId, { organizationName: draft.organizationName, chambers: draft.chambers,
        bylaws: ratifiedSource(bylaws, record.ratifications), book: draft.bylaws, purpose: draft.purposeAndObjectives,
        purposeDigest: input.purposeAndObjectivesSha256, configuration: votingConfiguration, policy: { document: policy, rules } }, proof);

    },
  });
  if (sessionParticipantId === receipt.recordedById) return { receipt };
  const { founder_identity_id: id } = await readRecord(db, workspaceId);
  if (!id) throw conflict();
  return { receipt, session: await sessions.issue(receipt.recordedById,
    new Date(Date.now() + 8 * 60 * 60 * 1000), { id, logoutHint: proof.logout_hint }) };
}
