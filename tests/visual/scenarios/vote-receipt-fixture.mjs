import { expect } from '@playwright/test';
import { sql } from '../db.mjs';

export const referenceReceiptId = 'rcpt_supplier_v4_avery';

export function pinVoteReceipt(receipt, referenceId = referenceReceiptId) {
  const { ballotId, id } = receipt;
  expect(ballotId).toMatch(/^ballot_[a-f0-9-]+$/);
  expect(id).toMatch(/^receipt_[a-f0-9-]+$/);
  expect(referenceId).toMatch(/^[a-z0-9_]+$/);
  function rename(previousId, nextId) {
    const path = `/work/governance/ballots/${ballotId}/receipts/${nextId}`;
    sql(`BEGIN;
      UPDATE ballot_votes SET id='${nextId}' WHERE ballot_id='${ballotId}' AND id='${previousId}';
      UPDATE idempotent_writes SET result=result || jsonb_build_object('id','${nextId}'::text,'path','${path}'::text)
        WHERE operation_id='castVote' AND target_id='${ballotId}' AND result->>'id'='${previousId}';
      COMMIT;`);
    return path;
  }
  return { path: rename(id, referenceId), restore: () => rename(referenceId, id) };
}
