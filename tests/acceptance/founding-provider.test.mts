import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import * as oidc from 'openid-client';
import { verifiedSubject } from '../../packages/access/src/local-accounts.ts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import { founder } from './founding-setup-fixture.mts';

test('bundled Keycloak can verify a founding account with a targeted email action', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse',
  timeout: 60_000,
}, async () => {
  const { addUser, identityAdmin, mailActionLink, removeUsers, signIntoProvider } =
    await import('../visual/scenarios/provider-fixture.mts');
  const visuals = await foundingCaptures('provider-required-action');
  const issuer = new URL(process.env.TEAMSEED_ACCEPTANCE_ISSUER);
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
    response.end('<h1>Founding provider fixture callback</h1>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const callback = new URL(`http://127.0.0.1:${server.address().port}/callback`);
  const clientId = `founding-audit-${randomUUID()}`;
  let clientPath;
  let browser;
  let passed = false;
  try {
    const user = await addUser('teamseed', { nickname: 'founder', ...founder, emailVerified: false });
    const realm = JSON.parse(await readFile(new URL('../../config/keycloak/neutral-realm.json', import.meta.url), 'utf8'));
    const { protocolMappers } = realm.clients.find(client => client.clientId === 'teamseed-web');
    const created = await identityAdmin('/admin/realms/teamseed/clients', {
      method: 'POST', body: JSON.stringify({ clientId, enabled: true, publicClient: true,
        protocol: 'openid-connect', standardFlowEnabled: true, directAccessGrantsEnabled: false,
        redirectUris: [callback.href], protocolMappers, attributes: { 'pkce.code.challenge.method': 'S256' } }),
    });
    assert.equal(created.status, 201);
    clientPath = new URL(created.headers.get('location'), issuer).pathname;
    const settings = await oidc.discovery(issuer, clientId, { token_endpoint_auth_method: 'none' }, oidc.None(), {
      execute: [oidc.allowInsecureRequests, oidc.enableNonRepudiationChecks],
    });
    browser = await chromium.launch();

    async function start(page, verifyEmail = false) {
      const state = oidc.randomState();
      const nonce = oidc.randomNonce();
      const verifier = oidc.randomPKCECodeVerifier();
      await page.goto(oidc.buildAuthorizationUrl(settings, {
        redirect_uri: callback.href, scope: 'openid profile email', prompt: 'login', state, nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256',
        ...(verifyEmail ? { kc_action: 'VERIFY_EMAIL' } : {}),
      }).href);
      await signIntoProvider(page, user);
      return { pkceCodeVerifier: verifier, expectedState: state, expectedNonce: nonce, idTokenExpected: true };
    }

    async function finish(page, proof) {
      await expect(page.getByRole('heading', { name: 'Founding provider fixture callback' })).toBeVisible();
      const tokens = await oidc.authorizationCodeGrant(settings, new URL(page.url()), proof);
      const claims = tokens.claims();
      assert.equal(claims.iss, issuer.href);
      assert.equal(claims.email, user.email);
      assert.equal(claims.sub, user.path.split('/').at(-1));
      return claims;
    }

    const ordinary = await browser.newPage();
    const before = await finish(ordinary, await start(ordinary));
    assert.equal(before.email_verified, false);
    assert.equal(verifiedSubject('teamseed', before), null);
    await ordinary.close();

    const verifying = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pending = await start(verifying, true);
    const form = verifying.locator('#kc-verify-email-form');
    await expect(form).toBeVisible();
    const evidence = process.env.TEAMSEED_FOUNDING_PROVIDER_EVIDENCE;
    async function capture(state) {
      if (!evidence) return;
      await mkdir(evidence, { recursive: true });
      for (const [width, height, suffix] of [[1280, 750, ''], [390, 750, '-mobile']]) {
        await verifying.setViewportSize({ width, height });
        await verifying.evaluate(() => document.fonts.ready);
        await verifying.screenshot({ path: join(evidence, `${state}${suffix}.png`), fullPage: true });
      }
    }
    await expect(verifying.getByText('Open it to continue setting up Teamseed.', { exact: false })).toBeVisible();
    for (const button of await form.getByRole('button').all()) assert.ok((await button.boundingBox()).height >= 44);
    await capture('verification-prompt');
    await visuals.capture(verifying, 'verify-email-prompt', 'unverified bundled account',
      'Open targeted verification and inspect the verified-sign-in instructions',
      { path: '/realms/teamseed/login-actions/required-action' });
    const sentAfter = Date.now() - 1000;
    await form.getByRole('button', { name: 'Send verification email', exact: true }).click({ timeout: 5000 });
    const link = await mailActionLink(user.email, /verify email/i, sentAfter);
    await expect(form.getByRole('button', { name: 'Re-send verification email' })).toBeVisible();
    await capture('verification-sent');
    await visuals.capture(verifying, 'verify-email-sent', 'unverified bundled account',
      'Send the native verification email and wait for delivery through Mailpit',
      { path: '/realms/teamseed/login-actions/required-action' });
    await verifying.goto(link.href);
    const after = await finish(verifying, pending);
    assert.equal(after.email_verified, true);
    assert.equal(after.sub, before.sub);
    assert.equal(verifiedSubject('teamseed', after), before.sub);
    passed = true;
  } finally {
    await browser?.close();
    server.close();
    if (clientPath) assert.equal((await identityAdmin(clientPath, { method: 'DELETE' })).status, 204);
    await removeUsers();
    await visuals.finish(passed);
  }
});
