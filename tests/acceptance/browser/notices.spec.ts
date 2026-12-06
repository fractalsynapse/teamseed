import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { sandboxToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('notice preferences persist and an unread report reopens the exact record', async ({ page, isMobile }) => {
  await signIn(page, '/work/account', isMobile ? 'operator' : 'employee');
  const preferencesPath = '/api/v1/account/notice-preferences';
  const original = await page.request.get(preferencesPath);
  expect(original.status()).toBe(200);
  const { enabledTopics } = await original.json();
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const title = `Supplier participation notice ${randomUUID().slice(0, 8)}`;
  try {
    const progress = page.getByRole('checkbox', { name: 'Progress updates' });
    await progress.uncheck();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByText('Preferences saved.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(progress).not.toBeChecked();

    const posted = await page.request.post('/api/v1/documents/doc_improve_supplier_participation/progress-updates', {
      data: { versionId: 'ver_improve_supplier_participation_1', title, note: 'Open the exact edition to review its success criterion.', evidence: [] },
      headers: { Authorization: `Bearer ${await sandboxToken('api')}`, 'Idempotency-Key': randomUUID() },
    });
    expect(posted.status()).toBe(201);
    const update = await posted.json();

    await page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Notices' }).click();
    await expect(page.getByRole('heading', { name: 'Notices', level: 1, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: title })).toHaveCount(0);
    await page.getByRole('link', { name: 'Notice preferences' }).click();
    await progress.check();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByText('Preferences saved.', { exact: true })).toBeVisible();
    await page.goto('/work/account/notices');
    await expect(async () => {
      await page.reload();
      await expect(page.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', update.path, { timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    const notice = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title, exact: true }) });
    await expect(notice.getByText('Unread', { exact: true })).toBeVisible();
    const header = page.getByRole('banner');
    const expectSessionCount = async () => {
      // Notice delivery can finish between the server-rendered header and the reference read.
      const session = await page.request.get('/api/v1/me');
      expect(session.status()).toBe(200);
      const { unreadNoticeCount } = await session.json();
      const name = unreadNoticeCount ? `Notices, ${unreadNoticeCount} unread` : 'Notices';
      await expect(header.getByRole('link', { name, exact: true })).toBeVisible({ timeout: 750 });
    };
    await expect(async () => { await page.reload(); await expectSessionCount(); }).toPass({ timeout: 10_000 });
    await notice.getByRole('button', { name: 'Mark read' }).click();
    await expect(notice.getByText('Unread', { exact: true })).toHaveCount(0);
    await expect(expectSessionCount).toPass({ timeout: 10_000 });
    await notice.getByRole('link', { name: title, exact: true }).click();
    await expect(page.getByRole('article', { name: 'Cited update' })).toBeFocused();
  } finally {
    const restored = await page.request.put(preferencesPath, { data: { enabledTopics },
      headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() } });
    expect(restored.status()).toBe(200);
  }
});

test('queued report survives disabled delivery and opens after restart', async ({ page, isMobile }) => {
  const mode = process.env.TEAMSEED_ACCEPTANCE_NOTICE_MODE;
  const title = process.env.TEAMSEED_ACCEPTANCE_NOTICE_TITLE;
  test.skip(isMobile || !title || !['disabled', 'enabled'].includes(mode ?? ''), 'Run with the same title against an isolated stack before and after enabling delivery.');
  await signIn(page, '/work/account/notices', 'operator');
  if (mode === 'disabled') {
    const posted = await page.request.post('/api/v1/documents/doc_improve_supplier_participation/progress-updates', {
      data: { versionId: 'ver_improve_supplier_participation_1', title, note: 'Verify restart of the notice projection.', evidence: [] },
      headers: { Authorization: `Bearer ${await sandboxToken('api')}`, 'Idempotency-Key': randomUUID() },
    });
    expect(posted.status()).toBe(201);
    const report = await posted.json();
    const audit = await page.request.get('/api/v1/admin/audit?limit=5');
    expect(audit.status()).toBe(200);
    expect((await audit.json()).items).toContainEqual(expect.objectContaining({ target: expect.objectContaining({ id: report.id }) }));
    await page.reload();
    await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);
  } else {
    const notice = page.getByRole('link', { name: title, exact: true });
    await expect(async () => { await page.reload(); await expect(notice).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 10_000 });
    await notice.click();
    await expect(page.getByRole('article', { name: 'Cited update' }).getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
});
