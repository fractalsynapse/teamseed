import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { compareImages } from './images.mts';
import { readCatalog } from './catalog.mts';
import { visualEnvironment } from './session.mts';

const website = resolve(process.env.TEAMSEED_WEBSITE_CHECKOUT ?? '../fractalsynapse-website');
const output = process.env.TEAMSEED_XML_VISUAL_OUT;
const digest = (buffer: Buffer) => createHash('sha256').update(buffer).digest('hex');
const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
type Evidence = { file: string; role: string; fixture: string; route: string; width: number; height: number;
  referenceDigest: string; path: string; diff: string; changed: number; matches: boolean };

export function launchProgressRenderer() {
  return chromium.launch({ args: ['--disable-partial-raster', '--enable-begin-frame-control', '--run-all-compositor-stages-before-draw'] });
}

export async function captureCreatingBackup(page: Page, path: string) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    document.documentElement.scrollHeight <= innerHeight);
  if (!fits) throw new Error('The creating state must fit the full reference viewport.');
  const renderer = await page.context().newCDPSession(page);
  try {
    // Give a newly navigated or resized page a compositor surface before pausing time.
    await renderer.send('HeadlessExperimental.beginFrame');
    await renderer.send('HeadlessExperimental.beginFrame');
    // Hold Chromium's clock at the start of the native progress animation.
    await renderer.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
    await page.getByRole('progressbar', { name: 'Creating backup' }).evaluate(element => {
      const display = element.style.display;
      element.style.display = 'none';
      element.getBoundingClientRect();
      element.style.display = display;
      element.getBoundingClientRect();
    });
    for (let attempt = 0; attempt < 3; attempt++) {
      const frame = await renderer.send('HeadlessExperimental.beginFrame', { screenshot: { format: 'png' } });
      if (frame.screenshotData) {
        await writeFile(path, Buffer.from(frame.screenshotData, 'base64'));
        return;
      }
    }
    throw new Error('Chromium did not return the full creating-state frame.');
  } finally {
    await renderer.send('Emulation.setVirtualTimePolicy', { policy: 'advance' });
    await renderer.detach();
  }
}

export async function captureXml(page: Page, state: string, role: string, fixture: string) {
  if (!output) return;
  visualEnvironment();
  if (!/^[a-z][a-z0-9-]+$/.test(state)) throw new Error('Invalid XML capture state.');
  const repository = state.startsWith('website-') ? website : process.cwd();
  const previous = page.viewportSize();
  await mkdir(output, { recursive: true });
  const renderer = state === 'backup-creating' ? await launchProgressRenderer() : undefined;
  try {
    const context = await renderer?.newContext({ storageState: await page.context().storageState(),
      colorScheme: 'light', deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York' });
    for (const [label, viewport] of Object.entries(viewports)) {
      const capture = context ? await context.newPage() : page;
      await capture.setViewportSize(viewport);
      if (context) {
        const response = await capture.goto(page.url(), { waitUntil: 'domcontentloaded' });
        if (!response?.ok()) throw new Error('Could not reopen the authorized creating state.');
      }
      await capture.evaluate(() => {
        document.documentElement.getBoundingClientRect();
        return document.fonts.ready;
      });
      const file = state + '-' + label + '.png';
      const path = join(output, file);
      const diff = join(output, state + '-' + label + '.diff.png');
      const reference = join(repository, 'docs/knowledge-xml-mockups', file);
      const referenceDigest = digest(await readFile(reference));
      if (context) {
        await captureCreatingBackup(capture, path);
        await capture.close();
      } else await capture.screenshot({ path, fullPage: true, animations: 'disabled', caret: 'hide' });
      const comparison = await compareImages(reference, path, diff);
      const evidence: Evidence = { file, role, fixture, route: new URL(page.url()).pathname, ...viewport,
        referenceDigest, path, diff, ...comparison };
      await writeFile(join(output, file + '.json'), JSON.stringify(evidence));
    }
  } finally {
    if (renderer) await renderer.close();
    else if (previous) await page.setViewportSize(previous);
  }
}

const restoreScreens = new Set(['setup-start', 'setup-restore', 'setup-upload', 'setup-invalid', 'setup-stale',
  'setup-restore-review', 'setup-interrupted', 'setup-restore-complete']);
function historicalScreen(file: string) {
  const state = basename(file).replace(/-(desktop|mobile)\.png$/, '');
  return state.startsWith('backup-') || restoreScreens.has(state);
}

const templateSetupScreens = new Set(['setup-start', 'setup-upload', 'setup-invalid', 'setup-template',
  'setup-template-review', 'setup-template-complete']);

function templateScreen(file: string) {
  const state = basename(file).replace(/-(desktop|mobile)\.png$/, '');
  return state.startsWith('template-') || /^public-templates?(?:-withdrawn)?$/.test(state) || templateSetupScreens.has(state);
}

function templateExpectedRoute(file: string) {
  if (file.startsWith('setup-')) return '/setup';
  if (file.startsWith('public-') || file.startsWith('website-')) return '/record';
  return '/work/admin/knowledge-exports';
}


async function strictReport(scope: 'workspace' | 'historical' | 'templates' | 'public' | 'all') {
  if (!output) throw new Error('Select the evidence directory for the XML visual gate.');
  const teamseed = (await readCatalog()).filter(page => (scope !== 'workspace' || page.id === 'knowledge-xml')
    && (scope !== 'public' || page.id === 'public-record')).flatMap(page => page.screens
    .filter(screen => screen.file.startsWith('docs/knowledge-xml-mockups/') && (scope !== 'historical' || historicalScreen(screen.file))
      && (scope !== 'templates' || templateScreen(screen.file))).map(screen => ({ page: page.id, file: screen.file, repository: process.cwd() })));
  const site = scope !== 'all' && scope !== 'templates' && scope !== 'public' ? [] : (await readdir(join(website, 'docs/knowledge-xml-mockups')))
    .filter(file => (scope === 'templates' ? /^website-templates?(?:-withdrawn)?-(?:desktop|mobile)\.png$/ : /^website-.*\.png$/).test(file))
    .map(file => ({ page: 'website/public-record', file: 'docs/knowledge-xml-mockups/' + file, repository: website }));
  const lines = ['# Strict knowledge XML visual gate', '',
    '| Page | Approved reference | Result | Fixture | Capture |', '| --- | --- | --- | --- | --- |'];
  let closed = 0;
  let captured = 0;
  for (const row of [...teamseed, ...site]) {
    const filename = basename(row.file);
    const reference = join(row.repository, row.file);
    const value: Evidence | null = await readFile(join(output, filename + '.json'), 'utf8').then(JSON.parse).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    const dimensions = filename.endsWith('-desktop.png') ? viewports.desktop : viewports.mobile;
    const observed = value && value.referenceDigest === digest(await readFile(reference)) && value.file === filename
      && value.role && value.fixture && value.width === dimensions.width && value.height === dimensions.height
      && (scope !== 'templates' || value.route === templateExpectedRoute(filename))
      && (scope !== 'public' || value.route === '/record');
    const comparison = observed && (scope === 'templates' || scope === 'public') ? await compareImages(reference, value.path, value.diff) : value;
    if (observed) captured++;
    if (observed && comparison?.matches && comparison.changed === 0) closed++;
    const result = observed && comparison ? comparison.matches ? 'Exact match' : `${comparison.changed} differing pixels` : 'Fixture or capture pending';
    lines.push(`| ${row.page} | [${filename}](${reference}) | ${result} | ${observed ? value.fixture + ' · ' + value.role : '—'} | ${observed ?
      `[Rendered](${value.path})` + (comparison?.matches ? '' : ` · [Difference](${value.diff})`) : '—'} |`);
  }
  const total = teamseed.length + site.length;
  lines.splice(2, 0, `${closed} exact, ${captured - closed} different, ${total - captured} pending across ${total} references.`, '');
  await mkdir(output, { recursive: true });
  const report = join(output, scope === 'all' ? 'report.md' : scope + '-report.md');
  await writeFile(report, lines.join('\n') + '\n');
  console.log(`Strict knowledge XML visual gate: ${closed}/${total} exact, ${captured} captured. Report: ${report}`);
  if (closed !== total) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await strictReport(
  process.argv.includes('--workspace') ? 'workspace' : process.argv.includes('--historical') ? 'historical' :
    process.argv.includes('--templates') ? 'templates' : process.argv.includes('--public') ? 'public' : 'all',
);
