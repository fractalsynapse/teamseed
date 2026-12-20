import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import type { Principal } from '../src/principal.ts';
import { accountRecoveries, getIdentityRecovery, openIdentityRecovery, recordRecoveryProof, recoveryKinds, resolveIdentityRecovery } from '../src/identity-recovery.ts';

const skip = process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1';

test('concurrent recovery requests reuse one case and resolution preserves both identities', { skip }, async () => {
  const pool = await createTestPool();
  const workspaceId = `recovery_test_${randomUUID()}`;
  const actor = (id: string): Principal => ({ id, workspaceId, kind: 'human', teamIds: [], capabilities: id === 'operator' ? ['identity:admin'] : [] });
  const first = { id: `${workspaceId}_1`, participantId: `${workspaceId}_first` };
  const second = { id: `${workspaceId}_2`, participantId: `${workspaceId}_second` };
  const issuer = 'https://teamseed.example.invalid/realms/teamseed';
  let id: string | undefined;
  try {
    await pool.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
      VALUES ($1,$2,'teamseed',$5,$1),($3,$4,'platfolio',$5,$3)`, [first.id, first.participantId, second.id, second.participantId, issuer]);
    const cases = await Promise.all([openIdentityRecovery(publishing, pool, workspaceId, first, second), openIdentityRecovery(publishing, pool, workspaceId, second, first)]);
    id = cases[0];
    assert.equal(cases[1], id);
    const before = await getIdentityRecovery(publishing, pool, actor('operator'), id);
    await assert.rejects(getIdentityRecovery(publishing, pool, actor('unrelated'), id), { status: 404 });
    assert.deepEqual(await accountRecoveries(pool, actor('unrelated')), []);
    assert.equal(before.state, 'proof_required');
    assert.deepEqual(before.impacts.find(({ kind }) => kind === 'ballot_eligibility_and_receipts'),
      { kind: 'ballot_eligibility_and_receipts', state: 'none' });
    const choose = (expectedRevision: number) => ({ expectedRevision, decision: 'keep_separate' as const, reason: 'Verified separately.', reviewedCategories: [...recoveryKinds] });
    await assert.rejects(resolveIdentityRecovery(publishing, pool, actor('operator'), id, choose(before.revision), randomUUID()), { status: 409 });
    const now = new Date('2026-12-05T14:00:00Z');
    const native = { email_verified: true, sub: first.id };
    const broker = { email_verified: true, sub: second.id, teamseed_provider: 'platfolio' };
    assert.equal(await recordRecoveryProof(pool, actor(first.participantId), id, 'teamseed', issuer, { ...native, sub: 'other' }, now), false);
    assert.equal(await recordRecoveryProof(pool, actor(first.participantId), id, 'teamseed', issuer, native, now), true);
    assert.equal(await recordRecoveryProof(pool, actor(second.participantId), id, 'platfolio', issuer, broker, now), true);
    const ready = await getIdentityRecovery(publishing, pool, actor('operator'), id, now);
    assert.equal(ready.state, 'review_ready');
    await assert.rejects(resolveIdentityRecovery(publishing, pool, actor('operator'), id, choose(ready.revision), randomUUID(), new Date(now.getTime() + 900_000)), { status: 409 });
    const key = randomUUID();
    const settled = await resolveIdentityRecovery(publishing, pool, actor('operator'), id, choose(ready.revision), key, now);
    assert.equal(settled.state, 'resolved');
    assert.deepEqual(await resolveIdentityRecovery(publishing, pool, actor('operator'), id, choose(ready.revision), key, now), settled);
    assert.deepEqual((await pool.query('SELECT participant_id, revoked_at FROM participant_identities WHERE id = ANY($1) ORDER BY participant_id',
      [[first.id, second.id]])).rows, [first, second].map(({ participantId }) => ({ participant_id: participantId, revoked_at: null })));
  } finally {
    if (id) await pool.query('DELETE FROM identity_recovery_proofs WHERE recovery_id = $1', [id]);
    await pool.query('DELETE FROM identity_recovery_cases WHERE workspace_id = $1', [workspaceId]);
    await pool.query('DELETE FROM idempotent_writes WHERE workspace_id = $1', [workspaceId]);
    await pool.query('DELETE FROM participant_identities WHERE id = ANY($1)', [[first.id, second.id]]);
    await pool.end();
  }
});
