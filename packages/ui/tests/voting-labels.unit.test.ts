import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approvalLabel } from '../src/work/voting-labels.ts';

test('chamber consent shows the names recorded with the edition', () => {
  const generated = 'ch_eab26a54-f4bd-4798-94f0-5cf867e86c62';
  const rule = { method: 'chamber_consent' as const, requiredClasses: [generated, 'supplier'] };
  assert.equal(approvalLabel(rule, [{ class: generated, name: 'Employees' }, { class: 'supplier', name: 'Delivery partners' }]),
    'Consent from Employees, Delivery partners');
  assert.equal(approvalLabel(rule), 'Consent from Unnamed chamber, Supplier');
});
