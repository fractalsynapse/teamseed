import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { bundledKeycloakAdmin } from '../../packages/access/src/bundled-keycloak-admin.ts';
import { readLocalConfig } from '../../packages/runtime/src/local-config.ts';
import { signIn } from './browser/sign-in.ts';
import { issuer, origin, sandboxMcpClient, sandboxToken, sponsoredToken } from './live-clients.ts';

const run = promisify(execFile);
const project = process.env.TEAMSEED_AUDIT_PROJECT;
const documentId = 'doc_supplier_onboarding';
const versionId = 'ver_supplier_onboarding_3';
const exactPath = `/api/v1/documents/${documentId}/versions/${versionId}`;
const memberPath = '/work/account/membership';

function compose(args, env = process.env) {
  return run('docker', ['compose', '-p', project, ...args], { env, timeout: 170_000 });
}

async function readAdmin(query, path) {
  const response = await query(path);
  assert.equal(response.status, 200, path);
  return response.json();
}

async function findClient(query, clientId) {
  const matches = await readAdmin(query, `/clients?clientId=${encodeURIComponent(clientId)}`);
  const [client] = matches.filter(item => item.clientId === clientId);
  assert.ok(client?.id, clientId);
  return `/clients/${encodeURIComponent(client.id)}`;
}

async function updateClient(query, path, value) {
  assert.equal((await query(path, { method: 'PUT', body: value })).status, 204, path);
}

function browserSettings(address) {
  const callback = new URL('/auth/oidc/callback', address).href;
  return { redirectUris: [callback], webOrigins: [address.origin], logout: callback };
}

function savedBrowserSettings(client) {
  const { redirectUris, webOrigins, attributes } = client;
  return { redirectUris, webOrigins, logout: attributes['post.logout.redirect.uris'] };
}

async function relocateBrowserClient(query, path, oldAddress, address) {
  const previous = await readAdmin(query, path);
  assert.deepEqual(savedBrowserSettings(previous), browserSettings(oldAddress));
  const { redirectUris, webOrigins, logout } = browserSettings(address);
  await updateClient(query, path, { ...previous, redirectUris, webOrigins,
    attributes: { ...previous.attributes, 'post.logout.redirect.uris': logout } });
  assert.deepEqual(savedBrowserSettings(await readAdmin(query, path)), browserSettings(address));
}

function gatewayAudience(address, gateway) {
  return new URL(gateway === 'api' ? '/api/v1' : '/mcp', address).href;
}

async function relocateServiceClients(query, previous, address) {
  for (const kind of ['sandbox', 'sponsored']) {
    for (const gateway of ['api', 'mcp']) {
      const path = await findClient(query, `teamseed-${kind}-${gateway}`);
      const models = `${path}/protocol-mappers/models`;
      const mappers = await readAdmin(query, models);
      const [mapper] = mappers.filter(item => item.protocolMapper === 'oidc-audience-mapper' &&
        item.config['included.custom.audience'] === gatewayAudience(previous, gateway));
      assert.ok(mapper?.id, models);
      const endpoint = `${models}/${encodeURIComponent(mapper.id)}`;
      const audience = gatewayAudience(address, gateway);
      await updateClient(query, endpoint, { ...mapper, config: { ...mapper.config, 'included.custom.audience': audience } });
      const token = await (kind === 'sandbox' ? sandboxToken : sponsoredToken)(gateway);
      const { aud, iss } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      assert.equal(iss, issuer.href);
      assert.ok([aud].flat().includes(audience));
      assert.ok(![aud].flat().includes(gatewayAudience(previous, gateway)));
    }
  }
}

async function memberAt(browser, address, account, verifySignOut = false) {
  const page = await browser.newPage({ baseURL: address.href });
  try {
    await signIn(page, memberPath, account);
    await expect(page).toHaveURL(new URL(memberPath, address).href);
    const response = await page.request.get('/api/v1/me');
    assert.equal(response.status(), 200);
    const { participantId, sessionIdentityId, memberships, membershipParticipation } = await response.json();
    assert.ok(participantId && sessionIdentityId);
    if (verifySignOut) {
      await page.goto('/work/account');
      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL(url => url.origin === address.origin && ['/', '/sign-in'].includes(url.pathname));
      await page.goto(memberPath);
      await expect(page).toHaveURL(url => url.origin === address.origin && url.pathname === '/sign-in');
    }
    return { participantId, sessionIdentityId, memberships, membershipParticipation };
  } finally { await page.close(); }
}

async function exactEdition(address, token) {
  const response = await fetch(new URL(exactPath, address), { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  const edition = await response.json();
  assert.equal(edition.id, versionId);
  return edition;
}

test('a retained Keycloak realm can move Teamseed to a different portal address', async () => {
  assert.equal(process.env.TEAMSEED_WEBSITE_AUDIT, '1');
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  assert.equal(project, process.env.COMPOSE_PROJECT_NAME);
  assert.equal(origin.hostname, '127.0.0.1');
  assert.equal(issuer.hostname, origin.hostname);
  const address = new URL(origin);
  address.port = process.env.TEAMSEED_RELOCATION_AUDIT_PORT ?? '14424';
  assert.notEqual(address.origin, origin.origin);
  assert.notEqual(address.origin, process.env.WEBSITE_ORIGIN);
  const keycloak = bundledKeycloakAdmin({ ...readLocalConfig(), issuer, identityOrigin: new URL(issuer.origin) });
  assert.ok(keycloak, 'Use the disposable audit Keycloak admin credential.');
  const cutoverEnv = { ...process.env, TEAMSEED_PORT: address.port, WEBSITE_PORT: origin.port,
    WEBSITE_ORIGIN: origin.origin, TEAMSEED_PUBLIC_READER_ORIGIN: origin.origin, TEAMSEED_BROWSER_ORIGIN: address.origin };
  const browser = await chromium.launch();
  try {
    const operator = await memberAt(browser, origin, 'operator');
    const supplier = await memberAt(browser, origin, 'supplier');
    const oldApi = await sandboxToken('api');
    const oldMcp = await sandboxToken('mcp');
    const savedEdition = await exactEdition(origin, oldApi);
    const originalBrowserClient = await findClient(await keycloak(), 'teamseed-web');

    await compose(['stop', 'app', 'website', 'identity']);
    await compose(['up', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '150', 'identity'], cutoverEnv);
    await compose(['up', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '120', 'app', 'website'], cutoverEnv);
    const admin = await keycloak();
    const client = await findClient(admin, 'teamseed-web');
    assert.equal(client, originalBrowserClient);
    assert.deepEqual(savedBrowserSettings(await readAdmin(admin, client)), browserSettings(origin));
    const refused = await browser.newPage({ baseURL: address.href });
    try {
      await refused.goto(memberPath);
      const [failure] = await Promise.all([
        refused.waitForResponse(response => new URL(response.url()).pathname.endsWith('/protocol/openid-connect/auth')),
        refused.getByRole('link', { name: 'Use your Teamseed account', exact: true }).click(),
      ]);
      assert.equal(failure.status(), 400);
    } finally { await refused.close(); }

    await relocateBrowserClient(admin, client, origin, address);
    await relocateServiceClients(admin, origin, address);
    assert.deepEqual(await memberAt(browser, address, 'operator', true), operator);
    assert.deepEqual(await memberAt(browser, address, 'supplier', true), supplier);
    const landing = await browser.newPage({ baseURL: origin.href });
    try {
      assert.equal((await landing.goto('/'))?.status(), 200);
      await expect(landing.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', `${address.origin}/sign-in`);
    } finally { await landing.close(); }

    const edition = await exactEdition(address, await sandboxToken('api'));
    assert.deepEqual(edition, savedEdition);
    assert.equal((await fetch(new URL(exactPath, address), { headers: { Authorization: `Bearer ${oldApi}` } })).status, 401);
    const mcp = new URL('/mcp', address);
    assert.equal((await fetch(mcp, { method: 'POST', headers: { Authorization: `Bearer ${oldMcp}` } })).status, 401);
    const { client: reader, transport } = sandboxMcpClient(await sandboxToken('mcp'), mcp);
    try {
      await reader.connect(transport);
      const resource = await reader.readResource({ uri: edition.citationUri });
      assert.deepEqual(JSON.parse(resource.contents[0].text), edition);
    } finally { await reader.close(); }
  } finally { await browser.close(); }
});
