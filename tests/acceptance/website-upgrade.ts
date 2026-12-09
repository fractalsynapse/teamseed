import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { publicEditions } from '../fixtures/public-editions.ts';
const legacyEditions = publicEditions();

export async function verifyMigratedWebsite(canonicalOrigin: string) {
  assert.equal(process.env.TEAMSEED_WEBSITE_AUDIT, '1');
  assert.equal(canonicalOrigin, process.env.WEBSITE_ORIGIN);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: canonicalOrigin });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    for (const { slug, versionId, title } of [legacyEditions.purpose, ...legacyEditions.objectives]) {
      const current = `/record/${slug}`;
      const exact = `${current}/versions/${versionId}`;
      assert.equal((await page.goto(current))?.status(), 200, current);
      await expect(page.getByRole('link', { name: 'Read exact edition', exact: true })).toHaveAttribute('href', exact);
      await page.getByRole('link', { name: 'Read exact edition', exact: true }).click();
      await expect(page).toHaveURL(canonicalOrigin + exact);
      await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Copy citation', exact: true }).click();
      await expect(page.getByText('Citation copied.', { exact: true })).toBeVisible();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), canonicalOrigin + exact);
    }

    const pack = await page.request.get('/api/v1/public/knowledge-export?shelves=purpose_and_objectives');
    assert.equal(pack.status(), 200);
    const markdown = await pack.text();
    for (const { slug, versionId } of [legacyEditions.purpose, ...legacyEditions.objectives]) {
      assert.ok(markdown.includes(`Citation: <${canonicalOrigin}/record/${slug}/versions/${versionId}>`));
    }

    await page.goto('/get-involved?topic=supplier#contact');
    const form = page.getByRole('form', { name: 'Contact Fractal Synapse' });
    await form.getByLabel('Name', { exact: true }).fill('Upgrade audit');
    await form.getByLabel('Email address').fill(`${randomUUID()}@example.invalid`);
    await form.getByLabel('Message', { exact: true }).fill('We would like to discuss a supplier partnership.');
    const [accepted] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/public/inquiries'),
      form.getByRole('button', { name: 'Send message' }).click(),
    ]);
    assert.equal(accepted.status(), 201);
    const { id } = await accepted.json();
    await expect(page.getByText(id, { exact: true })).toBeVisible();
    await expect.poll(async () => {
      const mail = await fetch(`${process.env.WEBSITE_ACCEPTANCE_MAIL}/api/v1/messages?limit=50`);
      const { messages } = await mail.json() as { messages: { Subject: string }[] };
      return messages.filter(({ Subject }) => Subject.includes(id)).length;
    }).toBe(1);
  } finally { await browser.close(); }
}
