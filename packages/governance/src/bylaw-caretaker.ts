import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import { lockChamberRegistry } from '../../access/src/membership/chamber-registry.ts';
import { conflict, invalid, requireReason } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { amendmentConsent, type AmendmentConsent, type BylawAmendmentRule } from './voting-rules.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import type { Executor } from './proposal-records.ts';
import { effectiveVotingPolicy } from './voting-policy.ts';

type CommencementInput = { policyVersionId: string; commencedAt: string; reference: string };
type Commencement = CommencementInput & { recordedBy: string; recordedAt: string };
type ChamberActivation = { class: string; eligibleMembers: number; activatedAt: string | null };
type FoundingRule = { starts_at: Date; rule: BylawAmendmentRule & { caretaker: NonNullable<BylawAmendmentRule['caretaker']> } };

export async function initialCaretaker(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, workspaceId: string): Promise<FoundingRule | undefined> {
  const { rows: [record] } = await db.query<{ policy: string | null; bylaws: string | null }>(`
    SELECT receipt->'policy'->>'versionId' AS policy, receipt->'bylaws'->>'versionId' AS bylaws
    FROM installation_founding WHERE workspace_id = $1 AND state = 'completed'`, [workspaceId]);
  if (!record?.policy || !record.bylaws) return undefined;
  const editions = await publishing.versions.workspaceEditions<{ votingRules?: { bylawAmendment?: FoundingRule['rule'] } }>(
    db, workspaceId, [record.policy, record.bylaws]);
  const rule = editions.get(record.policy)?.content.votingRules?.bylawAmendment;
  const starts_at = editions.get(record.bylaws)?.effective_at;
  return rule?.caretaker && starts_at ? { rule, starts_at } : undefined;
}

function configuredChambers(rule: BylawAmendmentRule) {
  return JSON.stringify(rule.chambers.map(chamber => ({ class: chamber.class, weight_by: chamber.weightBy })));
}

async function activationHistory(db: Executor, workspaceId: string, founding: FoundingRule, at: Date): Promise<ChamberActivation[]> {
  const { rows } = await db.query<{ class: string; eligible_members: number; activated_at: Date | null }>(`WITH rules AS (
      SELECT * FROM jsonb_to_recordset($2) AS rule(class text, weight_by text)
    ), holders AS (
      SELECT m.* FROM memberships m JOIN rules ON rules.class=m.class WHERE m.workspace_id=$1
    ), instants AS (
      SELECT class, $3::timestamptz AS instant FROM rules
      UNION SELECT m.class, period.starts_at FROM holders m JOIN voting_membership_periods period ON period.membership_id=m.id
      UNION SELECT m.class, interest.effective_at FROM holders m JOIN membership_capital_interests interest ON interest.membership_id=m.id
      UNION SELECT m.class, r.created_at FROM holders m JOIN membership_representations r ON r.membership_id=m.id
      UNION SELECT m.class, v.verified_at FROM holders m JOIN voting_affiliation_periods v
        ON v.organization_id=m.organization_id AND v.verified_source=m.source
    )
    SELECT rule.class, current_count.total AS eligible_members, COALESCE(saved.activated_at, first_activation.instant) AS activated_at
    FROM rules rule
    LEFT JOIN bylaw_caretaker_activations saved ON saved.workspace_id=$1 AND saved.class=rule.class AND saved.activated_at<=$4
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS total FROM amendment_voting_members($1,$4,rule.class,rule.weight_by)
    ) current_count
    LEFT JOIN LATERAL (
      SELECT instant FROM instants
      WHERE class=rule.class AND instant BETWEEN $3 AND $4 AND saved.activated_at IS NULL
        AND (SELECT count(*) FROM amendment_voting_members($1,instant,rule.class,rule.weight_by)) >= $5
      ORDER BY instant LIMIT 1
    ) first_activation ON true`, [workspaceId, configuredChambers(founding.rule), founding.starts_at, at, founding.rule.caretaker.minimumEligibleMembers]);
  return rows.map(row => ({ class: row.class, eligibleMembers: row.eligible_members, activatedAt: row.activated_at?.toISOString() ?? null }));
}

async function readCommencement(db: Executor, workspaceId: string): Promise<Commencement | null> {
  const { rows: [row] } = await db.query<{ policy_version_id: string; commenced_at: Date; reference: string; recorded_by: string; recorded_at: Date }>(
    'SELECT * FROM bylaw_caretaker_commencement WHERE workspace_id=$1', [workspaceId]);
  return row ? { policyVersionId: row.policy_version_id, commencedAt: row.commenced_at.toISOString(), reference: row.reference,
    recordedBy: row.recorded_by, recordedAt: row.recorded_at.toISOString() } : null;
}

export function commencementAnniversary(value: string) {
  const time = new Date(value);
  const month = time.getUTCMonth();
  time.setUTCFullYear(time.getUTCFullYear() + 1);
  if (time.getUTCMonth() !== month) time.setUTCDate(0);
  return time.toISOString();
}

async function caretakerAt(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, workspaceId: string, at: Date) {
  const founding = await initialCaretaker(publishing, db, workspaceId);
  if (!founding || founding.starts_at > at) return null;
  const [commencement, chambers] = await Promise.all([readCommencement(db, workspaceId), activationHistory(db, workspaceId, founding, at)]);
  // A commencement recorded after opening may establish the date for future
  // ballots. It must not retroactively change evidence of an earlier opening.
  const knownCommencement = commencement && new Date(commencement.recordedAt) <= at ? commencement : null;
  const anniversary = knownCommencement ? commencementAnniversary(knownCommencement.commencedAt) : null;
  const activations = chambers.flatMap(chamber => chamber.activatedAt ? [chamber.activatedAt] : []).sort();
  const allActive = activations.length === founding.rule.chambers.length ? activations.at(-1)! : null;
  const endsAt = [anniversary, allActive].filter((instant): instant is string => instant !== null).sort()[0] ?? null;
  return { rule: founding.rule, commencement: knownCommencement, startsAt: founding.starts_at.toISOString(), endsAt, chambers };
}

export async function preserveInitialCaretaker(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, workspaceId: string, rule: BylawAmendmentRule | undefined, at: Date) {
  const caretaker = await caretakerAt(publishing, db, workspaceId, at);
  if (!caretaker && rule?.caretaker) throw invalid('Caretaker voting can only be enabled in the initial founding policy.');
  if (!caretaker) return;
  const ended = caretaker.endsAt && new Date(caretaker.endsAt) <= at;
  if (ended && !rule?.caretaker) return;
  const initial = caretaker.rule;
  if (!rule || rule.caretaker?.minimumEligibleMembers !== initial.caretaker.minimumEligibleMembers || !sameChamberSet(initial, rule)) {
    throw invalid('Keep the initial caretaker chambers and minimum until the exception ends.');
  }
}

function sameChamberSet(left: BylawAmendmentRule, right: BylawAmendmentRule) {
  const keys = new Set(right.chambers.map(chamber => chamber.class));
  return keys.size === left.chambers.length && left.chambers.every(chamber => keys.has(chamber.class));
}

function assessment(rule: BylawAmendmentRule, caretaker: Awaited<ReturnType<typeof caretakerAt>>, at: Date, status: AmendmentConsent['status']) {
  const phase = caretaker && (!caretaker.endsAt || new Date(caretaker.endsAt) > at) ? 'caretaker' : 'standard';
  return amendmentConsent(rule, status, phase, at.toISOString(),
    caretaker?.chambers.filter(chamber => chamber.activatedAt).map(chamber => chamber.class) ?? []);
}

export async function persistCaretakerActivations(db: Executor, workspaceId: string, chambers: ChamberActivation[]) {
  const eligible = chambers.filter(chamber => chamber.activatedAt);
  if (!eligible.length) return;
  await db.query(`INSERT INTO bylaw_caretaker_activations (workspace_id,class,activated_at)
    SELECT $1, class, "activatedAt" FROM jsonb_to_recordset($2) AS row(class text, "activatedAt" timestamptz)
    ON CONFLICT (workspace_id,class) DO NOTHING`, [workspaceId, JSON.stringify(eligible)]);
}

export async function recordPendingCaretakerActivations(publishing: Pick<PublishingDataAccess, 'versions'>, pool: Pool, workspaceId: string) {
  if (!await initialCaretaker(publishing, pool, workspaceId)) return;
  await inTransaction(pool, async db => {
    await lockChamberRegistry(db, workspaceId);
    const now = new Date();
    const state = await caretakerAt(publishing, db, workspaceId, now);
    if (state) await persistCaretakerActivations(db, workspaceId, state.chambers);
  });
}

export async function assessAmendment(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, workspaceId: string, rule: BylawAmendmentRule, at: Date, status: 'projected' | 'frozen') {
  const caretaker = rule.caretaker ? await caretakerAt(publishing, db, workspaceId, at) : null;
  if (status === 'frozen' && caretaker) await persistCaretakerActivations(db, workspaceId, caretaker.chambers);
  return assessment(rule, caretaker, at, status);
}

function requireCaretakerAdmin(actor: Principal) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'authority:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Workspace-wide administration is required.');
  }
}

export async function getBylawAmendmentCaretaker(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, at = new Date()) {
  requireCaretakerAdmin(actor);
  const policy = await effectiveVotingPolicy(publishing, db, actor, at);
  if (!policy) throw unavailableRecord();
  const caretaker = policy.rules.bylawAmendment?.caretaker && await caretakerAt(publishing, db, actor.workspaceId, at);
  if (!caretaker) return { policyVersionId: policy.id, caretaker: null };
  return { policyVersionId: policy.id, caretaker: { commencement: caretaker.commencement, startsAt: caretaker.startsAt,
    endsAt: caretaker.endsAt, chambers: caretaker.chambers,
    assessment: assessment(policy.rules.bylawAmendment!, caretaker, at, 'projected') } };
}

export function recordBylawAmendmentCommencement(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions'>, pool: Pool, actor: Principal, input: CommencementInput, key: string) {
  const instant = new Date(input.commencedAt);
  if (!Number.isFinite(instant.getTime())) throw invalid('Enter a valid commencement instant.');
  const normalized = { ...input, commencedAt: instant.toISOString(), reference: requireReason(input.reference) };
  return commitIntent<Commencement>(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id,
    operationId: 'recordBylawAmendmentCommencement', targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: normalized }, {
    async authorize() { requireCaretakerAdmin(actor); },
    async execute(db: PoolClient) {
      const { rows: [pin] } = await db.query<{ document_id: string }>(`SELECT policy.document_id FROM cooperative_voting_policies policy
        WHERE policy.workspace_id=$1`, [actor.workspaceId]);
      if (pin && !await publishing.versions.lockWorkspaceDocument(db, actor.workspaceId, pin.document_id)) throw unavailableRecord();
      await lockChamberRegistry(db, actor.workspaceId);
      const now = new Date();
      const policy = await effectiveVotingPolicy(publishing, db, actor, now);
      if (!pin || !policy) throw unavailableRecord();
      if (policy.id !== input.policyVersionId) throw conflict('The designated voting policy has changed.');
      const caretaker = await caretakerAt(publishing, db, actor.workspaceId, now);
      if (!caretaker) throw unavailableRecord();
      if (caretaker.commencement) throw conflict('Business commencement has already been recorded.');
      if (instant < new Date(caretaker.startsAt) || instant > now) throw invalid('Commencement must be between founding effectiveness and the present.');
      await db.query(`INSERT INTO bylaw_caretaker_commencement (workspace_id,policy_version_id,commenced_at,reference,recorded_by,recorded_at)
        VALUES ($1,$2,$3,$4,$5,$6)`, [actor.workspaceId, policy.id, instant, normalized.reference, actor.id, now]);
      await persistCaretakerActivations(db, actor.workspaceId, caretaker.chambers);
      await appendWorkEvent(db, actor.workspaceId, actor.id, { event: 'policy.bylaw_commencement_recorded', result: 'recorded',
        documentId: pin.document_id, target: { kind: 'document', id: pin.document_id, versionId: policy.id } });
      return { ...normalized, recordedBy: actor.id, recordedAt: now.toISOString() };
    },
  });
}
