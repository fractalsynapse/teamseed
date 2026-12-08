import { expect, test } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';

const membershipPath = '/cooperative/membership';
const intakePath = apiEndpoint('submitPublicInquiry');

test('the supplier entry selects a topic and a lost response can be retried without duplicate intake', async ({ page }) => {
  await page.goto('/get-involved');
  await page.getByRole('link', { name: 'Contact us', exact: true }).click();
  const form = page.getByRole('form', { name: 'Contact Fractal Synapse' });
  await expect(form.getByLabel('Topic')).toHaveValue('supplier');
  await form.getByLabel('Name', { exact: true }).fill('Local Supplier');
  const email = `supplier-${randomUUID()}@example.invalid`;
  await form.getByLabel('Email address').fill(email);
  await form.getByRole('button', { name: 'Send message' }).click();
  await expect(form.getByText('Tell us what you’d like help with.')).toBeVisible();
  const message = 'I would like to discuss a supplier partnership.';
  await form.getByLabel('Message', { exact: true }).fill(message);
  let first: unknown;
  const keys: (string | undefined)[] = [];
  await page.route(`**${intakePath}`, async (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    const response = await route.fetch();
    const saved = await response.json();
    expect(response.status()).toBe(201);
    if (keys.length === 1) {
      first = saved;
      return route.abort('connectionreset');
    }
    expect(saved).toEqual(first);
    return route.fulfill({ response });
  });
  await form.getByRole('button', { name: 'Send message' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(form.getByLabel('Message', { exact: true })).toHaveValue(message);
  await form.getByRole('button', { name: 'Retry submission' }).click();
  await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  const { id } = first as { id: string };
  await expect(page.getByText(id, { exact: true })).toBeVisible();
  const mailpit = new URL(process.env.TEAMSEED_ACCEPTANCE_MAIL ?? 'http://127.0.0.1:18084');
  await expect.poll(async () => {
    const list = await (await fetch(new URL('/api/v1/messages?limit=50', mailpit))).json();
    return list.messages.filter((entry: { Subject: string }) => entry.Subject.includes(id)).length;
  }).toBe(1);
});

test('an anonymous visitor can download the approved prospectus before sending a minimal investor inquiry', async ({ page, isMobile }) => {
  await page.goto(membershipPath);
  await page.getByRole('link', { name: 'Learn about investor membership' }).click();
  await expect(page.getByRole('heading', { name: 'Investing in Fractal Synapse' })).toBeVisible();
  await expect(page.getByText('Platfolio is a central marketplace with an integrated hosting platform.', { exact: true })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download mini prospectus (PDF)' }).click()]);
  const approved = await readFile(new URL('../../../docs/mockups/cooperative/membership/investors/mini-prospectus.pdf', import.meta.url));
  const download = await readFile((await file.path())!);
  const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
  expect(digest(download)).toBe(digest(approved));
  const jump = page.getByRole('link', { name: 'Jump to inquiry' });
  if (isMobile) {
    await jump.click();
    await expect(page).toHaveURL(/#inquiry$/);
  } else {
    await expect(jump).toHaveCount(0);
  }
  const form = page.getByRole('form', { name: 'Start an investor conversation' });
  await form.getByLabel('Name', { exact: true }).fill('Local Investor');
  await form.getByLabel('Email address').fill(`investor-${randomUUID()}@example.invalid`);
  const [result] = await Promise.all([page.waitForResponse((response) => new URL(response.url()).pathname === intakePath),
    form.getByRole('button', { name: 'Send inquiry' }).click()]);
  expect(result.status()).toBe(201);
  expect(Object.keys(result.request().postDataJSON()).sort()).toEqual(['email', 'name', 'topic']);
  expect(Object.keys(await result.json()).sort()).toEqual(['id', 'receivedAt']);
  await expect(page.getByRole('heading', { name: 'Inquiry received' })).toBeVisible();
  expect((await page.request.get(apiEndpoint('getSession'))).status()).toBe(401);
});
