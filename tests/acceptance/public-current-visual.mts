import assert from 'node:assert/strict';
import type { APIRequestContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { pinVisualSnapshot } from './template-visual-fixture.mts';

const current = '/api/v1/public/knowledge-xml/current/preview?shelves=bylaws';
const chooser = '/record?export=choose';
const preview = '/record?export=preview&shelves=bylaws';
const fixtureCutoffs = { before: '2026-12-13T15:30:00Z', after: '2026-12-14T13:00:00Z' };
type Reader = 'public' | 'website';

export async function pinnedPublicCurrent(request: APIRequestContext, origin: string, reader: Reader, state: 'before' | 'after') {
  return withReferenceTime(fixtureCutoffs[state], async () => {
    const url = new URL(current, origin).href;
    const first = await request.get(url);
    assert.equal(first.status(), 200, first.ok() ? undefined : await first.text());
    const series = await first.json();
    const suffix = reader === 'public' ? (state === 'before' ? '2401' : '2402') : (state === 'before' ? '2501' : '2502');
    const id = 'xml_snapshot_e5eca718-2b7e-4e2f-9667-124263ac' + suffix;
    assert.equal(series.head.asOf, new Date(fixtureCutoffs[state]).toISOString());
    if (series.head.snapshotId !== id) await pinVisualSnapshot(request, series.head, id);
    const pinned = await request.get(url);
    assert.equal(pinned.status(), 200);
    const result = await pinned.json();
    assert.equal(result.head.snapshotId, id);
    return result;
  });
}

export async function capturePublicCurrent(page: Page, origin: string, reader: Reader, xmlUrl: string) {
  const name = reader === 'public' ? 'Riverbend built-in' : 'Fractal Synapse website';
  const fixture = name + ' reader with one published Bylaws edition';
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(new URL(chooser, origin).href);
  const shelves = page.locator('form[data-xml-shelves]');
  const bylaws = shelves.locator('input[value=bylaws]');
  await expect(bylaws).toBeChecked();
  await expect(page.getByRole('button', { name: 'Preview XML export' })).toBeVisible();
  await page.mouse.move(0, 0);
  await captureXml(page, reader + '-shelves', 'Anonymous visitor', fixture);
  for (const control of await shelves.locator('input[type=checkbox]:not([value=bylaws])').all()) await control.uncheck();
  await expect(bylaws).toBeChecked();
  await page.getByRole('button', { name: 'Preview XML export' }).click();
  await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
  await page.mouse.move(0, 0);
  await captureXml(page, reader + '-preview', 'Anonymous visitor', fixture);
  await page.getByRole('button', { name: 'Copy XML link' }).click();
  await expect(page.getByText('XML link copied.')).toBeVisible();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), xmlUrl);
  await page.getByRole('button', { name: 'Copy XML link' }).blur();
  await page.mouse.move(0, 0);
  await captureXml(page, reader + '-copied', 'Anonymous visitor', fixture);
}

export async function captureWithdrawnPublicCurrent(page: Page, origin: string, reader: Reader) {
  await page.goto(new URL(preview, origin).href);
  await expect(page.getByText('No records in this scope.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
  await page.mouse.move(0, 0);
  await captureXml(page, reader + '-withdrawal', 'Anonymous visitor', 'The only Bylaws edition was withdrawn');
}
