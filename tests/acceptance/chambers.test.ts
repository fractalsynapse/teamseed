import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { apiEndpoint } from '../../packages/ui/src/site/api-client.ts';
import { signIn } from './browser/sign-in.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const directory = apiEndpoint('listManagedChambers');
const exact = (id: string) => apiEndpoint('getManagedChamber').replace('{chamberId}', id);

test('the chamber registry is a browser-only workspace administration capability', async () => {
  const endpoint = new URL(directory, origin);
  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal((await fetch(endpoint, { headers: { Authorization: `Bearer ${await sandboxToken('api')}` } })).status, 403);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    assert.ok((await client.listTools()).tools.every(({ name }) => !name.includes('chamber')));
    assert.ok((await client.listResourceTemplates()).resourceTemplates.every(({ uriTemplate }) => !uriTemplate.includes('chamber')));
  } finally { await client.close(); }
});

test('an operator can record, rename, and archive a chamber at its stable addresses', async () => {
  const browser = await chromium.launch();
  try {
    const operator = await browser.newPage({ baseURL: origin.href });
    await signIn(operator, '/work/account', 'operator');
    const csrf = await operator.locator('input[name="csrf"]').inputValue();
    const headers = (key = randomUUID(), proof = csrf) => ({ 'X-CSRF-Token': proof, 'Idempotency-Key': key });
    const read = await operator.request.get(directory);
    assert.equal(read.status(), 200);
    assert.equal(read.headers()['cache-control'], 'private, no-store');
    const { items: legacy } = await read.json();
    assert.deepEqual(legacy.slice(0, 4).map(({ class: key }: { class: string }) => key), ['employee', 'customer', 'supplier', 'investor']);

    const intent = { name: 'Delivery partners', admissionMode: 'recorded_governance_decision' };
    const key = randomUUID();
    const incorrectProof = (csrf[0] === 'A' ? 'B' : 'A') + csrf.slice(1);
    assert.equal((await operator.request.post(directory, { data: intent, headers: headers(key, incorrectProof) })).status(), 403);
    const create = await operator.request.post(directory, { data: intent, headers: headers(key) });
    assert.equal(create.status(), 201);
    const saved = await create.json();
    assert.equal(saved.name, intent.name);
    assert.equal(saved.revision, 1);
    assert.equal(saved.policyInForce, false);
    const replay = await operator.request.post(directory, { data: intent, headers: headers(key) });
    assert.equal(replay.status(), 201);
    assert.deepEqual(await replay.json(), saved);
    const choices = await operator.request.get(apiEndpoint('listInvitationChambers'));
    assert.equal(choices.status(), 200);
    assert.ok((await choices.json()).items.some((item: { class: string }) => item.class === saved.class));

    const rename = await operator.request.patch(exact(saved.id), { data: { expectedRevision: 1, name: 'Logistics partners' }, headers: headers() });
    assert.equal(rename.status(), 200);
    const renamed = await rename.json();
    assert.equal(renamed.revision, 2);
    assert.equal(renamed.class, saved.class);
    assert.equal(renamed.path, saved.path);
    assert.equal(renamed.name, 'Logistics partners');
    const stale = await operator.request.patch(exact(saved.id), { data: { expectedRevision: 1, name: 'Earlier edit' }, headers: headers() });
    assert.equal(stale.status(), 409);
    assert.equal((await stale.json()).code, 'version_conflict');

    const denied = await operator.request.patch(exact(legacy[0].id), { data: { expectedRevision: legacy[0].revision, state: 'archived' }, headers: headers() });
    assert.equal(denied.status(), 409);
    const failure = await denied.json();
    assert.equal(failure.code, 'transition_conflict');
    assert.ok(failure.details.chamberArchiveBlockers.some((item: { kind: string }) => item.kind === 'governing_policy'));

    const archive = await operator.request.patch(exact(saved.id), { data: { expectedRevision: 2, state: 'archived' }, headers: headers() });
    assert.equal(archive.status(), 200);
    assert.equal((await archive.json()).state, 'archived');
    const resumed = await operator.request.get(exact(saved.id));
    assert.equal(resumed.status(), 200);
    assert.equal((await resumed.json()).revision, 3);
    const memberPath = apiEndpoint('getChamber').replace('{chamberId}', saved.id);
    const history = await operator.request.get(memberPath);
    assert.equal(history.status(), 200);
    assert.equal((await history.json()).chamber.state, 'archived');
    const active = await operator.request.get(apiEndpoint('listChambers'));
    assert.equal(active.status(), 200);
    assert.ok((await active.json()).items.every((item: { id: string }) => item.id !== saved.id));
  } finally {
    await browser.close();
  }
});

test('the operator completes chamber setup and archive in the browser at both widths', async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ baseURL: origin.href, viewport: { width, height: width === 390 ? 844 : 868 } });
      try {
        const name = `Regional contributors ${width}`;
        const chamberButton = async (name: string) => {
          const button = page.getByRole('button', { name, exact: true });
          const island = page.locator('astro-island').filter({ has: button });
          await expect(island).not.toHaveAttribute('ssr', '');
          return button;
        };
        await signIn(page, '/work/admin', 'operator');
        await page.getByRole('link', { name: 'Chambers', exact: true }).click();
        await page.getByRole('link', { name: 'New chamber' }).click();
        const create = await chamberButton('Create chamber');
        await create.click();
        await page.getByRole('heading', { name: 'Enter a chamber name' }).waitFor();
        await page.getByLabel('Chamber name').fill(name);
        await create.click();
        await page.getByRole('heading', { name: 'Chamber created' }).waitFor();
        await page.getByText('Admissions not set up.', { exact: true }).waitFor();
        assert.match(page.url(), /\/work\/admin\/chambers\/chamber_/);
        const save = await chamberButton('Save changes');
        await page.getByLabel('Chamber name').fill(`Verified ${name}`);
        await save.click();
        await page.getByRole('heading', { name: 'Chamber settings saved' }).waitFor();
        await page.getByRole('link', { name: 'Review archive' }).click();
        const archive = await chamberButton(`Archive Verified ${name}`);
        await archive.click();
        await page.getByRole('heading', { name: 'Chamber archived' }).waitFor();
        await page.getByRole('link', { name: 'Read chamber history' }).click();
        await page.getByRole('heading', { name: `Verified ${name}` }).waitFor();
        const chamberId = new URL(page.url()).pathname.split('/').at(-1)!;
        const history = await page.request.get(apiEndpoint('getChamber').replace('{chamberId}', chamberId));
        assert.equal(history.status(), 200);
        const { chamber } = await history.json();
        assert.equal(chamber.state, 'archived');
        await page.locator(`time[datetime="${chamber.archivedAt}"]`).waitFor();
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
});
