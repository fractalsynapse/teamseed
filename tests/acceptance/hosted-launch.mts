import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request as requestUpstream } from 'node:http';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';

test('the hosted image accepts HTTPS sign-in and uses the installation origin behind ingress', async (t) => {
  assert.match(process.env.TEAMSEED_AUDIT_PROJECT ?? '', /^teamseed-audit-\d+$/);
  const app = new URL(process.env.TEAMSEED_HOSTED_ORIGIN!);
  const identity = new URL(process.env.TEAMSEED_HOSTED_IDENTITY!);
  const appBackend = new URL(process.env.TEAMSEED_ACCEPTANCE_ORIGIN!);
  const identityBackend = new URL(process.env.TEAMSEED_ACCEPTANCE_ISSUER!).origin;
  const certificateDir = process.env.TEAMSEED_HOSTED_CERTIFICATE_DIR!;
  const server = createServer({
    key: await readFile(join(certificateDir, 'proxy.key')),
    cert: await readFile(join(certificateDir, 'proxy.crt')),
  }, (request, response) => {
    const host = request.headers.host;
    const target = host === app.host ? appBackend : host === identity.host ? identityBackend : undefined;
    if (!target) {
      response.writeHead(404).end();
      return;
    }
    const upstream = requestUpstream(new URL(request.url ?? '/', target), {
      method: request.method, headers: { ...request.headers, 'x-forwarded-host': host, 'x-forwarded-proto': 'https' },
    }, (reply) => {
      response.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.pipe(response);
    });
    upstream.on('error', () => response.writeHead(502).end());
    request.pipe(upstream);
  });
  server.listen(Number(app.port), '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });

  const ready = await fetch(new URL('/readyz', appBackend));
  assert.equal(ready.status, 200);
  const untrusted = await fetch(new URL('/sign-in?provider=teamseed&continue=/setup', appBackend), { redirect: 'manual', headers: {
    'x-forwarded-host': 'spoofed.example.test', 'x-forwarded-proto': 'http', 'x-forwarded-port': '9999',
  } });
  assert.equal(untrusted.status, 302);
  const authorization = new URL(untrusted.headers.get('location')!);
  assert.equal(authorization.origin, identity.origin);
  assert.equal(authorization.searchParams.get('redirect_uri'), new URL('/auth/oidc/callback', app).href);

  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP *.example.test 127.0.0.1', '--no-proxy-server'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL: app.href, ignoreHTTPSErrors: true });
  await page.goto('/');
  await expect(page).toHaveURL(new URL('/setup', app).href);
  await page.getByRole('link', { name: 'Verify founding account' }).click();
  await expect(page).toHaveURL(url => url.origin === identity.origin);
  await page.getByLabel('Username or email').fill('hosted-audit');
  await page.getByLabel('Password', { exact: true }).fill('hosted-audit-only-password');
  const callback = page.waitForResponse(response => new URL(response.url()).pathname === '/auth/oidc/callback');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  const accepted = await callback;
  assert.equal(accepted.status(), 303);
  assert.ok((await accepted.headersArray()).some(({ name, value }) =>
    name.toLowerCase() === 'set-cookie' && /^teamseed_setup_session=[^;]+;/.test(value) && /; Secure/i.test(value)));
  await expect(page).toHaveURL(url => url.origin === app.origin && url.pathname === '/setup');
});
