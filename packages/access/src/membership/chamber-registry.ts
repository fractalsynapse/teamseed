import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { sitePath } from '../../../contracts/src/site.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { normalizeOrganizationName } from '../../../runtime/src/installation.ts';
import { OperationProblem, unavailableRecord, type ChamberArchiveBlocker, type ChamberPolicyReference } from '../../../runtime/src/problem.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import { invalid, membershipPage, type Executor, type PageInput, type Revision } from './records.ts';

export type AdmissionMode = 'administrator_review' | 'recorded_governance_decision';
type ChamberState = 'active' | 'archived';
type ChamberSource = 'teamseed_invitation' | 'employee_system' | 'platfolio' | 'investor_admission';
type ChamberRow = {
  workspace_id: string; id: string; class: string; name: string; state: ChamberState; source: ChamberSource;
  admission_mode: AdmissionMode | null; revision: number; updated_at: Date;
};
type ChamberCreate = { name: string; admissionMode: AdmissionMode };
type ChamberUpdate = Revision & Partial<ChamberCreate> & { state?: 'archived' };
type PolicyCoverage = {
  id: string; document_id: string; classes: string[]; effective_at: Date; title: string; number: number;
  team_id: string | null; visibility: 'organization' | 'team';
};

function requireWorkspaceAuthority(actor: Principal, capability: 'authority:admin' | 'membership:admin') {
  if (actor.kind !== 'human' || !scopedCapability(actor, capability, null)) {
    throw new OperationProblem(403, 'not_authorized', 'This operation requires workspace-wide authority.');
  }
}

export async function lockChamberRegistry(transaction: PoolClient, workspaceId: string) {
  await transaction.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(['chamber-registry', workspaceId])]);
}

export async function chamberRows(db: Executor, workspaceId: string, includeArchived = false) {
  const { rows } = await db.query<ChamberRow>(`SELECT * FROM workspace_chambers
    WHERE workspace_id = $1 AND ($2 OR state = 'active')
    ORDER BY legacy_position NULLS LAST, lower(name) COLLATE "C", class COLLATE "C"`, [workspaceId, includeArchived]);
  return rows;
}

export async function registeredChamber(db: Executor, workspaceId: string, chamberClass: string) {
  const { rows: [row] } = await db.query<ChamberRow>(
    "SELECT * FROM workspace_chambers WHERE workspace_id = $1 AND class = $2 AND state = 'active'", [workspaceId, chamberClass]);
  return row;
}

export async function requireRegisteredVotingChambers(db: Executor, workspaceId: string, classes: readonly string[]) {
  const known = new Set((await chamberRows(db, workspaceId)).map(row => row.class));
  if (classes.some(chamber => !known.has(chamber))) throw invalid('Voting rules must use active chambers in this cooperative.');
}

async function chamberById(db: Executor, workspaceId: string, id: string) {
  const { rows: [row] } = await db.query<ChamberRow>('SELECT * FROM workspace_chambers WHERE workspace_id = $1 AND id = $2', [workspaceId, id]);
  if (!row) throw unavailableRecord();
  return row;
}

async function policyCoverage(db: Executor, workspaceId: string, at: Date) {
  const { rows } = await db.query<PolicyCoverage>(`SELECT e.id, e.document_id, a.effective_at, e.number,
      e.content ->> 'title' AS title, book.team_id, book.visibility,
      ARRAY(SELECT rule->>'class' FROM jsonb_array_elements(e.content->'votingRules'->'chambers') rule) AS classes
    FROM cooperative_voting_policies p
    JOIN governance_books book ON book.id = p.document_id AND book.workspace_id = p.workspace_id
    JOIN governance_adoptions a ON a.document_id = p.document_id
    JOIN governance_editions e ON e.id = a.version_id
    WHERE p.workspace_id = $1 AND (a.effective_at > $2 OR a.effective_at = (
      SELECT max(previous.effective_at) FROM governance_adoptions previous
      WHERE previous.document_id = p.document_id AND previous.effective_at <= $2))
    ORDER BY a.effective_at, e.id`, [workspaceId, at]);
  return { inForce: rows.find(row => row.effective_at <= at), future: rows.filter(row => row.effective_at > at) };
}

function policyReference(actor: Principal, policy?: PolicyCoverage): ChamberPolicyReference | undefined {
  if (!policy?.title || !scopedCapability(actor, 'policies:read', null)
    || !scopedCapability(actor, 'knowledge:read', policy.team_id)
    || (policy.visibility === 'team' && (!policy.team_id || !actor.teamIds.includes(policy.team_id)))) return;
  return { title: policy.title, editionNumber: policy.number, effectiveAt: policy.effective_at.toISOString(),
    path: sitePath('document-version', { documentId: policy.document_id, versionId: policy.id }) };
}

function projectChamber(row: ChamberRow, actor: Principal, inForce?: PolicyCoverage) {
  const governingPolicy = policyReference(actor, inForce);
  return { id: row.id, class: row.class, name: row.name, state: row.state, source: row.source, admissionMode: row.admission_mode,
    revision: row.revision, updatedAt: row.updated_at.toISOString(), policyInForce: inForce?.classes.includes(row.class) ?? false,
    ...(governingPolicy && { governingPolicy }), path: sitePath('admin-chamber', { chamberId: row.id }) };
}

async function archiveBlockers(db: Executor, actor: Principal, row: ChamberRow, coverage: Awaited<ReturnType<typeof policyCoverage>>, at: Date) {
  if (row.state === 'archived') return [];
  const { rows: [counts] } = await db.query<{ holdings: number; invitations: number }>(`SELECT
    (SELECT count(*)::int FROM memberships WHERE workspace_id = $1 AND class = $2 AND state = 'active') AS holdings,
    (SELECT count(*)::int FROM membership_invitations WHERE workspace_id = $1 AND class = $2 AND state = 'pending' AND expires_at > $3) AS invitations`,
  [row.workspace_id, row.class, at]);
  const blockers: ChamberArchiveBlocker[] = [];
  const memberships = scopedCapability(actor, 'membership:admin', null) ? sitePath('admin-memberships') : undefined;
  if (counts.holdings) blockers.push({ kind: 'active_holdings', count: counts.holdings,
    ...(memberships && { path: memberships + '?' + new URLSearchParams({ class: row.class, state: 'active' }) }) });
  if (counts.invitations) blockers.push({ kind: 'pending_invitations', count: counts.invitations,
    ...(memberships && { path: memberships + '?' + new URLSearchParams({ invitations: '1', class: row.class }) }) });
  const policyDetails = (coverage: PolicyCoverage) => {
    const policy = policyReference(actor, coverage);
    return policy ? { path: policy.path, policy } : {};
  };
  const { inForce, future } = coverage;
  if (inForce?.classes.includes(row.class)) blockers.push({ kind: 'governing_policy', count: 1, ...policyDetails(inForce) });
  const pending = future.filter(policy => policy.classes.includes(row.class));
  if (pending.length) blockers.push({ kind: 'future_policy', count: pending.length, ...policyDetails(pending[0]) });
  return blockers;
}

export async function listManagedChambers(db: Executor, actor: Principal, input: PageInput, at = new Date()) {
  requireWorkspaceAuthority(actor, 'authority:admin');
  const [rows, coverage] = await Promise.all([chamberRows(db, actor.workspaceId, true), policyCoverage(db, actor.workspaceId, at)]);
  return membershipPage(db, actor, input, ['managed-chambers'], async (after, limit) =>
    rows.slice(rows.findIndex(row => row.id === after) + 1).slice(0, limit)
      .map(row => projectChamber(row, actor, coverage.inForce)));
}

export async function getManagedChamber(db: Executor, actor: Principal, id: string, at = new Date()) {
  requireWorkspaceAuthority(actor, 'authority:admin');
  const [row, coverage] = await Promise.all([chamberById(db, actor.workspaceId, id), policyCoverage(db, actor.workspaceId, at)]);
  return { ...projectChamber(row, actor, coverage.inForce),
    archiveBlockers: await archiveBlockers(db, actor, row, coverage, at) };
}

export async function listInvitationChambers(db: Executor, actor: Principal, input: PageInput) {
  requireWorkspaceAuthority(actor, 'membership:admin');
  const rows = (await chamberRows(db, actor.workspaceId)).filter(row => row.admission_mode !== null);
  const page = await membershipPage(db, actor, input, ['invitation-chambers'], async (after, limit) =>
    rows.slice(rows.findIndex(row => row.id === after) + 1).slice(0, limit));
  return { items: page.items.map(row => ({ class: row.class, name: row.name, admissionMode: row.admission_mode! })), nextCursor: page.nextCursor };
}

async function recordRevision(transaction: PoolClient, row: ChamberRow, actor: Principal) {
  await transaction.query(`INSERT INTO chamber_revisions
    (workspace_id, class, revision, name, state, admission_mode, actor_id, recorded_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
  [row.workspace_id, row.class, row.revision, row.name, row.state, row.admission_mode, actor.id, row.updated_at]);
}

export function createChamber(pool: Pool, actor: Principal, input: ChamberCreate, key: string, at = new Date()) {
  const name = normalizeOrganizationName(input.name);
  return commitIntent(pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createChamber',
    targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: { name, admissionMode: input.admissionMode } }, {
    async authorize() { requireWorkspaceAuthority(actor, 'authority:admin'); },
    async execute(transaction) {
      if (!name) throw invalid('Enter a chamber name on one line.');
      await lockChamberRegistry(transaction, actor.workspaceId);
      const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
        .replace(/^[^a-z]+/, '').slice(0, 48).replace(/-+$/, '') || 'chamber';
      const { rows: [taken] } = await transaction.query('SELECT 1 FROM workspace_chambers WHERE workspace_id = $1 AND class = $2', [actor.workspaceId, slug]);
      const chamberClass = taken ? slug + '-' + randomUUID().slice(0, 12) : slug;
      const { rows: [row] } = await transaction.query<ChamberRow>(`INSERT INTO workspace_chambers
        (workspace_id, id, class, name, source, admission_mode, updated_at)
        VALUES ($1,$2,$3,$4,'teamseed_invitation',$5,$6) RETURNING *`,
      [actor.workspaceId, 'chamber_' + chamberClass, chamberClass, name, input.admissionMode, at]);
      await recordRevision(transaction, row, actor);
      return projectChamber(row, actor, (await policyCoverage(transaction, actor.workspaceId, at)).inForce);
    },
    workEvent: row => ({ event: 'chamber.created', result: row.state, chamberName: row.name, target: { kind: 'chamber', id: row.id } }),
  });
}

export function updateChamber(pool: Pool, actor: Principal, id: string, input: ChamberUpdate, key: string, at = new Date()) {
  const name = input.name === undefined ? undefined : normalizeOrganizationName(input.name);
  return commitIntent(pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'updateChamber',
    targetId: id, idempotencyKey: key, normalizedInput: { ...input, ...(name !== undefined && { name }) } }, {
    async authorize(transaction) {
      requireWorkspaceAuthority(actor, 'authority:admin');
      await chamberById(transaction, actor.workspaceId, id);
    },
    async execute(transaction) {
      if (name === null) throw invalid('Enter a chamber name on one line.');
      await lockChamberRegistry(transaction, actor.workspaceId);
      const row = await chamberById(transaction, actor.workspaceId, id);
      if (row.revision !== input.expectedRevision) {
        throw new OperationProblem(409, 'version_conflict', 'The chamber changed. Review its saved settings and try again.');
      }
      if (row.state === 'archived') throw new OperationProblem(409, 'transition_conflict', 'Archived chambers are read-only.');
      if (input.admissionMode && row.source !== 'teamseed_invitation') throw invalid('This chamber uses its existing membership source.');
      const coverage = await policyCoverage(transaction, actor.workspaceId, at);
      if (input.state === 'archived') {
        const chamberArchiveBlockers = await archiveBlockers(transaction, actor, row, coverage, at);
        if (chamberArchiveBlockers.length) throw new OperationProblem(409, 'transition_conflict',
          'Resolve the archive blockers before archiving.', { chamberArchiveBlockers });
      }
      const { rows: [saved] } = await transaction.query<ChamberRow>(`UPDATE workspace_chambers
        SET name = COALESCE($3, name), admission_mode = COALESCE($4, admission_mode), state = COALESCE($5, state),
          updated_at = GREATEST(updated_at, $6), revision = revision + 1 WHERE workspace_id = $1 AND id = $2 RETURNING *`,
      [actor.workspaceId, id, name ?? null, input.admissionMode ?? null, input.state ?? null, at]);
      await recordRevision(transaction, saved, actor);
      return projectChamber(saved, actor, coverage.inForce);
    },
    workEvent: row => ({ event: row.state === 'archived' ? 'chamber.archived' : 'chamber.updated', result: row.state,
      chamberName: row.name, target: { kind: 'chamber', id: row.id } }),
  });
}
