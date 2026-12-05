import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { supplierFixture } from '../../knowledge/src/fixtures.ts';
import { createPool } from '../../runtime/src/postgres.ts';
import { evaluateVotingPolicy } from '../src/policy-evaluation.ts';
import { getVotingPolicy, listVotingPolicies } from '../src/voting-policy.ts';

test('sample evaluation retries preserve the same outcome without writing a policy or adoption', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = createPool();
  const fixture = supplierFixture();
  const operator: Principal = { id: 'governance-operator', workspaceId: fixture.workspace, kind: 'human', teamIds: [],
    capabilities: ['policies:read', 'policies:evaluate'] };
  try {
    const policy = await getVotingPolicy(pool, operator, fixture.documents.votingPolicy.versionId);
    assert.equal(policy.state, 'effective');
    assert.deepEqual((await listVotingPolicies(pool, operator, { limit: 1 })).items, [policy]);
    const counts = () => pool.query<{ versions: string; adoptions: string }>(`SELECT
      (SELECT count(*) FROM governance_editions WHERE document_id = $1) AS versions,
      (SELECT count(*) FROM governance_adoptions WHERE document_id = $1) AS adoptions`, [policy.documentId]);
    const baseline = (await counts()).rows[0];
    const chambers = policy.rules.chambers.map(({ class: chamber }) => ({
      class: chamber, eligibleSlots: 10, eligibleWeight: '10', castSlots: 10, approve: '8', reject: '2', abstain: '0',
    }));
    const key = randomUUID();
    const [first, second] = await Promise.all([
      evaluateVotingPolicy(pool, operator, { rules: policy.rules, chambers }, key),
      evaluateVotingPolicy(pool, operator, { rules: policy.rules, chambers: [...chambers].reverse() }, key),
    ]);
    assert.deepEqual(first, second);
    assert.equal(first.sandbox, true);
    assert.equal(first.outcome, 'adopted');
    assert.deepEqual((await counts()).rows[0], baseline);
    await assert.rejects(evaluateVotingPolicy(pool, { ...operator, kind: 'agent' }, { rules: policy.rules, chambers }, key), { status: 404 });
  } finally {
    await pool.end();
  }
});
