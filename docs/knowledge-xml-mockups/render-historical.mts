import { mkdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { captureCreatingBackup, launchProgressRenderer } from '../../tests/visual/knowledge-xml-gate.mts';

const source = new URL('./', import.meta.url);
const directory = process.argv[2];
if (!directory) throw new Error('Choose an output directory for the Historical knowledge references.');
const target = pathToFileURL(resolve(directory) + '/');
type Shell = 'workspace' | 'setup';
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
};
const styles = (await Promise.all(['mockup.css', 'workspace-reference.css'].map(file => readFile(new URL(file, source), 'utf8')))).join(' ');
const adjustments = '.status-actions { margin-top: 16px; } .setup .access { margin-top: 0; } ' +
  '.setup #main .panel details code { overflow-wrap: anywhere; } .error-text { color: var(--muted); } ' +
  '.workspace .rail a:nth-child(2):not([aria-current]) { background: none; } .workspace .rail a[aria-current] { background: var(--positive); border-radius: 6px; } ' +
  '.workspace progress { display: block; margin: 12px 0; } .last-backup { margin-top: 12px; } ' +
  '.setup button.primary:disabled { opacity: .55; }';
async function font(packageName: string, fileName: string) {
  const bytes = await readFile(new URL('../../node_modules/@fontsource-variable/' + packageName + '/files/' + fileName, source));
  return 'data:font/woff2;base64,' + bytes.toString('base64');
}
const geist = await font('geist', 'geist-latin-wght-normal.woff2');
const space = await font('space-grotesk', 'space-grotesk-latin-wght-normal.woff2');
const help = 'Keep this address in your automation. Each fetch returns the latest available snapshot for this scope.';
const date = 'Dec 13, 2026 at 10:30 a.m. ET';
const actions = (...buttons: Action[]) => '<div class="actions">' + buttons.map(([label, style]) =>
  style === 'muted' ? '<button type="button" disabled>' + label + '</button>' :
    '<button type="button" class="' + (style === 'primary' ? 'primary' : '') + '">' + label + '</button>').join('') + '</div>';
const panel = (title: string, body: string) => '<section class="panel"><h2>' + title + '</h2>' + body + '</section>';
const note = (body: string) => '<p class="muted">' + body + '</p>';
const banner = (title: string, detail: string, tone: 'positive' | 'warning' | 'error' = 'warning') =>
  '<div class="banner ' + tone + '"><strong>' + title + '</strong>' + note(detail) + '</div>';
const facts = (items: string[][]) => '<dl class="facts">' + items.map(([term, value]) => '<div><dt>' + term + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
const choices = (rows: string[][], active = 0) => '<div class="choices">' + rows.map(([title, detail], i) =>
  '<label class="choice"><input type="radio" name="route" ' + (i === active ? 'checked' : '') + '/><span><strong>' + title + '</strong>' + note(detail) + '</span></label>').join('') + '</div>';
const backupStable = 'http://127.0.0.1:14324/api/v1/knowledge-xml/series/xml_series_8b36bb55-9c92-4c05-b683-a5aad133b212/file';
const issued = (url: string, access: string, copied = false) => panel('XML link',
  '<p class="address-label">Stable address</p><code class="address">' + url + '</code>' + note(help) +
  actions(['Copy XML link', 'primary'], ['Download XML']) + (copied ? '<p class="result" role="status">XML link copied.</p>' : '') +
  '<p class="access">' + access + '</p>');
const checksummed = '<details><summary>SHA-256 checksum</summary><code class="digest">7db4c82ffc10711f041454d3cc1ea87a352006d7d1e56fa566c80a9f041762d9</code></details>';
const summary = (counts: string[][]) => '<div class="snapshot-totals"><h3>Export totals</h3>' + facts(counts) + '</div>';
const backupTotals = [['Documents', '4'], ['Editions', '5'], ['Ballots', '0']];
const head = (scope: string, snapshot: string, counts: string[][], cutoff = date, controls = '') => panel('Snapshot', facts([
  ['Scope', scope], ['Snapshot', snapshot], ['As of', cutoff], ['Format', 'XML'],
]) + summary(counts) + checksummed + controls);
const headings = (intro: string, state?: [string, 'positive' | 'warning' | 'error']) =>
  '<p class="title-intro">' + intro + '</p>' + (state ? '<span class="badge ' + state[1] + '">' + state[0] + '</span>' : '');

const backup = (name: string, title: string, summary: string, body: string, side = '', status?: Screen['status']): Screen =>
  ({ name, title, intro: summary, back: 'Administration', body, side, status });
const setup = (name: string, title: string, intro: string, body: string, side = '', status?: Screen['status']): Screen =>
  ({ name, title, intro, shell: 'setup', back: 'Setup', body, side, status });
const files = (placeholder: string) => panel('XML file', '<label class="field">Choose file<input type="file" accept=".xml,application/xml"/></label>' + note(placeholder));
const snapshot = 'xml_snapshot_481c60d2-e347-4341-9b43-cce47bd59403';
const restoreFacts = facts([['Source', 'Riverbend Cooperative'], ['As of', date], ...backupTotals]) + checksummed;
const completed = panel('Last completed backup', facts([['Snapshot', snapshot], ['As of', date]]) +
  '<div class="last-backup"><a href="#latest">Open last completed backup</a></div>');
const screens: Screen[] = [
  backup('backup-empty', 'Historical knowledge', 'Create a complete XML backup for recovery or a test copy.',
    panel('No completed backup', note('A backup includes private records, all editions, and saved artifact history. Only authorized backup readers can open it.') +
      actions(['Create backup', 'primary'])), panel('Restore from a backup', note('Upload the XML from the setup screen of a fresh installation.'))),
  backup('backup-queued', 'Historical knowledge', 'Prepare a point-in-time workspace backup.',
    panel('Backup queued', note('The backup starts when the workspace worker is available.') + actions(['Create backup', 'muted'])),
    '', ['Queued', 'warning']),
  backup('backup-creating', 'Historical knowledge', 'Prepare a point-in-time workspace backup.',
    panel('Creating backup', note('The existing XML link stays on the last completed backup until this one is ready.') + '<progress aria-label="Creating backup"></progress>' +
      actions(['Create backup', 'muted'])), completed, ['Creating', 'warning']),
  backup('backup-ready', 'Historical knowledge', 'Retrieve a complete workspace inventory for recovery or testing.',
    issued(backupStable, 'Workspace-wide backup read authority required.') + actions(['Create new backup'], ['Export history']),
    head('Entire workspace', snapshot, backupTotals),
    ['Ready', 'positive']),
  backup('backup-failed', 'Historical knowledge', 'Review the failed backup and try again.',
    banner('Backup failed', 'The backup could not be saved. The last completed backup is still available.', 'error') +
      panel('Failed backup', facts([['State', 'Failed'], ['Requested', date]]) + actions(['Retry backup', 'primary'])),
    completed, ['Failed', 'error']),
  backup('backup-retry', 'Historical knowledge', 'A retry starts a new backup at a fresh cutoff.',
    banner('Retry queued', 'A fresh backup is queued. The last completed backup remains available.', 'positive') + completed,
    '', ['Queued', 'warning']),
  { ...backup('backup-denied', 'Historical knowledge', 'Complete backups are restricted to authorized backup operators.',
    panel('Backup access required', note('Ask your cooperative’s administrator for backup access. You can still export documents you can read.') +
      actions(['Export current edition', 'primary']))), back: 'Knowledge' },
  setup('setup-upload', 'Choose a knowledge XML file', 'Review a template or Historical knowledge backup before saving anything.',
    files('Choose the XML downloaded from Teamseed.') +
      actions(['Validate file', 'primary'], ['Back']).replace('class="primary"', 'class="primary" disabled')),
  setup('setup-invalid', 'This file cannot be imported', 'Choose a Teamseed template or a Historical knowledge backup.',
    banner('Current edition XML is for reading', 'This file contains current editions only. Choose a complete backup or a cooperative template.', 'error') +
      files('Your saved setup inputs are still available.').replace('type="file"', 'type="file" data-file="workspace.xml"') +
      actions(['Validate file', 'primary'], ['Back'])),
  setup('setup-restore-review', 'Review workspace restore', 'Confirm the exact backup, destination mode, and administrator.',
    panel('Historical backup', restoreFacts) + panel('Destination', choices([['Recovery', 'Restore this cooperative in a fresh installation.'],
      ['Test copy', 'Restore a copy for experimentation with external delivery paused.']], 1) +
      '<label class="field">Administrator to bind<select><option>Taylor Reed · Workspace administrator</option></select></label>' +
      note('Your verified founding account will be bound to the selected administrator.')) + actions(['Restore workspace', 'primary'], ['Cancel']),
    panel('After restore', note('Only the selected administrator can sign in with this verified account. Delivery and integrations stay paused.'))),
  setup('setup-interrupted', 'Resume import review', 'Teamseed found your verified setup session and staged XML.',
    panel('Historical backup', restoreFacts + note('Resume review to see whether the restore completed. A retry uses the same recorded request.') +
      actions(['Resume review', 'primary'], ['Return to setup']))),
  setup('setup-restore-complete', 'Workspace restored', 'Your records are ready in this Teamseed installation.',
    panel('Restore receipt', facts([['Source', 'Riverbend Cooperative'], ['As of', date], ['Mode', 'Test copy'],
      ['Completed', 'Dec 14, 2026 at 8:00 a.m. ET']]) + checksummed +
      actions(['Open workspace', 'primary'], ['Review organization settings'])),
    panel('External connections', note('Outbound delivery and external integrations are paused. Review connections before enabling them.')),
    ['Complete', 'positive']),
];
function chrome(screen: Screen) {
  if (screen.shell === 'setup') return '<header><strong class="brand">Teamseed</strong><span class="setup-label">Setup</span></header>';
  return '<header><strong class="brand">Riverbend Cooperative</strong><div class="top-actions">' +
    '<div class="account-controls"><a class="workspace-search" href="#search"><span class="search-symbol" aria-hidden="true"></span><span class="workspace-search-text">Search</span></a>' +
    '<a href="#notices">Notices</a><a class="account" href="#account"><span class="member-avatar">TR</span><span class="account-name">Taylor Reed</span></a></div>' +
    '<a class="compact-menu" href="#menu">▸ Menu</a><div class="export-anchor"><button class="primary" type="button">Export <span aria-hidden="true">⌄</span></button>' +
    '' + '</div></div></header>';
}
function pageMarkup(screen: Screen) {
  const shell = screen.shell ?? 'workspace';
  const side = screen.side ? '<aside class="columns-side">' + screen.side + '</aside>' : '';
  const nav = shell === 'workspace' ? ('<nav class="rail" aria-label="Workspace"><a>Home</a><a>Knowledge</a>' +
    (screen.name === 'backup-denied' ? '' : '<a>Governance</a><a>Progress</a><a aria-current="page">Administration</a>') + '<a>Public site</a></nav>') : '';
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + screen.title +
    '</title><style>@font-face{font-family:Geist;src:url(' + geist + ')}@font-face{font-family:Space;src:url(' + space + ')}' + '@font-face{font-family:Workspace Geist;src:url(' + geist + ');font-weight:100 900}' + styles + adjustments + '</style>' +
    '<body class="' + shell + '">' + chrome(screen) + '<div class="layout">' + nav + '<main id="main">' +
    (screen.back ? '<a class="back" href="#back">‹ ' + screen.back + '</a>' : '') +
    '<h1>' + screen.title + '</h1>' + headings(screen.intro, screen.status) +
    '<div class="columns' + (side ? ' with-side' : '') + '"><div class="columns-main">' + screen.body + '</div>' + side + '</div></main></div></body></html>';
}

const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
const renderer = await launchProgressRenderer();
try {
  await mkdir(target, { recursive: true });
  for (const size of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
    const options = { viewport: size, deviceScaleFactor: 1, colorScheme: 'light', locale: 'en-US', timezoneId: 'America/New_York' } as const;
    const regular = await browser.newPage(options);
    const progress = await renderer.newPage(options);
    for (const screen of screens) {
      const page = screen.name === 'backup-creating' ? progress : regular;
      await page.setContent(pageMarkup(screen));
      const selected = page.locator('input[data-file]');
      if (await selected.count()) await selected.setInputFiles({
        name: 'workspace.xml', mimeType: 'application/xml', buffer: Buffer.from('<knowledge/>'),
      });
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('h1').count(), 1, screen.name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen.name + ' overflows at ' + size.width);
      const output = new URL(screen.name + '-' + size.name + '.png', target);
      if (screen.name === 'backup-creating') await captureCreatingBackup(page, output.pathname);
      else await page.screenshot({ path: output.pathname, fullPage: true, animations: 'disabled' });
    }
    await progress.close();
    await regular.close();
  }
} finally {
  await renderer.close();
  await browser.close();
}
console.log('Rendered ' + screens.length + ' review states in both widths.');
