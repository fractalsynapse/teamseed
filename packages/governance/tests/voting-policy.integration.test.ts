import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { supplierFixture } from '../../../tests/fixtures/supplier-onboarding.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { evaluateVotingPolicy } from '../src/policy-evaluation.ts';
import { getVotingPolicy, listVotingPolicies } from '../src/voting-policy.ts';

test('sample evaluation retries preserve the same outcome without writing a policy or adoption', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const fixture = supplierFixture();
  const operator: Principal = { id: 'governance-operator', workspaceId: fixture.workspace, kind: 'human', teamIds: [],
    capabilities: ['policies:read', 'policies:evaluate'] };
  try {
    const policy = await getVotingPolicy(publishing, pool, operator, fixture.documents.votingPolicy.versionId);
    assert.equal(policy.state, 'effective');
    assert.deepEqual((await listVotingPolicies(publishing, pool, operator, { limit: 1 })).items, [policy]);
    const counts = () => pool.query<{ versions: string; adoptions: string }>(`SELECT
      (SELECT count(*) FROM document_editions WHERE document_id = $1) AS versions,
      (SELECT count(*) FROM effective_editions WHERE document_id = $1) AS adoptions`, [policy.documentId]);
    const baseline = (await counts()).rows[0];
    const chambers = policy.rules.chambers.map(({ class: chamber }) => ({
      class: chamber, eligibleSlots: 10, eligibleWeight: '10', castSlots: 10, approve: '8', reject: '2', abstain: '0',
    }));
    const key = randomUUID();
    const [first, second] = await Promise.all([
      evaluateVotingPolicy(publishing, pool, operator, { rules: policy.rules, chambers }, key),
      evaluateVotingPolicy(publishing, pool, operator, { rules: policy.rules, chambers: [...chambers].reverse() }, key),
    ]);
    assert.deepEqual(first, second);
    assert.equal(first.sandbox, true);
    assert.equal(first.outcome, 'adopted');
    assert.deepEqual((await counts()).rows[0], baseline);
    await assert.rejects(evaluateVotingPolicy(publishing, pool, { ...operator, kind: 'agent' }, { rules: policy.rules, chambers }, key), { status: 404 });
  } finally {
    await pool.end();
  }
});

test('both voting models use custom chamber names and archive invalidates new use', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const { createChamber, updateChamber } = await import('../../access/src/membership/chamber-registry.ts');
  const { chamberLabelsAt } = await import('../../access/src/membership/chamber-labels.ts');
  const pool = await createTestPool();
  const fixture = supplierFixture();
  const operator: Principal = { id: 'governance-operator', workspaceId: fixture.workspace, kind: 'human', teamIds: [],
    capabilities: ['policies:read', 'policies:evaluate', 'authority:admin'] };
  const before = new Date('2026-12-07T14:00:00Z');
  const after = new Date('2026-12-07T15:00:00Z');
  try {
    const created = await createChamber(publishing, pool, operator, { name: 'Cold chain partners', admissionMode: 'administrator_review' }, randomUUID(), before);
    const base = fixture.documents.votingPolicy.rules;
    const classes = [...base.chambers, { ...base.chambers[0], class: created.class }];
    const ballots = classes.map(entry => ({ class: entry.class, eligibleSlots: 0, castSlots: 0, eligibleWeight: '0',
      approve: '0', reject: '0', abstain: '0' }));
    const renamed = await updateChamber(publishing, pool, operator, created.id, { expectedRevision: 1, name: 'Distribution partners' }, randomUUID(), after);
    assert.deepEqual(await chamberLabelsAt(pool, operator.workspaceId, [created.class], before), [{ class: created.class, name: created.name }]);
    const weighted = { method: 'weighted_class_share' as const, classWeights: classes.map(entry => ({ class: entry.class, weight: '1' })),
      approval: base.chambers[0].approval, requireAllClassQuorums: true };
    const consent = { method: 'chamber_consent' as const, requiredClasses: classes.map(entry => entry.class) };
    for (const aggregation of [weighted, consent]) {
      const result = await evaluateVotingPolicy(publishing, pool, operator, { rules: { ...base, chambers: classes, aggregation }, chambers: ballots }, randomUUID());
      assert.equal(result.outcome, 'no_quorum');
      assert.equal(result.classTallies.find(entry => entry.class === created.class)?.chamberName, renamed.name);
    }
    await updateChamber(publishing, pool, operator, created.id, { expectedRevision: 2, state: 'archived' }, randomUUID());
    await assert.rejects(evaluateVotingPolicy(publishing, pool, operator, { rules: { ...base, chambers: classes, aggregation: consent }, chambers: ballots }, randomUUID()), { status: 422 });
  } finally { await pool.end(); }
});
