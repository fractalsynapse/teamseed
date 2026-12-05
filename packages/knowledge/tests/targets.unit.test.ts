import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyEditionTargets } from '../src/targets.ts';

test('target changes update the declared value without replacing an unrelated larger number', () => {
  const measureId = 'measure_application';
  const definitions = [{ id: measureId, unit: 'business days' }];
  const base = { measureTargets: [{ measureId, target: '15' }], bodyMarkdown: 'Review within 15 business days.' };
  assert.deepEqual(applyEditionTargets(base, `${base.bodyMarkdown} Archive after 115 business days.`, [{ measureId, target: '10' }], definitions), {
    bodyMarkdown: 'Review within 10 business days. Archive after 115 business days.', measureTargets: [{ measureId, target: '10' }],
  });
  assert.throws(() => applyEditionTargets(base, 'Review within 9 business days.', [], definitions), /clear statement/);
  assert.throws(() => applyEditionTargets(base, base.bodyMarkdown, [{ measureId: 'another_measure', target: '10' }], definitions), /different measure/);
});
