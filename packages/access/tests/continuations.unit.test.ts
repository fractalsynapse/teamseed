import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identifyResume, resolveResume, safeResume } from '../src/return-paths.ts';

test('browser return paths resolve only approved route parameters and local filter URLs', () => {
  const exact = '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
  const origin = new URL('http://127.0.0.1:4321');
  const match = identifyResume(exact);
  assert.ok(match);
  assert.equal(resolveResume(match.routeId, match.params), exact);
  assert.equal(resolveResume(match.routeId, { ...match.params, extra: 'other' }), undefined);
  assert.equal(safeResume(`${exact}?tab=changes`, origin), `${exact}?tab=changes`);
  for (const candidate of ['//example.invalid/work', '//%', '/\\example.invalid/work', '/work?continue=//example.invalid', '/work#section']) {
    assert.equal(safeResume(candidate, origin), '/work');
  }
});
