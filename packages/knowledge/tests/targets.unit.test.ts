import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyEditionTargets, findTargetChangeSection, rebaseDraftTargets } from '../src/targets.ts';

test('target changes update the declared value without replacing an unrelated larger number', () => {
  const measureId = 'measure_application';
  const definitions = [{ id: measureId, unit: 'business days' }];
  const base = { measureTargets: [{ measureId, target: '15', comparison: 'at_most' as const }], bodyMarkdown: 'Review within 15 business days.' };
  assert.deepEqual(applyEditionTargets(base, `${base.bodyMarkdown} Archive after 115 business days.`, [{ measureId, target: '10' }], definitions), {
    bodyMarkdown: 'Review within 10 business days. Archive after 115 business days.', measureTargets: [{ measureId, target: '10', comparison: 'at_most' }],
  });
  const legacy = { ...base, measureTargets: [{ measureId, target: '15' }] };
  assert.throws(() => applyEditionTargets(legacy, legacy.bodyMarkdown, [{ measureId, target: '10' }], definitions), /compared/);
  assert.deepEqual(applyEditionTargets(legacy, legacy.bodyMarkdown, [{ measureId, target: '15' }], definitions).measureTargets, legacy.measureTargets);
  assert.deepEqual(applyEditionTargets(base, base.bodyMarkdown, [{ measureId, target: '15', comparison: 'equal_to' }], definitions).measureTargets,
    [{ measureId, target: '15', comparison: 'equal_to' }]);
  assert.throws(() => applyEditionTargets(base, 'Review within 9 business days.', [], definitions), /clear statement/);
  assert.throws(() => applyEditionTargets(base, base.bodyMarkdown, [{ measureId: 'another_measure', target: '10' }], definitions), /different measure/);
});

test('target changes inside a comparison require one matching section', () => {
  const measureId = 'measure_application';
  const change = { measureId, before: { measureId, target: '15' }, after: { measureId, target: '10' } };
  const matching = { before: 'Review within 15 business days.', after: 'Review within 10 business days.' };
  const unrelated = { before: 'Archive after 115 business days.', after: 'Archive after 110 business days.' };
  assert.equal(findTargetChangeSection([unrelated, matching], change, 'business days'), 1);
  assert.equal(findTargetChangeSection([matching, matching], change, 'business days'), undefined);
  assert.equal(findTargetChangeSection([unrelated], change, 'business days'), undefined);
});

test('rebasing retains only the author’s target edits and syncs inherited values with the wording', () => {
  const measureId = 'measure_application';
  const definitions = [{ id: measureId, unit: 'business days' }];
  const original = [{ measureId, target: '15', comparison: 'at_most' as const }];
  const governing = [{ measureId, target: '10', comparison: 'equal_to' as const }];
  const wording = 'Review within 15 business days. Keep the applicant informed.';
  assert.deepEqual(rebaseDraftTargets(original, governing, { bodyMarkdown: wording, measureTargets: original }, definitions), {
    bodyMarkdown: 'Review within 10 business days. Keep the applicant informed.', measureTargets: governing,
  });
  const amountEdit = [{ ...original[0], target: '12' }];
  assert.deepEqual(rebaseDraftTargets(original, governing, {
    bodyMarkdown: wording.replace('15 business days', '12 business days'), measureTargets: amountEdit,
  }, definitions), {
    bodyMarkdown: 'Review within 12 business days. Keep the applicant informed.',
    measureTargets: [{ ...governing[0], target: '12' }],
  });
  const ruleEdit = [{ ...original[0], comparison: 'at_least' as const }];
  assert.deepEqual(rebaseDraftTargets(original, governing, { bodyMarkdown: wording, measureTargets: ruleEdit }, definitions), {
    bodyMarkdown: 'Review within 10 business days. Keep the applicant informed.',
    measureTargets: [{ ...governing[0], comparison: 'at_least' }],
  });
  const ambiguous = `${wording} Archive after 15 business days.`;
  const recovered = rebaseDraftTargets(original, governing, { bodyMarkdown: ambiguous, measureTargets: original }, definitions);
  assert.equal(recovered.bodyMarkdown, ambiguous);
  assert.deepEqual(recovered.measureTargets, governing);
  assert.match(recovered.issue ?? '', /clear statement of the strategy target/);
});
