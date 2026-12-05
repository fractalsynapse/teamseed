import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createPool } from '../../runtime/src/postgres.ts';
import { supplierFixture } from '../../knowledge/src/fixtures.ts';
import type { Principal } from '../src/principal.ts';
import { acceptInvitation, createInvitation, getInvitation, revokeInvitation } from '../src/membership/invitations.ts';
import { accountMemberships, listMemberships } from '../src/membership/memberships.ts';
import { createRepresentation, listRepresentations } from '../src/membership/representations.ts';

const skip = process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1';
const operator: Principal = { id: 'governance-operator', workspaceId: supplierFixture().workspace, kind: 'human', teamIds: [], capabilities: ['membership:admin'] };
const customer = { ...operator, id: 'customer-delegate', capabilities: ['account:read', 'account:write'] };

test('investor invitations are hidden from other participants and reject expiry and revocation', { skip }, async () => {
  const pool = createPool();
  try {
    const now = new Date();
    const email = 'customer-delegate@example.invalid';
    const old = await createInvitation(pool, operator, { email, class: 'investor' }, randomUUID(), new Date(now.getTime() - 9 * 86400_000));
    await assert.rejects(getInvitation(pool, operator, old.id, now), { status: 404 });
    assert.equal((await getInvitation(pool, customer, old.id, now)).state, 'expired');
    await assert.rejects(acceptInvitation(pool, customer, old.id, { expectedRevision: old.revision }, randomUUID(), now), { status: 409 });
    const issue = await createInvitation(pool, operator, { email, class: 'investor' }, randomUUID(), now);
    const duplicate = await createInvitation(pool, operator, { email, class: 'investor' }, randomUUID(), now);
    assert.notEqual(issue.id, old.id);
    assert.equal(duplicate.id, issue.id);
    const key = randomUUID();
    const revision = { expectedRevision: issue.revision };
    const revoked = await revokeInvitation(pool, operator, issue.id, revision, key, now);
    assert.equal(revoked.state, 'revoked');
    assert.deepEqual(await revokeInvitation(pool, operator, issue.id, revision, key, now), revoked);
    await assert.rejects(acceptInvitation(pool, customer, revoked.id, { expectedRevision: revoked.revision }, randomUUID(), now), { status: 409 });
  } finally {
    await pool.end();
  }
});

test('organization membership is reported separately from verified representation and write scope', { skip }, async () => {
  const pool = createPool();
  try {
    const { items: [holder] } = await listMemberships(pool, operator, { class: 'supplier' });
    assert.equal(holder.organizationId, 'org_fixture_supplier');
    const { items: [person] } = await listRepresentations(pool, operator, { membershipId: holder.id });
    assert.equal(person.participantId, 'supplier-delegate');
    assert.equal((await accountMemberships(pool, customer)).some((item) => item.id === holder.id), false);
    await assert.rejects(createRepresentation(pool, operator, {
      membershipId: holder.id, participantId: customer.id, reason: 'An unrelated person cannot represent this organization.',
    }, randomUUID()), { status: 409 });
  } finally {
    await pool.end();
  }
});
