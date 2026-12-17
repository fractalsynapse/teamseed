import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { normalizeOrganizationName } from '../../../runtime/src/installation.ts';
import { OperationProblem, unavailableRecord, type ChamberArchiveBlocker, type ChamberPolicyReference } from '../../../runtime/src/problem.ts';
import { admissionConnectionLabel, type AdmissionConnection } from '../../../runtime/src/admission-connections.ts';
import { resolveAdmissionBylaw, visibleAdmissionBylaw, type AdmissionConfiguration, type BylawCitation, type RecordedAdmission } from './admission-policy.ts';
import { hasEffectiveMembership, isFoundingChamber } from './founding-admission.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import { invalid, membershipPage, type Executor, type PageInput, type Revision } from './records.ts';

export type AdmissionMode = 'administrator_review' | 'recorded_governance_decision';
type ChamberState = 'active' | 'archived';
type ChamberSource = 'teamseed_invitation' | 'employee_system' | 'platfolio' | 'investor_admission' | 'connected_system' | 'unconfigured';
export type ChamberRow = {
  workspace_id: string; id: string; class: string; name: string; state: ChamberState; source: ChamberSource;
  admission_mode: AdmissionMode | null; admission: RecordedAdmission | null; revision: number; updated_at: Date;
};
type ChamberCreate = { name: string; admissionMode?: AdmissionMode };
type ChamberUpdate = Revision & Partial<ChamberCreate> & { state?: 'archived'; admission?: AdmissionConfiguration };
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

export async function chamberById(db: Executor, workspaceId: string, id: string) {
  const { rows: [row] } = await db.query<ChamberRow>('SELECT * FROM workspace_chambers WHERE workspace_id = $1 AND id = $2', [workspaceId, id]);
  if (!row) throw unavailableRecord();
  return row;
}

async function policyCoverage(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, workspaceId: string, at: Date) {
  const { rows } = await db.query<PolicyCoverage>(`SELECT e.id, e.document_id, a.effective_at, e.number,
      e.content ->> 'title' AS title, book.team_id, book.visibility,
      ARRAY(SELECT rule->>'class' FROM jsonb_array_elements(COALESCE(e.content->'votingRules'->'chambers','[]'::jsonb)
        || COALESCE(e.content->'votingRules'->'bylawAmendment'->'chambers','[]'::jsonb)) rule) AS classes
    FROM cooperative_voting_policies p
    JOIN ${publishing.readProjection('document')} book ON book.id = p.document_id AND book.workspace_id = p.workspace_id
    JOIN ${publishing.readProjection('effectiveEdition')} a ON a.document_id = p.document_id
    JOIN ${publishing.readProjection('edition')} e ON e.id = a.version_id
    WHERE p.workspace_id = $1 AND (a.effective_at > $2 OR a.effective_at = (
      SELECT max(previous.effective_at) FROM ${publishing.readProjection('effectiveEdition')} previous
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

function projectChamber(row: ChamberRow, actor: Principal, inForce?: PolicyCoverage,
  connections: AdmissionConnection[] = [], citation?: BylawCitation, firstAdmission?: { firstAdmissionBylaw?: BylawCitation; firstAdmissionClosed: boolean }) {
  const admission = row.admission;
  const { bylaw: _protected, firstAdmissionBylaw: _founding, ...fields } = { bylaw: undefined, firstAdmissionBylaw: undefined, ...admission };
  const connection = admission?.state === 'connected_system'
    ? connections.find(choice => choice.id === admission.connectionId) : undefined;
  const projectedAdmission = admission?.state === 'connected_system'
    ? { state: admission.state, connection: connection ? admissionConnectionLabel(connection)
      : { id: admission.connectionId, label: admission.connectionId, enabled: false }, ...(citation && { bylaw: citation }) }
    : { ...fields, ...firstAdmission, ...(citation && { bylaw: citation }) };
  const governingPolicy = policyReference(actor, inForce);
  return { id: row.id, class: row.class, name: row.name, state: row.state, source: row.source, admissionMode: row.admission_mode,
    revision: row.revision, updatedAt: row.updated_at.toISOString(), policyInForce: inForce?.classes.includes(row.class) ?? false,
    ...(governingPolicy && { governingPolicy }), ...(admission && { admission: { ...projectedAdmission, state: admission.state } }), path: sitePath('admin-chamber', { chamberId: row.id }) };
}

async function archiveBlockers(db: Executor, actor: Principal, row: ChamberRow, coverage: Awaited<ReturnType<typeof policyCoverage>>, at: Date) {
  if (row.state === 'archived') return [];
  const { rows: [counts] } = await db.query<{ holdings: number; invitations: number }>(`SELECT
    (SELECT count(*)::int FROM memberships WHERE workspace_id = $1 AND class = $2 AND state = 'active') AS holdings,
    (SELECT count(*)::int FROM membership_invitations WHERE workspace_id = $1 AND class = $2 AND state = 'pending' AND NOT restore_detached AND expires_at > $3) AS invitations`,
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

export async function listManagedChambers(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, input: PageInput, at = new Date(), connections: AdmissionConnection[] = []) {
  requireWorkspaceAuthority(actor, 'authority:admin');
  const [rows, coverage] = await Promise.all([chamberRows(db, actor.workspaceId, true), policyCoverage(publishing, db, actor.workspaceId, at)]);
  return membershipPage(db, actor, input, ['managed-chambers'], async (after, limit) =>
    rows.slice(rows.findIndex(row => row.id === after) + 1).slice(0, limit)
      .map(row => projectChamber(row, actor, coverage.inForce, connections)));
}

async function firstAdmissionProjection(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, row: ChamberRow, at: Date) {
  if (row.admission?.state !== 'human_review' || !row.admission.firstAdmissionBylaw) return;
  const firstAdmissionBylaw = await visibleAdmissionBylaw(publishing, db, actor, row.admission.firstAdmissionBylaw, at);
  return { ...(firstAdmissionBylaw && { firstAdmissionBylaw }),
    firstAdmissionClosed: await hasEffectiveMembership(db, actor.workspaceId, at, row.class) };
}

export async function getManagedChamber(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, at = new Date(), connections: AdmissionConnection[] = []) {
  requireWorkspaceAuthority(actor, 'authority:admin');
  const [row, coverage] = await Promise.all([chamberById(db, actor.workspaceId, id), policyCoverage(publishing, db, actor.workspaceId, at)]);
  const citation = await visibleAdmissionBylaw(publishing, db, actor, row.admission && 'bylaw' in row.admission ? row.admission.bylaw : undefined, at);
  return { ...projectChamber(row, actor, coverage.inForce, connections, citation, await firstAdmissionProjection(publishing, db, actor, row, at)),
    ...(connections.length && { availableAdmissionConnections: connections.map(admissionConnectionLabel) }),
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
    (workspace_id, class, revision, name, state, admission_mode, actor_id, recorded_at, admission) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
  [row.workspace_id, row.class, row.revision, row.name, row.state, row.admission_mode, actor.id, row.updated_at, row.admission]);
}

export function createChamber(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, actor: Principal, input: ChamberCreate, key: string, at = new Date()) {
  const name = normalizeOrganizationName(input.name);
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createChamber',
    targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: { name, ...(input.admissionMode && { admissionMode: input.admissionMode }) } }, {
    async authorize() { requireWorkspaceAuthority(actor, 'authority:admin'); },
    async execute(transaction) {
      if (!name) throw invalid('Enter a chamber name on one line.');
      await lockChamberRegistry(transaction, actor.workspaceId);
      const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
        .replace(/^[^a-z]+/, '').slice(0, 48).replace(/-+$/, '') || 'chamber';
      const { rows: [taken] } = await transaction.query('SELECT 1 FROM workspace_chambers WHERE workspace_id = $1 AND class = $2', [actor.workspaceId, slug]);
      const chamberClass = taken ? slug + '-' + randomUUID().slice(0, 12) : slug;
      const { rows: [row] } = await transaction.query<ChamberRow>(`INSERT INTO workspace_chambers
        (workspace_id, id, class, name, source, admission_mode, updated_at, admission)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [actor.workspaceId, 'chamber_' + chamberClass, chamberClass, name, input.admissionMode ? 'teamseed_invitation' : 'unconfigured',
        input.admissionMode ?? null, at, input.admissionMode ? null : { state: 'unconfigured' }]);
      await recordRevision(transaction, row, actor);
      return projectChamber(row, actor, (await policyCoverage(publishing, transaction, actor.workspaceId, at)).inForce);
    },
    workEvent: row => ({ event: 'chamber.created', result: row.state, chamberName: row.name, target: { kind: 'chamber', id: row.id } }),
  });
}

export function updateChamber(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, input: ChamberUpdate, key: string, at = new Date(), connections: AdmissionConnection[] = []) {
  const name = input.name === undefined ? undefined : normalizeOrganizationName(input.name);
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'updateChamber',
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
      if (input.admissionMode && (row.source !== 'teamseed_invitation' || row.admission)) throw invalid('This chamber uses its existing membership source.');
      const coverage = await policyCoverage(publishing, transaction, actor.workspaceId, at);
      if (input.state === 'archived') {
        const chamberArchiveBlockers = await archiveBlockers(transaction, actor, row, coverage, at);
        if (chamberArchiveBlockers.length) throw new OperationProblem(409, 'transition_conflict',
          'Resolve the archive blockers before archiving.', { chamberArchiveBlockers });
      }
      const admission = input.admission === undefined ? row.admission
        : await newAdmission(publishing, transaction, actor, row, input.admission, at, connections);
      const { source, mode } = admissionSource(row, admission, input.admissionMode);
      const sourceChanged = source !== row.source || (admission?.state === 'connected_system'
        && row.admission?.state === 'connected_system' && admission.connectionId !== row.admission.connectionId);
      if (sourceChanged && (await archiveBlockers(transaction, actor, row, coverage, at))
        .some(blocker => blocker.kind === 'active_holdings' || blocker.kind === 'pending_invitations')) {
        throw new OperationProblem(409, 'transition_conflict', 'Resolve the active holdings and pending invitations before changing the source.');
      }
      const { rows: [saved] } = await transaction.query<ChamberRow>(`UPDATE workspace_chambers
        SET name=COALESCE($3,name), admission_mode=$4, state=COALESCE($5,state), source=$7, admission=$8,
          updated_at=GREATEST(updated_at,$6), revision=revision+1 WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [actor.workspaceId, id, name ?? null, mode, input.state ?? null, at, source, admission]);
      await recordRevision(transaction, saved, actor);
      const citation = await visibleAdmissionBylaw(publishing, transaction, actor, admission && 'bylaw' in admission ? admission.bylaw : undefined, at);
      return projectChamber(saved, actor, coverage.inForce, connections, citation, await firstAdmissionProjection(publishing, transaction, actor, saved, at));
    },
    workEvent: row => ({ event: row.state === 'archived' ? 'chamber.archived' : 'chamber.updated', result: row.state,
      chamberName: row.name, target: { kind: 'chamber', id: row.id } }),
  });
}


function admissionSource(row: ChamberRow, admission: RecordedAdmission | null, legacyMode?: AdmissionMode) {
  if (admission?.state === 'human_review') return { source: 'teamseed_invitation',
    mode: admission.requiresDecision ? 'recorded_governance_decision' : 'administrator_review' };
  if (admission?.state === 'connected_system') return { source: 'connected_system', mode: null };
  if (admission) return { source: 'unconfigured', mode: null };
  return { source: row.source, mode: legacyMode ?? row.admission_mode };
}

async function newAdmission(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, row: ChamberRow, input: AdmissionConfiguration, at: Date,
  connections: AdmissionConnection[]): Promise<RecordedAdmission> {
  if (!input) return { state: 'unconfigured' };
  const bylaw = await resolveAdmissionBylaw(publishing, db, actor, input.bylaw, at);
  if (input.kind === 'connected_system') {
    if (!connections.some(connection => connection.id === input.connectionId && connection.enabled)) {
      throw invalid('Choose an enabled connection for membership eligibility.');
    }
    return { state: 'connected_system', bylaw, connectionId: input.connectionId };
  }
  const { rowCount } = await db.query(`SELECT DISTINCT p.id FROM workspace_participants p
    JOIN authority_grants g ON g.workspace_id=p.workspace_id AND g.participant_id=p.id
    WHERE p.workspace_id=$1 AND p.id=ANY($2::text[]) AND g.team_id IS NULL AND g.revoked_at IS NULL
      AND 'membership:admin'=ANY(g.capabilities)`, [actor.workspaceId, input.reviewerIds]);
  if (rowCount !== input.reviewerIds.length) throw invalid('Choose active reviewers with membership administration authority.');
  if (input.firstAdmissionBylaw && (!input.requiresDecision || !await isFoundingChamber(db, actor.workspaceId, row.id))) {
    throw invalid('First admission authority requires a founding chamber with a binding decision rule.');
  }
  const firstAdmissionBylaw = input.firstAdmissionBylaw && await resolveAdmissionBylaw(publishing, db, actor, input.firstAdmissionBylaw, at);
  return { state: 'human_review', bylaw, ...(firstAdmissionBylaw && { firstAdmissionBylaw }), authorityLabel: input.authorityLabel,
    reviewerIds: input.reviewerIds, requiresDecision: input.requiresDecision };
}
