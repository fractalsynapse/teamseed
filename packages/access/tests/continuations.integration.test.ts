import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createPool } from '../../runtime/src/postgres.ts';
import { browserCsrf, browserProof, consumeBrowserIntent, issueBrowserIntent } from '../src/browser-intents.ts';

test('an expired browser return cannot be used even with its original proof', { skip: process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1' }, async () => {
  const pool = createPool();
  const cookie = browserProof();
  try {
    const issued = await issueBrowserIntent(pool, {
      cookie, csrf: browserCsrf(cookie), destination: '/work/knowledge', workspaceId: 'isolated_return', idempotencyKey: randomUUID(),
    });
    await pool.query("UPDATE browser_return_intents SET expires_at = now() - interval '1 minute' WHERE id = $1", [issued.id]);
    assert.equal(await consumeBrowserIntent(pool, issued.id, cookie), undefined);
  } finally {
    await pool.end();
  }
});
