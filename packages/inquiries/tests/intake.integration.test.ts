import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { browserCsrf, browserProof } from '../../access/src/browser-intents.ts';
import { createPool } from '../../runtime/src/postgres.ts';
import { deliverNextInquiry } from '../src/delivery.ts';
import { submitInquiry } from '../src/records.ts';

test('concurrent inquiry replay commits one delivery intent and a failed lease can retry after recovery',
  { skip: process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1' }, async () => {
    const pool = createPool();
    const workspaceId = `test_${randomUUID()}`;
    let inquiryId: string | undefined;
    try {
      const cookie = browserProof();
      const origin = 'http://127.0.0.1:4321';
      const request = { workspaceId, cookie, csrf: browserCsrf(cookie), expectedOrigin: origin, receivedOrigin: origin, idempotencyKey: randomUUID() };
      const body = { topic: 'investor' as const, name: 'Local investor', email: 'investor@example.invalid' };
      const [saved, replay] = await Promise.all([submitInquiry(pool, body, request), submitInquiry(pool, body, request)]);
      inquiryId = saved.id;
      assert.deepEqual(replay, saved);
      const sends: string[] = [];
      const deliver = async (record: { id: string; attempts: number }) => {
        sends.push(record.id);
        if (record.attempts === 0) throw new Error('local sink unavailable');
      };
      const work = () => deliverNextInquiry(pool, workspaceId, deliver);
      assert.deepEqual((await Promise.all([work(), work()])).sort(), [false, true]);
      assert.deepEqual(sends, [saved.id]);
      const { rows: [pending] } = await pool.query('SELECT attempts, delivered_at FROM public_inquiry_deliveries WHERE inquiry_id = $1', [saved.id]);
      assert.deepEqual(pending, { attempts: 1, delivered_at: null });
      await pool.query('UPDATE public_inquiry_deliveries SET next_at = now() WHERE inquiry_id = $1', [saved.id]);
      assert.equal(await work(), true);
      assert.equal(await work(), false);
      assert.deepEqual(sends, [saved.id, saved.id]);
      assert.equal((await pool.query('SELECT 1 FROM public_inquiry_deliveries WHERE inquiry_id = $1 AND delivered_at IS NOT NULL', [saved.id])).rowCount, 1);
    } finally {
      if (inquiryId) await pool.query('DELETE FROM public_inquiry_deliveries WHERE inquiry_id = $1', [inquiryId]);
      await pool.query('DELETE FROM public_inquiries WHERE workspace_id = $1', [workspaceId]);
      await pool.query('DELETE FROM idempotent_writes WHERE workspace_id = $1', [workspaceId]);
      await pool.end();
    }
});
