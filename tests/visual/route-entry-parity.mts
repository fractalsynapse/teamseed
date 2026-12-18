import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { loadContracts } from '../../packages/runtime/src/product-catalog.ts';
import { signIn } from '../acceptance/browser/sign-in.ts';

import { compareImages } from './images.mts';

const [mode, folder, other] = process.argv.slice(2);
assert.ok(folder, 'Select a directory for captures.');
if (mode === 'compare') {
  assert.ok(other, 'Select a candidate directory.');
  const expected = JSON.parse(await readFile(resolve(folder, 'routes.json'), 'utf8'));
  const actual = JSON.parse(await readFile(resolve(other, 'routes.json'), 'utf8'));
  assert.deepEqual(actual, expected, 'The route entry outcomes differ.');
  let matches = 0;
  const changed: string[] = [];
  for (const { capture } of actual) {
    if (!capture) continue;
    const result = await compareImages(resolve(folder, capture), resolve(other, capture), resolve(other, 'diff-' + capture));
    if (result.matches) matches++;
    else changed.push(capture);
  }
  console.log(`${actual.length} route entries match, ${matches} captures match exactly.`);
  console.log('Unavailable record fixtures:', actual.filter(row => row.width === 1440 && row.missingFixture).map(row => row.id).join(', '));
  assert.deepEqual(changed, []);
  process.exit(0);
}
assert.equal(mode, 'capture');
const focus = other;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
assert.ok(folder && origin);
assert.match(process.env.TEAMSEED_AUDIT_PROJECT ?? '', /^teamseed-audit-\d+$/);
const paths = Object.entries(loadContracts().routes);
assert.equal(paths.length, 56);
await mkdir(folder, { recursive: true });
const renderers = [{ width: 1440, height: 868 }, { width: 390, height: 844 }];
const entries = [];
const pins: Record<string, string> = {
  'public-edition': '/record/individual-ownership',
  'public-version': '/record/individual-ownership/versions/ver_individual_ownership_1',
  team: '/work/teams/team_operations',
  document: '/work/knowledge/doc_supplier_onboarding',
  'document-version': '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3',
  'document-revision': '/work/knowledge/doc_supplier_onboarding/revise',
  'strategy-progress': '/work/knowledge/doc_supplier_onboarding/progress',
  measure: '/work/progress/measures/measure_supplier_review_duration',
  chamber: '/work/governance/chambers/chamber_investor',
  'admin-chamber': '/work/admin/chambers/chamber_investor',
};
const browser = await chromium.launch({ channel: 'chromium', args: ['--disable-partial-raster'] });
try {
  for (const viewport of renderers) {
    const guest = await browser.newContext({ baseURL: origin, viewport, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York' });
    const operator = await browser.newContext({ baseURL: origin, viewport, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York' });
    await signIn(await operator.newPage(), origin + '/work', 'operator');
    const pages = { guest: await guest.newPage(), operator: await operator.newPage() };
    const discovered = { guest: new Set<string>(), operator: new Set<string>() };
    for (const [id, pattern] of [...paths.map(([id, route]) => [id, route.path] as const), ['not-found', '/404'] as const]) {
      if (focus && id !== focus) continue;
      const audience = ['home', 'public-record', 'public-edition', 'public-version', 'sign-in', 'identity-return',
        'founding-setup', 'account-recovery', 'not-found'].includes(id) ? 'guest' : 'operator';
      const match = new RegExp('^' + pattern.replace(/\{[^}]+\}/g, '[^/]+') + '$');
      const discoveredPath = pattern.includes('{') ? [...discovered[audience]].sort().find(path => match.test(path)) : undefined;
      const path = pins[id] ?? discoveredPath ?? pattern.replace(/\{[^}]+\}/g, 'unavailable-route-fixture');
      const missingFixture = path.includes('unavailable-route-fixture');
      const page = pages[audience];
      const response = await page.request.get(path, { maxRedirects: 0 });
      const location = response.headers().location ?? null;
      const row = { id, width: viewport.width, path, audience, missingFixture, status: response.status(), location,
        heading: null as string | null, capture: null as string | null };
      if (!location && id !== 'identity-return') {
        await page.goto(path);
        if (id === 'project-new' && response.ok()) {
          await page.getByRole('button', { name: 'Create project', exact: true }).waitFor();
        }
        await page.evaluate(() => document.fonts.ready);
        const heading = page.locator('h1').first();
        row.heading = await heading.count() ? await heading.textContent() : null;
        for (const link of await page.locator('a[href]').evaluateAll(nodes => nodes.map(node => (node as HTMLAnchorElement).href))) {
          const target = new URL(link);
          if (target.origin === origin) discovered[audience].add(target.pathname);
        }
        row.capture = id + '-' + viewport.width + '.png';
        await page.screenshot({ path: resolve(folder, row.capture), fullPage: true, animations: 'disabled' });
      }
      entries.push(row);
      await writeFile(resolve(folder, 'routes.json'), JSON.stringify(entries, null, 2));
    }
    await operator.close();
    await guest.close();
  }
} finally { await browser.close(); }
assert.equal(entries.length, focus ? 2 : 114);
console.log(`Captured ${entries.length / 2} route entry outcomes at two viewport widths.`);
