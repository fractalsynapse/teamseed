import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { browserCsrf, readBrowserCookie } from '../../packages/access/src/browser-intents.ts';
import { issuer, origin } from './live-clients.ts';

test('the live browser return intent requires CSRF and can only be redeemed once by its issuing browser', async () => {
  const entry = await fetch(new URL('/sign-in', origin));
  const cookie = entry.headers.getSetCookie()[0]?.split(';')[0];
  const proof = readBrowserCookie(cookie ?? null);
  assert.ok(proof);
  const body = JSON.stringify({ routeId: 'knowledge' });
  const headers = { Cookie: cookie, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() };
  const endpoint = new URL('/api/v1/account/continuations', origin);
  const rejected = await fetch(endpoint, { method: 'POST', body, headers: { ...headers, 'X-CSRF-Token': 'a'.repeat(43) } });
  assert.equal(rejected.status, 403);
  const saved = await fetch(endpoint, { method: 'POST', body, headers: { ...headers, 'X-CSRF-Token': browserCsrf(proof) } });
  assert.equal(saved.status, 201);
  const intent = await saved.json();
  const redeem = new URL(`/sign-in?provider=teamseed&intent=${encodeURIComponent(intent.id)}`, origin);
  const wrongBrowser = await fetch(redeem, { redirect: 'manual' });
  assert.equal(wrongBrowser.headers.get('location'), '/sign-in?issue=expired');
  const authorized = await fetch(redeem, { redirect: 'manual', headers: { Cookie: cookie } });
  const location = new URL(authorized.headers.get('location')!);
  assert.equal(location.origin, issuer.origin);
  assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
  const duplicate = await fetch(redeem, { redirect: 'manual', headers: { Cookie: cookie } });
  assert.equal(duplicate.headers.get('location'), '/sign-in?issue=expired');
});
