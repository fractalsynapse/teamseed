import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { sandboxMcpClient } from './live-clients.ts';
import { csrfForRequest } from '../../packages/access/src/browser-sessions.ts';
import { foundingDrafts, founder, setupDocuments, setupRatifications } from './founding-setup-fixture.mts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import { sql } from '../visual/db.mts';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN!;
function stack(...args: string[]) {
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  assert.equal(project, process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  return execFileSync('docker', ['compose', '-p', project!, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const scopedDraft = {
  ...setupDocuments(),
  chambers: foundingDrafts.weighted.chambers.map(({ class: key, name }) => ({ class: key, name })),
  bylaws: { ...setupDocuments().bylaws, bodyMarkdown:
    '## Article II, §2.3 · Grower admissions\nThe Membership administrator may admit a grower who meets the approved eligibility criteria.\n\n'
    + '## Article II, §2.4 · Shop eligibility\nThe Riverbend Partner Registry determines shop eligibility.' },
};
const api = origin + '/api/v1';

test('founder records exact admissions and a connected service reports eligibility over both gateways', {
  skip: !project || Boolean(process.env.TEAMSEED_DEMO_WORKSPACE_ID), timeout: 140_000,
}, async () => {
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const visuals = await foundingCaptures('founding-setup', 'admissions');
  let passed = false;
  try {
    const operator = await provider.addUser('teamseed', { ...founder, nickname: 'admissions-founder' });
    const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' });
    const page = await context.newPage();
    const status = async (request, expected = 200) => {
      const response = await request;
      const actual = await response.text();
      assert.equal(typeof response.status === 'function' ? response.status() : response.status, expected, actual);
      return JSON.parse(actual);
    };
    await page.goto(origin + '/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, operator);
    await expect(page.getByRole('heading', { name: 'Claim this installation' })).toBeVisible();
    await page.getByLabel('Setup credential').fill(stack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await expect(page.getByLabel('Cooperative name')).toBeVisible();
    const claimed = await status(context.request.get(api + '/installation/setup'));
    const write = (path, data, method = 'POST', csrf = claimed.csrfToken) => context.request.fetch(api + path, {
      method, data, headers: { Origin: origin, 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
    });
    const ready = await status(write('/installation/setup/draft', { expectedRevision: claimed.revision, draft: scopedDraft }, 'PUT'));
    assert.ok(ready.bylawBodySha256);
    await status(write('/installation/setup/draft', { expectedRevision: ready.revision, draft: { ...scopedDraft,
      chambers: [{ ...scopedDraft.chambers[0], admission: { kind: 'human_review', sectionId: 'missing',
        bylawBodySha256: ready.bylawBodySha256, authorityLabel: 'Membership administrator',
        initialReviewer: 'founding_administrator', requiresDecision: false } }, ...scopedDraft.chambers.slice(1)] } }, 'PUT'), 422);
    await status(write('/installation/setup/draft', { expectedRevision: ready.revision, draft: scopedDraft, ratifications: setupRatifications(ready) }, 'PUT'));
    await page.goto(origin + '/setup');
    await page.getByRole('button', { name: 'Set up chamber admissions' }).click();
    await expect(page).toHaveURL(/step=admissions$/);
    const growers = page.getByRole('article', { name: 'Growers' });
    const shops = page.getByRole('article', { name: 'Local shops' });
    await growers.getByLabel('Who admits members?').selectOption('human_review');
    await growers.getByLabel('Authorized role or body').fill('Membership administrator');
    await growers.getByLabel('Bylaw section').selectOption({ label: 'Article II, §2.3 · Grower admissions' });
    await shops.getByLabel('Who admits members?').selectOption('connected_system');
    await shops.getByLabel('System name').fill('Riverbend Partner Registry');
    await shops.getByLabel('Bylaw section').selectOption({ label: 'Article II, §2.4 · Shop eligibility' });
    await page.getByRole('checkbox', { name: /ratified the bylaws/ }).check();
    await visuals.capture(page, 'chamber-admissions', 'verified claim owner', 'Configure human review, connected system and deferred admissions; attest to ratification');
    const selected = growers.getByRole('button', { name: 'Read selected section' });
    await selected.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Grower admissions' });
    await expect(dialog).toContainText('The Membership administrator may admit a grower');
    await visuals.capture(page, 'bylaw-section-open', 'verified claim owner', 'Read the saved Growers provision without losing the form');
    await page.keyboard.press('Escape');
    await expect(selected).toBeFocused();
    await expect(growers.getByLabel('Authorized role or body')).toHaveValue('Membership administrator');
    await page.getByRole('button', { name: 'Record founding setup' }).click();
    await expect(page.getByRole('heading', { name: 'Your cooperative is ready' })).toBeVisible();
    const { receipt } = await status(context.request.get(api + '/installation/setup'));
    assert.deepEqual(receipt.chamberAdmissions.map(row => row.state), ['human_review', 'connection_required', 'unconfigured']);
    await expect(page.getByRole('link', { name: 'Invite a member' })).toBeVisible();
    const currentTime = receipt.recordedAt;
    try {
      if (process.env.TEAMSEED_FOUNDING_ADMISSIONS) {
        sql(`UPDATE installation_founding SET receipt=jsonb_set(receipt,'{recordedAt}',to_jsonb('2026-12-08T15:00:00.000Z'::text))`);
        await page.reload();
      }
      await visuals.capture(page, 'admissions-receipt', 'founding administrator', 'Reopen the recorded receipt with three chamber states');
    } finally {
      if (process.env.TEAMSEED_FOUNDING_ADMISSIONS) sql(`UPDATE installation_founding SET receipt=jsonb_set(receipt,'{recordedAt}',to_jsonb('${currentTime}'::text))`);
    }
    const list = await status(context.request.get(api + '/admin/invitations/chambers'));
    assert.deepEqual(list.items.map(item => item.class), ['growers']);
    const growersSaved = await status(context.request.get(api + '/admin/chambers/chamber_growers'));
    assert.equal(growersSaved.admission.bylaw.versionId, receipt.bylaws.versionId);
    assert.ok(growersSaved.admission.bylaw.path.startsWith(receipt.bylaws.path + '#'));
    const { tokens } = await provisionIntegration(provider.identityAdmin);
    await expect.poll(async () => (await fetch(origin + '/readyz').catch(() => null))?.status).toBe(200);
    await page.goto(origin + '/work/admin/chambers/chamber_local-shops');
    const cookie = (await context.cookies()).find(row => row.name === 'teamseed_session');
    assert.ok(cookie);
    const csrf = csrfForRequest(new Request(origin, { headers: { cookie: `teamseed_session=${cookie.value}` } }));
    assert.ok(csrf);
    const settings = page.getByRole('heading', { name: 'Chamber admissions' }).locator('..');
    await settings.getByLabel('Who admits members?').selectOption('connected_system');
    await settings.getByLabel('Provisioned connection').selectOption('riverbend');
    await expect(settings.getByLabel('Bylaw section')).toContainText('Article II, §2.4 · Shop eligibility');
    await settings.getByRole('button', { name: 'Save admissions' }).click();
    await expect.poll(async () => (await status(context.request.get(api + '/admin/chambers/chamber_local-shops'))).admission.state)
      .toBe('connected_system');
    const holder = await status(write('/admin/membership-organizations', { name: 'Riverbend Tool Shop' }, 'POST', csrf), 201);
    const body = { externalHolderId: 'shop-1', sourceRevision: 2, eligible: true, observedAt: new Date().toISOString(), evidenceRef: 'Registry confirmation' };
    const report = (chamberId, payload, token = tokens.api) => fetch(`${api}/chambers/${chamberId}/membership-eligibility`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(payload),
    });
    await status(report('chamber_local-shops', body), 404);
    await status(report('chamber_growers', body), 404);
    await status(report('chamber_local-shops', body, tokens.mcp), 401);
    await status(write('/admin/chambers/chamber_local-shops/admission-holders/shop-1', { holderKind: 'organization',
      holderId: holder.id, evidenceRef: 'Verified registry association' }, 'PUT', csrf));
    const admitted = await status(report('chamber_local-shops', body));
    assert.ok(admitted.membershipId);
    assert.equal(admitted.recordedVia, 'api');
    await status(report('chamber_local-shops', { ...body, sourceRevision: 1 }), 409);
    await status(report('chamber_local-shops', { ...body, eligible: false }), 409);
    const { client, transport } = sandboxMcpClient(tokens.mcp, new URL(origin + '/mcp'));
    try {
      await client.connect(transport);
      const parameters = { chamberId: 'chamber_local-shops', ...body };
      const replay = await client.callTool({ name: 'teamseed_record_chamber_eligibility', arguments: { ...parameters, idempotencyKey: randomUUID() } });
      assert.deepEqual(replay.structuredContent, { ok: true, result: admitted });
      const update = await client.callTool({ name: 'teamseed_record_chamber_eligibility',
        arguments: { ...parameters, eligible: false, sourceRevision: 3, idempotencyKey: randomUUID() } });
      assert.equal(update.structuredContent?.ok, true, JSON.stringify(update.structuredContent));
      assert.equal((update.structuredContent as any).result.recordedVia, 'mcp');
    } finally { await client.close(); }
    const member = await status(context.request.get(api + '/admin/memberships/' + admitted.membershipId));
    assert.equal(member.state, 'revoked');
    assert.equal(member.organizationId, holder.id);
    assert.equal(sql("SELECT count(*) FROM membership_representations;"), '0');
    await page.close();
    passed = true;
  } finally {
    await browser.close();
    await provider.removeUsers();
    if (!passed) await visuals.finish(false).catch(() => {});
    else await visuals.finish(true);
  }
});

async function provisionIntegration(admin) {
  const realm = '/admin/realms/teamseed';
  const clientId = 'admissions-' + randomUUID().slice(0, 8);
  const scopeIds: Record<string, string> = {};
  for (const name of ['membership:sync', 'admissions-api', 'admissions-mcp']) {
    const gateway = name.replace('admissions-', '');
    const mapper = { name: 'gateway-audience', protocol: 'openid-connect', protocolMapper: 'oidc-audience-mapper',
      config: { 'included.custom.audience': origin + (gateway === 'api' ? '/api/v1' : '/mcp'), 'access.token.claim': 'true' } };
    const made = await admin(realm + '/client-scopes', { method: 'POST', body: JSON.stringify({ name,
      protocol: 'openid-connect', attributes: { 'include.in.token.scope': 'true' }, protocolMappers: name.startsWith('admissions-') ? [mapper] : [] }) });
    assert.equal(made.status, 201, await made.text());
    scopeIds[name] = new URL(made.headers.get('location')!).pathname.split('/').at(-1)!;
  }
  const created = await admin(realm + '/clients', { method: 'POST', body: JSON.stringify({ clientId, publicClient: false, clientAuthenticatorType: 'client-secret', enabled: true,
    protocol: 'openid-connect', serviceAccountsEnabled: true, standardFlowEnabled: false, directAccessGrantsEnabled: false }) });
  assert.equal(created.status, 201, await created.text());
  const client = new URL(created.headers.get('location')!).pathname;
  for (const [name, id] of Object.entries(scopeIds)) {
    const assignment = await admin(client + '/optional-client-scopes/' + id, { method: 'PUT' });
    assert.equal(assignment.status, 204, name);
  }
  const account = await (await admin(client + '/service-account-user')).json();
  const secret = (await (await admin(client + '/client-secret')).json()).value;
  assert.ok(secret);
  process.env.TEAMSEED_ADMISSION_CONNECTIONS = JSON.stringify([{ id: 'riverbend', label: 'Riverbend Partner Registry',
    clientId, subject: account.id, enabled: true }]);
  stack('up', '--wait', '--wait-timeout', '45', '--no-deps', '--force-recreate', 'app');
  const tokens: Record<string, string> = {};
  for (const gateway of ['api', 'mcp']) {
    const response = await fetch(process.env.TEAMSEED_ACCEPTANCE_ISSUER + '/protocol/openid-connect/token', { method: 'POST',
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: secret,
        scope: 'membership:sync admissions-' + gateway }) });
    const reply = await response.json();
    assert.equal(response.status, 200, reply.error_description ?? reply.error);
    tokens[gateway] = reply.access_token;
  }
  return { tokens };
}
