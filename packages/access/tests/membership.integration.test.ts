import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { supplierFixture } from '../../../tests/fixtures/supplier-onboarding.ts';
import type { Principal } from '../src/principal.ts';
import { acceptInvitation, createInvitation, getInvitation, revokeInvitation } from '../src/membership/invitations.ts';
import { accountMemberships, decideMembership, listMemberships } from '../src/membership/memberships.ts';
import { createChamber, updateChamber } from '../src/membership/chamber-registry.ts';
import { createRepresentation, listRepresentativeOptions, listRepresentations } from '../src/membership/representations.ts';
import { authorizedAffiliationActivity, recordPlatfolioActivity, recordPlatfolioActivityAuthorization } from '../src/membership/activity.ts';

const skip = process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1';
const operator: Principal = { id: 'governance-operator', workspaceId: supplierFixture().workspace, kind: 'human', teamIds: [], capabilities: ['membership:admin'] };
const customer = { ...operator, id: 'customer-delegate', capabilities: ['account:read', 'account:write'] };

test('a source activity authorization is specific to the holding and participant and a stale replay cannot restore it', { skip }, async () => {
  const pool = await createTestPool();
  const db = await pool.connect();
  const holding = 'mem_fixture_supplier';
  const actor = { ...customer, id: 'source-authorization-test' };
  const revokeAt = new Date(Date.now() - 1000).toISOString();
  const grant = { participantId: actor.id, authorized: true, checkedAt: new Date(Date.now() - 2000).toISOString(), evidenceRef: 'source-grant' };
  const read = () => authorizedAffiliationActivity(db, actor, [holding]);
  try {
    await db.query('BEGIN');
    assert.equal((await read()).size, 0);
    await recordPlatfolioActivityAuthorization(db, actor.workspaceId, 'mem_fixture_customer', grant);
    await recordPlatfolioActivityAuthorization(db, actor.workspaceId, holding, { ...grant, participantId: 'other-source-participant' });
    await recordPlatfolioActivityAuthorization(db, 'another-workspace', holding, grant);
    assert.equal((await read()).size, 0);
    await recordPlatfolioActivityAuthorization(db, actor.workspaceId, holding, grant);
    await db.query(`UPDATE platfolio_membership_activity SET snapshot = jsonb_set(snapshot, '{netSpend}',
      '[{"amount":"9999.00","currency":"USD"}]') WHERE membership_id = $1`, [holding]);
    const activity = (await read()).get(holding);
    assert.equal(activity?.asOf, '2026-12-04T14:10:00.000Z');
    assert.equal(activity?.sync.state, 'delayed');
    assert.equal(activity?.netSpend, null);
    assert.deepEqual(activity?.netIncome, [{ amount: '6120.00', currency: 'USD' }]);
    assert.equal((await authorizedAffiliationActivity(db, { ...actor, kind: 'agent' }, [holding])).size, 0);
    await recordPlatfolioActivityAuthorization(db, actor.workspaceId, holding, { ...grant, authorized: false, checkedAt: revokeAt, evidenceRef: 'source-revocation' });
    await recordPlatfolioActivityAuthorization(db, actor.workspaceId, holding, grant);
    assert.equal((await read()).size, 0);
  } finally {
    await db.query('ROLLBACK');
    db.release();
    await pool.end();
  }
});

test('investor invitations are hidden from other participants and reject expiry and revocation', { skip }, async () => {
  const pool = await createTestPool();
  try {
    const now = new Date();
    const email = 'customer-delegate@example.invalid';
    const invitedCustomer = { ...customer, provisionedEmail: email };
    const old = await createInvitation(publishing, pool, operator, { email, class: 'investor' }, randomUUID(), new Date(now.getTime() - 9 * 86400_000));
    await assert.rejects(getInvitation(publishing, pool, operator, old.id, now), { status: 404 });
    assert.equal((await getInvitation(publishing, pool, invitedCustomer, old.id, now)).state, 'expired');
    await assert.rejects(acceptInvitation(publishing, pool, invitedCustomer, old.id, { expectedRevision: old.revision }, randomUUID(), now), { status: 409 });
    const issue = await createInvitation(publishing, pool, operator, { email, class: 'investor' }, randomUUID(), now);
    const duplicate = await createInvitation(publishing, pool, operator, { email, class: 'investor' }, randomUUID(), now);
    assert.notEqual(issue.id, old.id);
    assert.equal(duplicate.id, issue.id);
    const key = randomUUID();
    const revision = { expectedRevision: issue.revision };
    const revoked = await revokeInvitation(publishing, pool, operator, issue.id, revision, key, now);
    assert.equal(revoked.state, 'revoked');
    assert.deepEqual(await revokeInvitation(publishing, pool, operator, issue.id, revision, key, now), revoked);
    await assert.rejects(acceptInvitation(publishing, pool, invitedCustomer, revoked.id, { expectedRevision: revoked.revision }, randomUUID(), now), { status: 409 });
  } finally {
    await pool.end();
  }
});

test('organization membership is reported separately from verified representation and write scope', { skip }, async () => {
  const pool = await createTestPool();
  try {
    const { items: [holder] } = await listMemberships(publishing, pool, operator, { class: 'supplier' });
    assert.equal(holder.organizationId, 'org_fixture_supplier');
    assert.equal(holder.holderDisplayName, 'Northline Systems');
    const { items: [person] } = await listRepresentations(pool, operator, { membershipId: holder.id });
    assert.equal(person.participantId, 'supplier-delegate');
    assert.deepEqual((await listRepresentativeOptions(publishing, pool, operator, holder.id, {})).items, []);
    await assert.rejects(listRepresentativeOptions(publishing, pool, operator, holder.id, { participantId: person.participantId }), { status: 404 });
    assert.equal((await accountMemberships(pool, customer)).some((item) => item.id === holder.id), false);
    const participantId = `unaffiliated_${randomUUID()}`;
    const input = { membershipId: holder.id, participantId, reason: 'An unrelated person cannot represent this organization.' };
    await assert.rejects(createRepresentation(publishing, pool, operator, input, randomUUID()), { status: 404 });
    await pool.query('INSERT INTO workspace_participants (id, workspace_id, display_name) VALUES ($1,$2,$3)',
      [participantId, operator.workspaceId, 'Unaffiliated participant']);
    try {
      await assert.rejects(createRepresentation(publishing, pool, operator, input, randomUUID()), { status: 409 });
    } finally {
      await pool.query('DELETE FROM workspace_participants WHERE id=$1 AND workspace_id=$2', [participantId, operator.workspaceId]);
    }
  } finally {
    await pool.end();
  }
});

test('the pending investor queue preserves exact ordering and binds its cursor to the filters', { skip }, async () => {
  const pool = await createTestPool();
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query(`INSERT INTO workspace_participants (id, workspace_id, display_name)
      VALUES ('investor-applicant',$1,'Riley Applicant') ON CONFLICT (id) DO NOTHING`, [operator.workspaceId]);
    // Include a legacy undated holding without changing the real table or its write constraints.
    await db.query('CREATE TEMP TABLE memberships (LIKE public.memberships INCLUDING DEFAULTS) ON COMMIT DROP');
    await db.query(`INSERT INTO memberships (id, workspace_id, participant_id, class, state, source, pending_since)
      VALUES ('a-later', $1, 'unregistered', 'investor', 'pending', 'investor_admission', '2026-12-05T09:00:00.123002Z'),
        ('b-oldest', $1, 'investor-applicant', 'investor', 'pending', 'investor_admission', '2026-12-05T09:00:00.123001Z'),
        ('c-tied', $1, 'investor-delegate', 'investor', 'pending', 'investor_admission', '2026-12-05T09:00:00.123001Z'),
        ('a-undated', $1, 'undated', 'investor', 'pending', 'investor_admission', NULL),
        ('a-declined', $1, 'declined', 'investor', 'declined', 'investor_admission', '2026-12-01T09:00:00Z'),
        ('a-elsewhere', $1, 'investor-synced', 'investor', 'pending', 'platfolio', '2026-12-01T09:00:00Z'),
        ('a-supplier', $1, 'supplier-delegate', 'supplier', 'pending', 'platfolio', '2026-12-01T09:00:00Z'),
        ('a-other-workspace', 'other', 'other', 'investor', 'pending', 'investor_admission', '2026-12-01T09:00:00Z')`, [operator.workspaceId]);
    const filters = { class: 'investor', state: 'pending', order: 'oldest_pending', limit: 1 } as const;
    const first = await listMemberships(publishing, db, operator, filters);
    assert.equal(first.items[0].id, 'b-oldest');
    assert.equal(first.items[0].holderDisplayName, 'Riley Applicant');
    assert.ok(first.nextCursor);
    const second = await listMemberships(publishing, db, operator, { ...filters, cursor: first.nextCursor });
    assert.equal(second.items[0].id, 'c-tied');
    const third = await listMemberships(publishing, db, operator, { ...filters, cursor: second.nextCursor! });
    assert.equal(third.items[0].id, 'a-later');
    assert.equal(third.items[0].holderDisplayName, 'unregistered');
    const fourth = await listMemberships(publishing, db, operator, { ...filters, cursor: third.nextCursor! });
    assert.equal(fourth.items[0].id, 'a-undated');
    assert.equal(fourth.nextCursor, null);
    await assert.rejects(listMemberships(publishing, db, operator, { ...filters, order: undefined, cursor: first.nextCursor }), { status: 400 });
    await assert.rejects(listMemberships(publishing, db, operator, { ...filters, state: 'active' }), { status: 400 });
    assert.deepEqual((await listMemberships(publishing, db, operator, { ...filters, class: 'supplier' })).items, []);
    assert.equal((await listMemberships(publishing, db, operator, { ...filters, order: undefined })).items[0].id, 'a-elsewhere');
  } finally {
    await db.query('ROLLBACK');
    db.release();
    await pool.end();
  }
});

test('an accepted invitation cannot introduce an active holding after its chamber is archived', { skip }, async () => {
  const pool = await createTestPool();
  const authority = { ...operator, capabilities: [...operator.capabilities, 'authority:admin'] };
  try {
    const now = new Date();
    const chamber = await createChamber(publishing, pool, authority, { name: `Archive admission ${randomUUID()}`,
      admissionMode: 'administrator_review' }, randomUUID(), now);
    const holding = `mem_${randomUUID()}`;
    await pool.query(`INSERT INTO memberships (id, workspace_id, participant_id, class, state, source, admission_mode, pending_since)
      VALUES ($1,$2,'investor-applicant',$3,'pending','teamseed_invitation','administrator_review',$4)`,
    [holding, operator.workspaceId, chamber.class, now]);
    await updateChamber(publishing, pool, authority, chamber.id, { expectedRevision: chamber.revision, state: 'archived' }, randomUUID(), now);
    const input = { expectedRevision: 1, reason: 'Review the previously accepted invitation.' };
    await assert.rejects(decideMembership(publishing, pool, operator, holding, { ...input, decision: 'admit' }, randomUUID(), now),
      { status: 409, message: 'This chamber no longer accepts new members.' });
    const outcome = await decideMembership(publishing, pool, operator, holding, { ...input, decision: 'decline' }, randomUUID(), now);
    assert.equal(outcome.state, 'declined');
  } finally {
    await pool.end();
  }
});

test('representative options require a visible person and verification from the membership source', { skip }, async () => {
  const pool = await createTestPool();
  const transaction = await pool.connect();
  const id = 'employee-author';
  try {
    await transaction.query('BEGIN');
    const membership = 'mem_fixture_supplier';
    const organization = 'org_fixture_supplier';
    await transaction.query(`INSERT INTO workspace_participants (id, workspace_id, display_name)
      VALUES ($1,$2,'Morgan Author') ON CONFLICT (id) DO NOTHING`, [id, operator.workspaceId]);
    await transaction.query(`INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source)
      VALUES ($1,$2,'proof_fixture',now(),'investor_admission')`, [organization, id]);
    await assert.rejects(listRepresentativeOptions(publishing, transaction, operator, membership, { participantId: id }), { status: 404 });
    await transaction.query(`UPDATE verified_organization_roles SET verified_source = 'platfolio'
      WHERE organization_id = $1 AND participant_id = $2`, [organization, id]);
    assert.deepEqual(await listRepresentativeOptions(publishing, transaction, operator, membership, { q: ' morgan ' }),
      { items: [{ id, displayName: 'Morgan Author' }], nextCursor: null });
    await transaction.query(`UPDATE verified_organization_roles SET verified_source = NULL
      WHERE organization_id = $1 AND participant_id = $2`, [organization, id]);
    await assert.rejects(listRepresentativeOptions(publishing, transaction, operator, membership, { participantId: id }), { status: 503 });
    await assert.rejects(listRepresentativeOptions(publishing, transaction, operator, membership, { participantId: 'unknown-person' }), { status: 404 });
  } finally {
    await transaction.query('ROLLBACK');
    transaction.release();
    await pool.end();
  }
});

test('Platfolio sync delays preserve the last verified organization snapshot and ignore stale attempts', { skip }, async () => {
  const pool = await createTestPool();
  const transaction = await pool.connect();
  try {
    await transaction.query('BEGIN');
    const supplier = { ...customer, id: 'supplier-delegate' };
    const [initial] = await accountMemberships(transaction, supplier);
    assert.equal(initial.effectiveAt, '2026-08-12T12:00:00.000Z');
    assert.equal(initial.activity?.level?.id, 'sample_level_2');
    await recordPlatfolioActivity(transaction, supplier.workspaceId, initial.id, { state: 'delayed', checkedAt: '2026-12-05T14:00:00.000Z' });
    await recordPlatfolioActivity(transaction, supplier.workspaceId, initial.id, { state: 'verification_required', checkedAt: '2026-12-05T13:00:00.000Z' });
    const [after] = await accountMemberships(transaction, supplier);
    assert.deepEqual(after.activity, { ...initial.activity, sync: { state: 'delayed', checkedAt: '2026-12-05T14:00:00.000Z' } });
    assert.equal(after.effectiveAt, initial.effectiveAt);
    assert.equal((await accountMemberships(transaction, customer)).some(({ id }) => id === initial.id), false);
    const [holding] = await accountMemberships(transaction, { ...customer, id: 'employee-author' });
    assert.equal(holding.source, 'employee_system');
    assert.equal(holding.effectiveAt, '2023-09-15T12:00:00.000Z');
    assert.equal(holding.activity, undefined);
  } finally {
    await transaction.query('ROLLBACK');
    transaction.release();
    await pool.end();
  }
});
