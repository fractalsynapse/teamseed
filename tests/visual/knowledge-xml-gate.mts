import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { compareImages } from './images.mts';
import { readCatalog } from './catalog.mts';
import { visualEnvironment } from './session.mts';

const website = resolve(process.env.TEAMSEED_WEBSITE_CHECKOUT ?? '../fractalsynapse-website');
const output = process.env.TEAMSEED_XML_VISUAL_OUT;
const digest = (buffer: Buffer) => createHash('sha256').update(buffer).digest('hex');
const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
type Evidence = { file: string; role: string; fixture: string; route: string; width: number; height: number;
  referenceDigest: string; path: string; diff: string; changed: number; matches: boolean };

export async function captureXml(page: Page, state: string, role: string, fixture: string) {
  if (!output) return;
  visualEnvironment();
  if (!/^[a-z][a-z0-9-]+$/.test(state)) throw new Error('Invalid XML capture state.');
  const repository = state.startsWith('website-') ? website : process.cwd();
  const previous = page.viewportSize();
  await mkdir(output, { recursive: true });
  try {
    for (const [label, viewport] of Object.entries(viewports)) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      const file = state + '-' + label + '.png';
      const path = join(output, file);
      const diff = join(output, state + '-' + label + '.diff.png');
      const reference = join(repository, 'docs/knowledge-xml-mockups', file);
      const referenceDigest = digest(await readFile(reference));
      await page.screenshot({ path, fullPage: true, animations: 'disabled', caret: 'hide' });
      const comparison = await compareImages(reference, path, diff);
      const evidence: Evidence = { file, role, fixture, route: new URL(page.url()).pathname, ...viewport,
        referenceDigest, path, diff, ...comparison };
      await writeFile(join(output, file + '.json'), JSON.stringify(evidence));
    }
  } finally {
    if (previous) await page.setViewportSize(previous);
  }
}

async function strictReport() {
  if (!output) throw new Error('Select the evidence directory for the XML visual gate.');
  const teamseed = (await readCatalog()).flatMap(page => page.screens
    .filter(screen => screen.file.startsWith('docs/knowledge-xml-mockups/')).map(screen => ({ page: page.id, file: screen.file, repository: process.cwd() })));
  const site = (await readdir(join(website, 'docs/knowledge-xml-mockups'))).filter(file => /^website-.*\.png$/.test(file))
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
      && value.role && value.fixture && value.width === dimensions.width && value.height === dimensions.height;
    if (observed) captured++;
    if (observed && value.matches && value.changed === 0) closed++;
    const result = observed ? value.matches ? 'Exact match' : `${value.changed} differing pixels` : 'Fixture or capture pending';
    lines.push(`| ${row.page} | [${filename}](${reference}) | ${result} | ${observed ? value.fixture + ' · ' + value.role : '—'} | ${observed ?
      `[Rendered](${value.path})` + (value.matches ? '' : ` · [Difference](${value.diff})`) : '—'} |`);
  }
  const total = teamseed.length + site.length;
  lines.splice(2, 0, `${closed} exact, ${captured - closed} different, ${total - captured} pending across ${total} references.`, '');
  await mkdir(output, { recursive: true });
  const report = join(output, 'report.md');
  await writeFile(report, lines.join('\n') + '\n');
  console.log(`Strict knowledge XML visual gate: ${closed}/${total} exact, ${captured} captured. Report: ${report}`);
  if (closed !== total) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await strictReport();
