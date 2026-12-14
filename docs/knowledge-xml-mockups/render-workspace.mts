import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const source = new URL('./', import.meta.url);
const folder = process.argv[2];
if (!folder) throw new Error('Choose an output directory for the workspace references.');
const target = pathToFileURL(resolve(folder) + '/');
const repository = new URL('../../', import.meta.url);
type Shell = 'workspace' | 'setup' | 'public' | 'website';
type Action = [label: string, style?: 'primary' | 'muted'];
type Screen = {
  name: string;
  title: string;
  intro: string;
  shell?: Shell;
  back?: string;
  status?: [string, 'positive' | 'warning' | 'error'];
  body: string;
  side?: string;
  headerMenu?: boolean;
};
const styles = (await Promise.all(['mockup.css', 'workspace-reference.css'].map(file => readFile(new URL(file, source), 'utf8')))).join(' ');
async function font(packageName: string, fileName: string) {
  const bytes = await readFile(new URL('node_modules/@fontsource-variable/' + packageName + '/files/' + fileName, repository));
  return 'data:font/woff2;base64,' + bytes.toString('base64');
}
const geist = await font('geist', 'geist-latin-wght-normal.woff2');
const space = await font('space-grotesk', 'space-grotesk-latin-wght-normal.woff2');
const help = 'Keep this address in your automation. Each fetch returns the latest available snapshot for this scope.';
const date = 'Dec 13, 2026 at 10:30 a.m. ET';
const docs = [['Accessible AI', 'Objective · Edition 1'], ['Individual ownership', 'Objective · Edition 1'],
  ['Riverbend bylaws', 'Bylaws · Edition 3'], ['Reliable local service', 'Strategy · Edition 1'], ['Voting policy', 'Policy · Edition 2']];
const shelves = ['Bylaws', 'Purpose and objectives', 'Goals', 'Strategies', 'Other published documents'];
const actions = (...buttons: Action[]) => '<div class="actions">' + buttons.map(([label, style]) =>
  style === 'muted' ? '<button type="button" disabled>' + label + '</button>' :
    '<button type="button" class="' + (style === 'primary' ? 'primary' : '') + '">' + label + '</button>').join('') + '</div>';
const panel = (title: string, body: string) => '<section class="panel"><h2>' + title + '</h2>' + body + '</section>';
const note = (body: string) => '<p class="muted">' + body + '</p>';
const banner = (title: string, detail: string, tone: 'positive' | 'warning' | 'error' = 'warning') =>
  '<div class="banner ' + tone + '"><strong>' + title + '</strong>' + note(detail) + '</div>';
const list = (items: string[][]) => '<ul class="records">' + items.map(([label, detail]) =>
  '<li><strong>' + label + '</strong>' + (detail ? '<span>' + detail + '</span>' : '') + '</li>').join('') + '</ul>';
const facts = (items: string[][]) => '<dl class="facts">' + items.map(([term, value]) => '<div><dt>' + term + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
const field = (name: string, value: string) => '<label class="field">' + name + '<input value="' + value + '" /></label>';
const checks = (labels: string[], selected = labels) => '<div class="checks">' + labels.map(label =>
  '<label><input type="checkbox" ' + (selected.includes(label) ? 'checked' : '') + '/><span>' + label + '</span></label>').join('') + '</div>';
const choices = (rows: string[][], active = 0) => '<div class="choices">' + rows.map(([title, detail], i) =>
  '<label class="choice"><input type="radio" name="route" ' + (i === active ? 'checked' : '') + '/><span><strong>' + title + '</strong>' + note(detail) + '</span></label>').join('') + '</div>';
const profiles = [['Current edition', 'Approved documents in force for analysis and automation.'],
  ['Historical knowledge', 'Complete workspace backups for recovery and test copies.'],
  ['Template', 'Reusable bylaws, chambers, and voting rules for a new cooperative.']];
const api = 'http://127.0.0.1:14324/api/v1/knowledge-xml/series/';
const stable = api + 'xml_series_1277e400-11e3-4acd-8fc0-b00aef7862bb/file';
const selectedStable = api + 'xml_series_36cb7db6-f1f2-4bed-8e7e-33dd88ecdd91/file';
const earlierId = 'xml_snapshot_8906d952-b8dd-483d-9de2-ea4b3c957efa';
const newerId = 'xml_snapshot_3cec2990-00ea-4c4b-808e-2cf351e00cf0';
const selectedId = 'xml_snapshot_fb609eaa-9e9b-4b37-b118-2171b3cc38a8';
const issued = (url: string, access: string, copied = false) => panel('XML link',
  '<p class="address-label">Stable address</p><code class="address">' + url + '</code>' + note(help) +
  actions(['Copy XML link', 'primary'], ['Download XML']) + (copied ? '<p class="result" role="status">XML link copied.</p>' : '') +
  '<p class="access">' + access + '</p>');
const checksummed = '<details><summary>SHA-256 checksum</summary><code class="digest">7db4c82ffc10711f041454d3cc1ea87a352006d7d1e56fa566c80a9f041762d9</code></details>';
const summary = (counts: string[][]) => '<div class="snapshot-totals"><h3>Export totals</h3>' + facts(counts) + '</div>';
const currentTotals = (count: number) => [['Documents', String(count)], ['Relationships', count === 2 ? '1' : '6']];
const head = (scope: string, snapshot: string, counts: string[][], cutoff = date, controls = '') => panel('Snapshot', facts([
  ['Scope', scope], ['Snapshot', snapshot], ['As of', cutoff], ['Format', 'XML'],
]) + summary(counts) + checksummed + controls);
const exportLinks = '<div class="related"><a href="#scope">Change scope</a><a href="#history">Export history</a></div>';
const headings = (intro: string, state?: [string, 'positive' | 'warning' | 'error']) =>
  '<p class="title-intro">' + intro + '</p>' + (state ? '<span class="badge ' + state[1] + '">' + state[0] + '</span>' : '');

const current = (name: string, extras = '', scope = 'All exportable documents', count = 5, copied = false, newer = false): Screen => ({
  name, title: 'Current edition', intro: 'Share approved editions in force with people and automation.', back: 'Knowledge',
  body: extras + issued(count === 2 ? selectedStable : stable, 'Sign-in and export access required.', copied),
  side: head(scope, count === 2 ? selectedId : newer ? newerId : earlierId, currentTotals(count),
    newer ? 'Dec 14, 2026 at 8:00 a.m. ET' : date, exportLinks),
});
const fieldGroup = (title: string, option: string) =>
  '<label>' + title + '<select><option>' + option + '</option></select></label>';
const shelfCard = (kind: string, title: string, edition: number) =>
  '<article class="book"><small>' + kind + '</small><a href="#book">' + title + '</a><small>v' + edition + ' in force</small></article>';
const shelvesLibrary = ([
  ['Bylaws', shelfCard('Bylaws', 'Riverbend bylaws', 3)],
  ['Purpose and objectives', shelfCard('Objective', 'Accessible AI', 1) + shelfCard('Objective', 'Individual ownership', 1)],
  ['Strategies', shelfCard('Strategy', 'Reliable local service', 1)],
  ['Policies and guides', shelfCard('Policy', 'Voting policy', 2)],
] as const).map(([heading, items]) =>
  '<section><h2>' + heading + '</h2><div class="book-grid">' + items + '</div></section>').join('');
const library = '<form class="filters"><label for="library-search"><strong>Find a document</strong></label>' +
  '<div class="filter-query"><input id="library-search" type="search" placeholder="Search documents"><button class="primary">Find documents</button></div>' +
  '<div class="filter-fields">' + fieldGroup('Scope', 'All visible scopes') + fieldGroup('Document type', 'All document types') +
  fieldGroup('Document editions', 'In force') + '</div></form><div class="shelves">' + shelvesLibrary + '</div>';
const rows = ([
  ['Dec 14, 2026', '8:00 a.m. ET · 5 editions · Current'],
  ['Dec 13, 2026', '10:30 a.m. ET · 5 editions'],
  ['Dec 9, 2026', '10:30 a.m. ET · 4 editions'],
] as const).map(([when, details], index) => '<label><input type="radio" name="snapshot" ' + (index === 1 ? 'checked' : '') +
  '><span><strong>' + when + '</strong><span class="muted">' + details + '</span></span></label>').join('');
const screens: Screen[] = [
  { name: 'selector', title: 'Knowledge', intro: 'Find the official documents and working guides you can access.', headerMenu: true, body: library },
  current('current-all'),
  { ...current('current-scope'), title: 'Choose documents', intro: 'Save a new XML link for the documents selected here.',
    body: panel('Select documents', '<label for="scope-query"><strong>Find a document</strong></label>' +
      '<div class="scope-query"><input id="scope-query" type="search" value="Riverbend"><button type="button">Search</button></div>' +
      checks(docs.map(([name]) => name).sort(), ['Riverbend bylaws', 'Reliable local service']) +
      '<p class="access">2 documents selected</p>' + actions(['Create XML link', 'primary'], ['Cancel'])), side: '' },
  current('current-selected', '', 'Selected documents', 2),
  current('current-copied', '', 'All exportable documents', 5, true),
  current('current-newer', banner('Snapshot updated', 'A newer snapshot is available. The XML link stayed the same.', 'positive'), 'All exportable documents', 5, false, true),
  { ...current('current-history'), title: 'Export history', intro: 'Open an exact snapshot or return to the latest XML.',
    body: panel('Current edition snapshots', '<fieldset class="workspace-history" aria-label="Select a saved snapshot">' +
      rows + '</fieldset>' + actions(['Open snapshot', 'primary'], ['Return to latest'])), side: '' },
  { ...current('current-exact'), title: 'Exact snapshot', intro: 'Read the exact export saved on December 13.',
    body: banner('Earlier snapshot', 'The stable XML link now serves a newer snapshot.') +
      '<div class="actions exact-actions">' + actions(['Download this snapshot', 'primary'], ['Return to latest']).replace(/^<div class="actions">|<\/div>$/g, '') +
      '</div>' + note('Sign-in and export access required.'), side: head('All exportable documents', earlierId, currentTotals(5)) },
  current('current-interrupted', banner('Download interrupted', 'Retry to download these same saved bytes.', 'error') + actions(['Retry download'])),
  { ...current('current-denied'), title: 'Snapshot unavailable', intro: 'The saved snapshot is unavailable with your current access.',
    body: panel('Create a new export', note('Use the documents you can export now to create a new XML link.') + actions(['Export current edition', 'primary'])), side: '' },
];
const selects = '<div class="export-menu" aria-label="Export choices">' +
  profiles.map(([label, detail]) => '<button type="button"><strong>' + label + '</strong><span>' + detail + '</span></button>').join('') + '</div>';
function chrome(screen: Screen) {
  return '<header><strong class="brand">Riverbend Cooperative</strong><div class="top-actions">' +
    '<div class="account-controls"><a class="workspace-search" href="#search"><span class="search-symbol" aria-hidden="true"></span><span class="workspace-search-text">Search</span></a>' +
    '<a href="#notices">Notices</a><a class="account" href="#account"><span class="member-avatar">TR</span><span class="account-name">Taylor Reed</span></a></div>' +
    '<a class="compact-menu" href="#menu">▸ Menu</a><div class="export-anchor"><button class="primary" type="button">Export <span aria-hidden="true">⌄</span></button>' +
    (screen.headerMenu ? selects : '') + '</div></div></header>';
}
function pageMarkup(screen: Screen) {
  const shell = screen.shell ?? 'workspace';
  const side = screen.side ? '<aside class="columns-side">' + screen.side + '</aside>' : '';
  const nav = shell === 'workspace' ? '<nav class="rail" aria-label="Workspace"><a>Home</a><a aria-current="page">Knowledge</a><a>Public site</a></nav>' : '';
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + screen.title +
    '</title><style>@font-face{font-family:Geist;src:url(' + geist + ')}@font-face{font-family:Space;src:url(' + space + ')}' + '@font-face{font-family:Workspace Geist;src:url(' + geist + ');font-weight:100 900}' + styles + '</style>' +
    '<body class="' + shell + '">' + chrome(screen) + '<div class="layout' + (screen.headerMenu ? ' workspace-library' : '') + '">' + nav + '<main>' +
    (screen.back ? '<a class="back" href="#back">‹ ' + screen.back + '</a>' : '') +
    '<h1>' + screen.title + '</h1>' + headings(screen.intro, screen.status) +
    '<div class="columns' + (side ? ' with-side' : '') + '"><div class="columns-main">' + screen.body + '</div>' + side + '</div></main></div></body></html>';
}

const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  await mkdir(target, { recursive: true });
  for (const size of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1, colorScheme: 'light', locale: 'en-US', timezoneId: 'America/New_York' });
    for (const screen of screens) {
      await page.setContent(pageMarkup(screen));
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('h1').count(), 1, screen.name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen.name + ' overflows at ' + size.width);
      const output = new URL(screen.name + '-' + size.name + '.png', target);
      await page.screenshot({ path: output.pathname, fullPage: true, animations: 'disabled' });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log('Rendered ' + screens.length + ' review states in both widths.');
