import type { Principal } from '../principal.ts';
import type { Executor } from './records.ts';

export type Money = { amount: string; currency: string };
type Level = { id: string; label: string; policyVersionId: string; effectiveAt: string };
type Totals = { netSpend: Money[] | null; netIncome: Money[] | null; publicContributions: number | null };
export type Snapshot = Totals & { periodStart: string; level: Level | null };
type SyncState = 'unlinked' | 'syncing' | 'current' | 'delayed' | 'verification_required';
type SyncStatus = { state: SyncState; checkedAt: string | null };
export type Activity = Totals & { sync: SyncStatus; periodStart: string | null; asOf: string | null; level: Level | null };
export type ActivityRow = { sync_state?: Exclude<SyncState, 'unlinked'> | null; checked_at?: Date | null;
  as_of?: Date | null; snapshot?: Snapshot | null };

type Attempt = { checkedAt: string } & (
  { state: 'current'; asOf: string; snapshot: Snapshot } |
  { state: 'syncing' | 'delayed' | 'verification_required' }
);

export async function recordPlatfolioActivity(db: Executor, workspaceId: string, membershipId: string, attempt: Attempt) {
  const verified = attempt.state === 'current' ? attempt : null;
  await db.query(`INSERT INTO platfolio_membership_activity AS recorded (membership_id, sync_state, checked_at, as_of, snapshot)
    SELECT id, $3, $4, $5, $6 FROM memberships WHERE id = $1 AND workspace_id = $2 AND source = 'platfolio'
    ON CONFLICT (membership_id) DO UPDATE SET sync_state = EXCLUDED.sync_state, checked_at = EXCLUDED.checked_at,
      as_of = COALESCE(EXCLUDED.as_of, recorded.as_of), snapshot = COALESCE(EXCLUDED.snapshot, recorded.snapshot)
    WHERE EXCLUDED.checked_at > recorded.checked_at
      AND (EXCLUDED.as_of IS NULL OR recorded.as_of IS NULL OR EXCLUDED.as_of >= recorded.as_of)`,
  [membershipId, workspaceId, attempt.state, attempt.checkedAt, verified?.asOf ?? null, verified ? JSON.stringify(verified.snapshot) : null]);
}

type SourceAuthorization = { participantId: string; authorized: boolean; checkedAt: string; evidenceRef: string };

export async function recordPlatfolioActivityAuthorization(db: Executor, workspaceId: string, membershipId: string, authorization: SourceAuthorization) {
  await db.query(`INSERT INTO platfolio_activity_authorizations AS recorded
      (membership_id, participant_id, authorized, checked_at, evidence_ref)
    SELECT id, $3, $4, $5, $6 FROM memberships WHERE id = $1 AND workspace_id = $2
      AND source = 'platfolio' AND class IN ('customer', 'supplier') AND organization_id IS NOT NULL
    ON CONFLICT (membership_id, participant_id) DO UPDATE SET authorized = EXCLUDED.authorized,
      checked_at = EXCLUDED.checked_at, evidence_ref = EXCLUDED.evidence_ref
    WHERE EXCLUDED.checked_at > recorded.checked_at`,
  [membershipId, workspaceId, authorization.participantId, authorization.authorized, authorization.checkedAt, authorization.evidenceRef]);
}

export async function authorizedAffiliationActivity(db: Executor, actor: Principal, holdingIds: string[]) {
  if (actor.kind !== 'human' || !holdingIds.length) return new Map<string, Activity>();
  const { rows } = await db.query<ActivityRow & { membership_id: string; class: 'customer' | 'supplier' }>(`
    SELECT m.id AS membership_id, m.class, a.sync_state, a.checked_at, a.as_of, a.snapshot
    FROM memberships m JOIN platfolio_membership_activity a ON a.membership_id = m.id
    JOIN platfolio_activity_authorizations access ON access.membership_id = m.id AND access.participant_id = $2
    WHERE m.workspace_id = $1 AND m.id = ANY($3::text[]) AND m.source = 'platfolio' AND m.class IN ('customer', 'supplier')
      AND access.authorized AND access.checked_at <= CURRENT_TIMESTAMP AND a.as_of <= CURRENT_TIMESTAMP AND a.snapshot IS NOT NULL`,
  [actor.workspaceId, actor.id, holdingIds]);
  return new Map(rows.map((row) => {
    const activity = projectActivity(row);
    return [row.membership_id, row.class === 'supplier' ? { ...activity, netSpend: null }
      : { ...activity, netIncome: null, publicContributions: null }];
  }));
}

type AccountCheck = { state: Exclude<SyncState, 'unlinked'>; checkedAt: string };

export async function recordPlatfolioAccountCheck(db: Executor, workspaceId: string, participantId: string, check: AccountCheck) {
  await db.query(`INSERT INTO platfolio_account_checks AS recorded (workspace_id, participant_id, sync_state, checked_at, verified_at)
    VALUES ($1,$2,$3,$4,CASE WHEN $3 = 'current' THEN $4::timestamptz END)
    ON CONFLICT (workspace_id, participant_id) DO UPDATE SET sync_state = EXCLUDED.sync_state,
      checked_at = EXCLUDED.checked_at, verified_at = COALESCE(EXCLUDED.verified_at, recorded.verified_at)
    WHERE EXCLUDED.checked_at > recorded.checked_at`, [workspaceId, participantId, check.state, check.checkedAt]);
}

export function projectActivity(row: ActivityRow): Activity {
  return {
    sync: { state: row.sync_state ?? 'syncing', checkedAt: row.checked_at?.toISOString() ?? null },
    periodStart: row.snapshot?.periodStart ?? null, asOf: row.as_of?.toISOString() ?? null,
    netSpend: row.snapshot?.netSpend ?? null, netIncome: row.snapshot?.netIncome ?? null,
    publicContributions: row.snapshot?.publicContributions ?? null, level: row.snapshot?.level ?? null,
  };
}

const attentionOrder: SyncState[] = ['verification_required', 'delayed', 'syncing', 'current'];

export async function readAccountActivity(db: Executor, workspaceId: string, participantId: string, linked: boolean, activities: Activity[]): Promise<SyncStatus> {
  if (!linked) return { state: 'unlinked', checkedAt: null };
  const { rows: [check] } = await db.query<{ sync_state: AccountCheck['state']; checked_at: Date; verified_at: Date | null }>(
    'SELECT sync_state, checked_at, verified_at FROM platfolio_account_checks WHERE workspace_id = $1 AND participant_id = $2',
    [workspaceId, participantId]);
  if (check) return { state: check.verified_at ? check.sync_state : 'syncing', checkedAt: check.checked_at.toISOString() };
  return accountActivity(linked, activities);
}

export function accountActivity(linked: boolean, activities: Activity[]): SyncStatus {
  if (!linked) return { state: 'unlinked', checkedAt: null };
  const checkedAt = activities.map(({ sync }) => sync.checkedAt ?? '').sort().at(-1) || null;
  const state = attentionOrder.find((status) => activities.some(({ sync }) => sync.state === status)) ?? 'syncing';
  return { state, checkedAt };
}

// The fixture mapper uses whole USD thresholds on decimal source strings and ignores other currencies.
export function sampleMembershipLevel(chamber: 'customer' | 'supplier', totals: Totals, effectiveAt: string): Level | null {
  const money = chamber === 'customer' ? totals.netSpend : totals.netIncome;
  const usd = money?.find(({ currency }) => currency === 'USD')?.amount ?? '0';
  const units = BigInt(usd.split('.')[0]);
  const contributions = chamber === 'supplier' ? totals.publicContributions ?? 0 : 0;
  const level = units >= 5_000n || contributions >= 10 ? 2 : units >= 100n || contributions >= 1 ? 1 : 0;
  return level ? { id: `sample_level_${level}`, label: `Sample Level ${level}`, policyVersionId: 'fixture_membership_mapping_v1', effectiveAt } : null;
}
