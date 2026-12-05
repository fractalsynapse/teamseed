import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareTarget } from '../src/measure-target.ts';

test('measure comparisons use inclusive exact decimal bounds and exact equality', () => {
  assert.equal(compareTarget('15.00', '15', 'at_most'), 'within_target');
  assert.equal(compareTarget('15.000000001', '15', 'at_most'), 'above_target');
  assert.equal(compareTarget('-2.000000001', '-2.0', 'at_least'), 'below_target');
  assert.equal(compareTarget('-2.00', '-2', 'at_least'), 'within_target');
  assert.equal(compareTarget('999999999999999999.000000001', '999999999999999999', 'equal_to'), 'outside_target');
  assert.equal(compareTarget('-0.0', '0', 'equal_to'), 'within_target');
});
