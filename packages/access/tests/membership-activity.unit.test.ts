import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountActivity, projectActivity, sampleMembershipLevel } from '../src/membership/activity.ts';

const since = '2026-08-12T12:00:00.000Z';

test('sample level mapping uses only qualifying metrics in the holding’s class and currency', () => {
  const totals = { netSpend: [{ amount: '99.99', currency: 'USD' }, { amount: '9000.00', currency: 'EUR' }],
    netIncome: [{ amount: '-50.23', currency: 'USD' }], publicContributions: 12 };
  assert.equal(sampleMembershipLevel('customer', totals, since), null);
  assert.deepEqual(sampleMembershipLevel('supplier', totals, since), {
    id: 'sample_level_2', label: 'Sample Level 2', policyVersionId: 'fixture_membership_mapping_v1', effectiveAt: since,
  });
  assert.equal(sampleMembershipLevel('customer', { ...totals, netSpend: [{ amount: '100.00', currency: 'USD' }] }, since)?.id, 'sample_level_1');
});

test('account sync distinguishes unlinked, first check, and verified activity with an attention state', () => {
  const delayed = projectActivity({ sync_state: 'delayed', checked_at: new Date(since) });
  assert.deepEqual(accountActivity(false, [delayed]), { state: 'unlinked', checkedAt: null });
  assert.deepEqual(accountActivity(true, []), { state: 'syncing', checkedAt: null });
  assert.deepEqual(accountActivity(true, [projectActivity({}), delayed]), { state: 'delayed', checkedAt: since });
  assert.equal(delayed.netIncome, null);
});
