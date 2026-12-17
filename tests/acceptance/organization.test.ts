import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { apiEndpoint } from '../../packages/ui/src/site/api-client.ts';
import { compileSchema, loadContracts } from '../../packages/runtime/src/product-catalog.ts';
import { signIn } from './browser/sign-in.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const publicProfile = new URL(apiEndpoint('getPublicWorkspaceProfile'), origin);
const settings = apiEndpoint('getOrganizationSettings');
const { bundle } = loadContracts();
const validateProfile = compileSchema(bundle({ $ref: '#/components/schemas/PublicWorkspaceProfile' }));

test('the installation profile is public and its settings require workspace administration', async () => {
  const result = await fetch(publicProfile);
  assert.equal(result.status, 200);
  const profile = await result.json();
  assert.equal(profile.appOrigin, origin.origin);
  assert.equal(profile.publicReaderMode, 'built_in');
  assert.equal(profile.publicRecordOrigin, origin.origin);
  assert.ok(profile.name.trim());
  assert.equal(validateProfile(profile), true, JSON.stringify(validateProfile.errors));
  const endpoint = new URL(settings, origin);
  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal((await fetch(endpoint, { headers: { Authorization: `Bearer ${await sandboxToken('api')}` } })).status, 403);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.ok(tools.every(({ name }) => !name.includes('organization_settings')));
    const { resourceTemplates } = await client.listResourceTemplates();
    assert.ok(resourceTemplates.every(({ uriTemplate }) => !uriTemplate.includes('organization-settings')));
  } finally { await client.close(); }
});

test('an organization settings save is revisioned, preserves deployment origins, and replays once', async () => {
  const browser = await chromium.launch();
  try {
    const operator = await browser.newPage({ baseURL: origin.href });
    await signIn(operator, '/work/account', 'operator');
    const csrf = await operator.locator('input[name="csrf"]').inputValue();
    const read = await operator.request.get(settings);
    assert.equal(read.status(), 200);
    const initial = await read.json();
    const { profile, revision } = initial;
    const save = (data: object, key = randomUUID(), proof = csrf) => operator.request.put(settings, {
      data, headers: { 'X-CSRF-Token': proof, 'Idempotency-Key': key },
    });
    const data = { name: '  Riverbend Cooperative  ', publicReaderMode: 'built_in', expectedRevision: revision };
    assert.equal((await save(data, randomUUID(), 'invalid-browser-proof')).status(), 403);
    assert.equal((await save({ ...data, appOrigin: 'https://example.invalid' })).status(), 422);
    if (initial.externalReaderOrigin === null) assert.equal((await save({ ...data, publicReaderMode: 'external' })).status(), 422);

    const key = randomUUID();
    const [first, replay] = await Promise.all([save(data, key), save(data, key)]);
    assert.equal(first.status(), 200);
    assert.equal(replay.status(), 200);
    const changed = await first.json();
    try {
      assert.deepEqual(changed, { ...initial, revision: revision + 1, profile: { ...profile, name: 'Riverbend Cooperative' } });
      assert.deepEqual(await replay.json(), changed);
      assert.equal((await save(data)).status(), 409);
      assert.equal((await save({ ...data, name: 'Different name' }, key)).status(), 409);
      assert.deepEqual(await (await fetch(publicProfile)).json(), changed.profile);
    } finally {
      const restore = await save({ name: profile.name, publicReaderMode: profile.publicReaderMode, expectedRevision: changed.revision });
      assert.equal(restore.status(), 200);
    }
  } finally { await browser.close(); }
});

test('the external reader receives canonical book links while Teamseed serves export and record APIs', {
  skip: !process.env.TEAMSEED_PUBLIC_READER_ORIGIN,
}, async () => {
  const browser = await chromium.launch();
  try {
    const operator = await browser.newPage({ baseURL: origin.href });
    await signIn(operator, '/work/account', 'operator');
    const csrf = await operator.locator('input[name="csrf"]').inputValue();
    const operatorHeaders = () => ({ 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() });
    await operator.goto('/work/admin/organization');
    const read = await operator.request.get(settings);
    assert.equal(read.status(), 200);
    const initial = await read.json();
    const save = operator.getByRole('button', { name: 'Save settings' });
    await operator.getByRole('radio', { name: /Use your website/ }).check();
    try {
      await save.click();
      await operator.getByText('Organization settings saved', { exact: true }).waitFor();
      const canonical = initial.externalReaderOrigin;
      assert.equal(await operator.getByRole('link', { name: 'Open public library' }).getAttribute('href'), `${canonical}/record`);
      const paths = ['/record?type=objective&export=choose&shelves=goals', '/record/purpose', '/record/purpose/versions/ver_public_purpose_1'];
      for (const path of paths) {
        const moved = await fetch(new URL(path, origin), { redirect: 'manual' });
        assert.equal(moved.status, 307);
        assert.equal(moved.headers.get('location'), `${canonical}${path}`);
      }
      const hidden = await fetch(new URL('/record/purpose/versions/ver_unknown', origin), { redirect: 'manual' });
      assert.equal(hidden.status, 404);
      assert.equal((await fetch(new URL('/api/v1/public/records/purpose?versionId=ver_public_purpose_1', origin))).status, 200);
      const download = await fetch(new URL('/api/v1/public/knowledge-export', origin));
      assert.equal(download.status, 200);
      assert.ok((await download.text()).includes(`<${canonical}/record/purpose/versions/ver_public_purpose_1>`));

      const prepared = await operator.request.post(apiEndpoint('createPublicationPreview'), { headers: operatorHeaders(), data: {
        source: { kind: 'document', documentId: 'doc_supplier_onboarding', versionId: 'ver_supplier_onboarding_3' }, slug: 'external-review-test',
      } });
      assert.equal(prepared.status(), 201);
      const preview = await prepared.json();
      assert.equal(preview.canPublish, true);
      const address = new URL(preview.edition.editionPath, canonical).href;
      await operator.goto(`/work/admin/publications/previews/${preview.id}`);
      await operator.getByText(address, { exact: true }).waitFor();
      await operator.getByRole('button', { name: 'Publish edition', exact: true }).click();
      const liveEdition = operator.getByRole('link', { name: 'Open public edition' });
      await liveEdition.waitFor();
      assert.equal(await liveEdition.getAttribute('href'), address);
      await operator.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await operator.getByRole('button', { name: 'Copy public link' }).click();
      await operator.getByText('Public link copied.', { exact: true }).waitFor();
      assert.equal(await operator.evaluate(() => navigator.clipboard.readText()), address);
      const result = await operator.request.get(apiEndpoint('getPublicationPreview').replace('{previewId}', preview.id));
      assert.equal(result.status(), 200);
      const { publication } = await result.json();
      await operator.goto(`/work/admin/publications?withdraw=${publication.id}`);
      await operator.getByText(address, { exact: true }).waitFor();
      await operator.getByLabel('Reason recorded for withdrawal').fill('Withdraw the external reader acceptance fixture.');
      await operator.getByRole('button', { name: 'Withdraw public edition' }).click();
      await operator.getByRole('heading', { name: 'Public edition 3 withdrawn' }).waitFor();
      assert.equal((await fetch(new URL(preview.edition.editionPath, origin), { redirect: 'manual' })).status, 404);
    } finally {
      await operator.goto('/work/admin/organization');
      await operator.getByRole('radio', { name: /Use Teamseed/ }).check();
      await save.click();
      await operator.getByText('Public records now open in Teamseed.', { exact: true }).waitFor();
    }
  } finally { await browser.close(); }
});
