import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const target = new URL('./', import.meta.url);
const websiteTarget = new URL('../../../fractalsynapse-website/docs/knowledge-xml-mockups/', import.meta.url);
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
const styles = await readFile(new URL('./mockup.css', import.meta.url), 'utf8');
async function font(packageName: string, fileName: string) {
  const bytes = await readFile(new URL('../../node_modules/@fontsource-variable/' + packageName + '/files/' + fileName, import.meta.url));
  return 'data:font/woff2;base64,' + bytes.toString('base64');
}
const geist = await font('geist', 'geist-latin-wght-normal.woff2');
const space = await font('space-grotesk', 'space-grotesk-latin-wght-normal.woff2');
async function png(path: string) {
  return 'data:image/png;base64,' + (await readFile(new URL(path, import.meta.url))).toString('base64');
}
const riverbendMark = await png('../../tests/fixtures/branding/riverbend-wordmark.png');
const fractalMark = await png('../../../fractalsynapse-website/docs/mockups/assets/fractalsynapse-wordmark.png');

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
const stable = 'https://teamseed.riverbend.example/api/v1/knowledge-xml/series/current-riverbend/file';
const backupStable = 'https://teamseed.riverbend.example/api/v1/knowledge-xml/series/workspace-backup/file';
const privateTemplate = 'https://teamseed.riverbend.example/api/v1/knowledge-xml/series/riverbend-template/file';
const publicTemplate = 'https://teamseed.riverbend.example/api/v1/public/knowledge-xml/templates/riverbend/file';
const issued = (url: string, access: string, copied = false) => panel('XML link',
  '<p class="address-label">Stable address</p><code class="address">' + url + '</code>' + note(help) +
  actions(['Copy XML link', 'primary'], ['Download XML']) + (copied ? '<p class="result" role="status">XML link copied.</p>' : '') +
  '<p class="access">' + access + '</p>');
const checksummed = '<details><summary>SHA-256 checksum</summary><code class="digest">7db4c82ffc10711f041454d3cc1ea87a352006d7d1e56fa566c80a9f041762d9</code></details>';
const summary = (counts: string[][]) => '<div class="snapshot-totals"><h3>Export totals</h3>' + facts(counts) + '</div>';
const templateTotals = [['Bylaw books', '1'], ['Chambers', '3'], ['Voting rule sets', '2']];
const backupTotals = [['Documents', '18'], ['Editions', '42'], ['Ballots', '4']];
const currentTotals = (count: number) => [['Documents', String(count)], ['Relationships', count === 2 ? '1' : '6']];
const head = (scope: string, snapshot: string, counts: string[][], cutoff = date, controls = '') => panel('Snapshot', facts([
  ['Scope', scope], ['Snapshot', snapshot], ['As of', cutoff], ['Format', 'XML'],
]) + summary(counts) + checksummed + controls);
const exportLinks = '<div class="related"><a href="#scope">Change scope</a><a href="#history">Export history</a></div>';
const headings = (intro: string, state?: [string, 'positive' | 'warning' | 'error']) =>
  '<p class="title-intro">' + intro + '</p>' + (state ? '<span class="badge ' + state[1] + '">' + state[0] + '</span>' : '');

const current = (name: string, extras = '', scope = 'All exportable documents', count = 5, copied = false, newer = false): Screen => ({
  name, title: 'Current edition', intro: 'Share approved editions in force with people and automation.', back: 'Knowledge',
  body: extras + issued(stable, 'Sign-in and export access required.', copied),
  side: head(scope, newer ? 'Snapshot 6' : 'Snapshot 5', currentTotals(count),
    newer ? 'Dec 14, 2026 at 8:00 a.m. ET' : date, exportLinks),
});
const backup = (name: string, title: string, summary: string, body: string, side = '', status?: Screen['status']): Screen =>
  ({ name, title, intro: summary, back: 'Administration', body, side, status });
const template = (name: string, intro: string, body: string, side = '', status?: Screen['status']): Screen =>
  ({ name, title: 'Riverbend cooperative template', intro, back: 'Templates', body, side, status });
const setup = (name: string, title: string, intro: string, body: string, side = '', status?: Screen['status']): Screen =>
  ({ name, title, intro, shell: 'setup', back: 'Setup', body, side, status });
const templateContent = panel('Founding inputs', list([
  ['Riverbend bylaws', 'Edition 3 · 12 articles'], ['Voting rules', 'Ordinary decisions and bylaw amendments'], ['Chambers', 'Members, Local shops, Delivery partners'],
]) + '<details><summary>Linked admission clauses</summary>' + list([['§ 2.1 · Members', 'Individual admission'], ['§ 2.2 · Local shops', 'Organization admission'], ['§ 2.3 · Delivery partners', 'Organization representation']]) + '</details>');
const setupOptions = [['Start from scratch', 'Define your own purpose, bylaws, chambers, and voting rules.'],
  ['Start from template', 'Use editable founding inputs from a cooperative template.'],
  ['Restore Historical knowledge', 'Recover a Teamseed workspace or create an isolated test copy.']];
const files = (placeholder: string) => panel('XML file', '<label class="field">Choose file<input type="file" accept=".xml,application/xml"/></label>' + note(placeholder));
const restoreFacts = facts([['Source', 'Riverbend Cooperative'], ['Snapshot', 'Backup 12'], ['As of', date], ['Records', '18 documents · 42 editions · 4 ballots']]);
const screens: Screen[] = [
  { name: 'selector', title: 'Knowledge', intro: 'Read the approved direction and find its earlier editions.', back: 'Work Home', headerMenu: true,
    body: panel('Documents', list(docs)), side: panel('Search knowledge', field('Title or subject', '')) },
  current('current-all'),
  current('current-selected', '', 'Selected documents', 2),
  { ...current('current-scope'), title: 'Choose documents', intro: 'Save a new XML link for the documents selected here.',
    body: panel('Select documents', field('Find a document', 'Riverbend') + checks(docs.map(([name]) => name), docs.slice(2, 4).map(([name]) => name)) +
      '<p class="access">2 documents selected</p>' + actions(['Create XML link', 'primary'], ['Cancel'])), side: '' },
  current('current-copied', '', 'All exportable documents', 5, true),
  current('current-newer', banner('Snapshot updated', 'A newer edition is now in force. The XML link stayed the same.', 'positive'), 'All exportable documents', 5, false, true),
  { ...current('current-history'), title: 'Export history', intro: 'Open an exact snapshot or return to the latest XML.',
    body: panel('Current edition snapshots', list([['Snapshot 6', 'Dec 14, 2026 · 5 editions · Current'], ['Snapshot 5', 'Dec 13, 2026 · 5 editions'],
      ['Snapshot 4', 'Dec 9, 2026 · 4 editions']]) + actions(['Open Snapshot 5', 'primary'], ['Return to latest'])), side: '' },
  { ...current('current-exact'), title: 'Snapshot 5', intro: 'Read the exact export saved on December 13.',
    body: banner('Earlier snapshot', 'The stable XML link now serves Snapshot 6.') +
      actions(['Download this snapshot', 'primary'], ['Return to latest']), side: head('All exportable documents', 'Snapshot 5', currentTotals(5)) },
  current('current-interrupted', banner('Download interrupted', 'Retry to download these same saved bytes.', 'error') + actions(['Retry download'])),
  { ...current('current-denied'), title: 'Snapshot unavailable', intro: 'The saved snapshot is unavailable with your current access.',
    body: panel('Create a new export', note('Use the documents you can export now to create a new XML link.') + actions(['Export current edition', 'primary'])), side: '' },
  backup('backup-empty', 'Historical knowledge', 'Create a complete XML backup for recovery or a test copy.',
    panel('No completed backup', note('A backup includes private records, all editions, and saved artifact history. Only authorized backup readers can open it.') +
      actions(['Create backup', 'primary'])), panel('Restore from a backup', note('Upload the XML from the setup screen of a fresh installation.'))),
  backup('backup-queued', 'Historical knowledge', 'Prepare a point-in-time workspace backup.',
    panel('Backup queued', note('The backup starts when the workspace worker is available.') + actions(['Create backup', 'muted'])),
    '', ['Queued', 'warning']),
  backup('backup-creating', 'Historical knowledge', 'Prepare a point-in-time workspace backup.',
    panel('Creating backup', note('The existing XML link stays on the last completed backup until this one is ready.') + '<progress aria-label="Creating backup"></progress>' +
      actions(['Create backup', 'muted'])), panel('Last completed backup', restoreFacts), ['Creating', 'warning']),
  backup('backup-ready', 'Historical knowledge', 'Retrieve a complete workspace inventory for recovery or testing.',
    issued(backupStable, 'Workspace-wide backup read authority required.') + actions(['Create new backup'], ['Export history']),
    head('Entire workspace', 'Backup 12', backupTotals),
    ['Ready', 'positive']),
  backup('backup-failed', 'Historical knowledge', 'Review the failed backup and try again.',
    banner('Backup failed', 'The backup could not be saved. The last completed backup is still available.', 'error') +
      panel('Backup 13', facts([['State', 'Failed'], ['Requested', date]]) + actions(['Retry backup', 'primary'])),
    panel('Last completed backup', restoreFacts), ['Failed', 'error']),
  backup('backup-retry', 'Historical knowledge', 'A retry starts a new backup at a fresh cutoff.',
    banner('Retry queued', 'Backup 14 has been queued. Backup 12 remains available.', 'positive') + panel('Last completed backup', restoreFacts),
    '', ['Queued', 'warning']),
  backup('backup-denied', 'Historical knowledge', 'Complete backups are restricted to authorized backup operators.',
    panel('Backup access required', note('Ask your cooperative’s administrator for backup access. You can still export documents you can read.') +
      actions(['Export current edition', 'primary']))),
  { name: 'template-empty', title: 'Cooperative templates', intro: 'Share reusable governing inputs with another cooperative.', back: 'Administration',
    body: panel('No templates yet', note('Start with your in-force bylaws, the chambers they govern, and the voting rules those chambers use.') +
      actions(['New template', 'primary'])), side: panel('Reusable inputs', note('The receiving cooperative adds its own purpose, objectives, and operating plans.')) },
  { name: 'template-create', title: 'New cooperative template', intro: 'Choose exact governing records and the chambers that belong in the template.', back: 'Templates',
    body: panel('Source records', field('Template name', 'Riverbend cooperative template') +
      '<label class="field">Bylaws<select><option>Riverbend bylaws · Edition 3</option></select></label>' +
      '<label class="field">Voting policy<select><option>Riverbend voting policy · Edition 2</option></select></label>' +
      '<h2>Chambers</h2>' + checks(['Members', 'Local shops', 'Delivery partners']) +
      actions(['Save private template', 'primary'], ['Cancel'])), side: panel('Review after saving', note('Check linked clauses and replace cooperative-specific wording before sharing the file.')) },
  template('template-private', 'Review the exact reusable inputs before sharing them.', issued(privateTemplate, 'Private · Template authority required.') +
    actions(['Review founding inputs'], ['Edit template'], ['Review publication']),
    head('Cooperative template', 'Revision 1', templateTotals), ['Private', 'positive']),
  template('template-dependencies', 'Verify that the reusable voting rules and admissions reference the included chambers and clauses.',
    templateContent.replace('<details>', '<details open>') + actions(['Back to template', 'primary']),
    panel('Outside this template', list([['Organization purpose and objectives', 'The new cooperative writes these.'], ['Identity and membership records', 'New accounts and holdings are established locally.']]))),
  template('template-edit', 'Replace source-specific wording while preserving linked clauses.',
    panel('Edit reusable inputs', field('Template name', 'Riverbend cooperative template') + field('Clause', '§ 2.2 · Local shops') +
      '<label class="field">Reusable Markdown<textarea>Local shops may apply as organization members. Admission follows the bylaws and the recorded chamber rule.</textarea></label>' +
      actions(['Save private revision', 'primary'], ['Cancel'])), templateContent),
  template('template-confirm', 'Confirm the public release of this exact template revision.',
    banner('Publish Revision 2?', 'Visitors will be able to fetch this template without signing in.') +
    panel('Public address', '<code class="address">' + publicTemplate + '</code>' +
      actions(['Publish Revision 2', 'primary'], ['Return to private preview'])),
    head('Cooperative template', 'Revision 2', templateTotals)),
  template('template-published', 'This release is available to visitors through the public XML link.',
    issued(publicTemplate, 'Public · No sign-in required.') + actions(['Review withdrawal'], ['Open private draft']),
    head('Cooperative template', 'Revision 2', templateTotals), ['Published · Revision 2', 'positive']),
  template('template-withdrawn', 'Visitors can no longer fetch this template from its public link.',
    banner('Public template withdrawn', 'The private template and its exact revision history remain available.', 'positive') +
      issued(privateTemplate, 'Private · Template authority required.'), head('Cooperative template', 'Revision 2', templateTotals),
    ['Withdrawn', 'warning']),
  setup('setup-start', 'Set up Teamseed', 'Choose how to start after verifying your founding account.',
    panel('Start your cooperative', choices(setupOptions) + actions(['Continue', 'primary']))),
  setup('setup-template', 'Start from template', 'Bring in reusable governing inputs and make them your own.',
    panel('Start your cooperative', choices(setupOptions, 1) + actions(['Continue', 'primary'])),
    panel('What you will review', list([['Purpose & objectives', 'Add your cooperative’s purpose and objectives.'],
      ['Bylaws, chambers, and voting rules', 'Review and edit the portable inputs.']]))),
  setup('setup-restore', 'Restore Historical knowledge', 'Recover records or rehearse a recovery in an isolated copy.',
    panel('Start your cooperative', choices(setupOptions, 2) + actions(['Continue', 'primary'])),
    panel('Before restoring', note('Use a backup XML from Teamseed. Delivery and external integrations start paused.'))),
  setup('setup-upload', 'Choose a knowledge XML file', 'Review a template or Historical knowledge backup before saving anything.',
    files('Choose the XML downloaded from Teamseed.') + actions(['Validate file', 'primary'], ['Back'])),
  setup('setup-invalid', 'This file cannot be imported', 'Choose a Teamseed template or a Historical knowledge backup.',
    banner('Current edition XML is for reading', 'This file contains current editions only. Choose a complete backup or a cooperative template.', 'error') +
      files('Your saved setup inputs are still available.') + actions(['Validate file', 'primary'])),
  setup('setup-template-review', 'Review template', 'Confirm the source and the governing inputs to copy into your founding draft.',
    templateContent + actions(['Start from template', 'primary'], ['Choose another file']),
    panel('Template source', facts([['Template', 'Riverbend cooperative template'], ['Revision', '2'], ['As of', date]]))),
  setup('setup-restore-review', 'Review workspace restore', 'Confirm the exact backup, destination mode, and administrator.',
    panel('Backup 12', restoreFacts) + panel('Destination', choices([['Recovery', 'Restore this cooperative in a fresh installation.'],
      ['Test copy', 'Restore a copy for experimentation with external delivery paused.']], 1) +
      '<label class="field">Administrator to bind<select><option>Taylor Reed · Workspace administrator</option></select></label>' +
      note('Your verified founding account will be bound to the selected administrator.')) + actions(['Restore workspace', 'primary'], ['Cancel']),
    panel('After restore', note('Outbound delivery and external integrations remain paused until configured.'))),
  setup('setup-stale', 'Review no longer current', 'Setup or the staged file changed after you opened this review.',
    banner('Validate the file again', 'Reopen the verified setup session and review the file against the current setup before restoring.', 'warning') +
      actions(['Choose file again', 'primary'], ['Return to setup'])),
  setup('setup-interrupted', 'Resume import review', 'Teamseed found your verified setup session and staged XML.',
    panel('Backup 12', restoreFacts + note('Resume review to see whether the restore completed. A retry uses the same recorded request.') +
      actions(['Resume review', 'primary'], ['Return to setup']))),
  setup('setup-template-complete', 'Purpose & objectives', 'Add your cooperative’s purpose and objectives before reviewing the imported bylaws.',
    banner('Template added to your founding draft', 'Bylaws, chamber references, and voting rules are ready to edit.', 'positive') +
      panel('Purpose', field('Cooperative name', '') + '<label class="field">Purpose<textarea placeholder="Describe why your cooperative exists"></textarea></label>') +
      actions(['Save and continue', 'primary'], ['Add objective']), templateContent),
  setup('setup-restore-complete', 'Workspace restored', 'Your records are ready in this Teamseed installation.',
    panel('Restore receipt', restoreFacts + facts([['Mode', 'Test copy'], ['Administrator', 'Taylor Reed']]) +
      actions(['Open workspace', 'primary'], ['Review organization settings'])),
    panel('External connections', note('Outbound delivery and external integrations are paused. Review connections before enabling them.')),
    ['Complete', 'positive']),
];
function publicScreen(shell: 'public' | 'website', name: string, body: string, side?: string): Screen {
  const published = shell === 'website' ? [
    ['Fractal Synapse bylaws', 'Bylaws · Edition 2'],
    ['Accessible AI', 'Objective · Edition 1'],
    ['Individual ownership', 'Objective · Edition 1'],
    ['Environment and communities', 'Objective · Edition 1'],
  ] : docs.slice(0, 4);
  return { shell, name: shell + '-' + name, title: 'Governance documents', intro: 'Read published governance records and fetch them as XML.',
    body, side: side ?? panel('Published documents', list(published)) };
}
for (const shell of ['public', 'website'] as const) {
  const host = shell === 'website' ? 'https://fractalsynapse.example' : 'https://teamseed.riverbend.example';
  const url = host + '/api/v1/public/knowledge-xml/current/file?shelves=bylaws';
  const tplUrl = host + '/api/v1/public/knowledge-xml/templates/cooperative/file';
  screens.push(
    publicScreen(shell, 'shelves', panel('Export knowledge', note('Select which published shelves this XML link will follow.') + checks(shelves) +
      actions(['Preview XML export', 'primary'], ['Cancel']))),
    publicScreen(shell, 'preview', issued(url, 'Public · No sign-in required.'),
      head('Bylaws shelf', 'Snapshot 6', [['Published documents', '1']])),
    publicScreen(shell, 'copied', issued(url, 'Public · No sign-in required.', true),
      head('Bylaws shelf', 'Snapshot 6', [['Published documents', '1']])),
    publicScreen(shell, 'withdrawal', banner('Public library changed', 'A withdrawn edition was removed from this export.', 'warning') +
      issued(url, 'Public · No sign-in required.'),
      head('Bylaws shelf', 'Snapshot 7', [['Published documents', '1']], 'Dec 14, 2026 at 8:00 a.m. ET')),
    publicScreen(shell, 'templates', panel('Cooperative templates', list([['Cooperative bylaws and voting rules', 'Revision 2 · Published']]) +
      actions(['Open template', 'primary']))),
    publicScreen(shell, 'template', issued(tplUrl, 'Public · No sign-in required.'),
      head('Cooperative template', 'Revision 2', templateTotals)),
    publicScreen(shell, 'template-withdrawn', panel('Template unavailable', note('This template is no longer published.') +
      actions(['View available templates', 'primary']))),
  );
}
screens.push(publicScreen('website', 'unavailable', banner('Teamseed is temporarily unavailable', 'Your shelf choices are still selected. Try again to open the public XML preview.', 'error') +
  panel('Export knowledge', checks(shelves, ['Bylaws']) + actions(['Retry preview', 'primary']))));

const selects = '<div class="export-menu" aria-label="Export choices">' +
  profiles.map(([label, detail]) => '<button type="button"><strong>' + label + '</strong><span>' + detail + '</span></button>').join('') + '</div>';
function chrome(screen: Screen) {
  const shell = screen.shell ?? 'workspace';
  const brand = shell === 'website' ? 'Fractal Synapse' : 'Riverbend Cooperative';
  const masthead = '<strong class="brand"><img src="' + (shell === 'website' ? fractalMark : riverbendMark) + '" alt="' + brand + '"/></strong>';
  if (shell === 'setup') return '<header><strong class="brand">Teamseed</strong><span class="setup-label">Setup</span></header>';
  if (shell === 'workspace') return '<header>' + masthead + '<div class="top-actions">' +
    '<button class="desktop-search">Search</button><button aria-label="Account" class="avatar">TR</button><button class="mobile-only">Menu</button>' +
    '<div class="export-anchor"><button class="primary" type="button">Export <span aria-hidden="true">⌄</span></button>' +
    (screen.headerMenu ? selects : '') + '</div></div></header>';
  return '<header>' + masthead + '<nav class="public-nav"><a href="#home">Home</a><a href="#library">Governance documents</a></nav><button>Sign in</button></header>';
}
function pageMarkup(screen: Screen) {
  const shell = screen.shell ?? 'workspace';
  const side = screen.side ? '<aside class="columns-side">' + screen.side + '</aside>' : '';
  const nav = shell === 'workspace' ? '<nav class="rail" aria-label="Workspace"><a>Home</a><a>Knowledge</a><a>Governance</a><a>Progress</a><a>Administration</a><a>Public site</a></nav>' : '';
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + screen.title +
    '</title><style>@font-face{font-family:Geist;src:url(' + geist + ')}@font-face{font-family:Space;src:url(' + space + ')}' + styles + '</style>' +
    '<body class="' + shell + '">' + chrome(screen) + '<div class="layout">' + nav + '<main>' +
    (screen.back ? '<a class="back" href="#back">‹ ' + screen.back + '</a>' : '') +
    '<h1>' + screen.title + '</h1>' + headings(screen.intro, screen.status) +
    '<div class="columns' + (side ? ' with-side' : '') + '"><div class="columns-main">' + screen.body + '</div>' + side + '</div></main></div></body></html>';
}

const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  await mkdir(websiteTarget, { recursive: true });
  for (const size of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1, colorScheme: 'light', locale: 'en-US', timezoneId: 'America/New_York' });
    for (const screen of screens) {
      // The approved workspace references use the independent Riverbend renderer.
      if (!screen.shell && (screen.name === 'selector' || screen.name.startsWith('current-'))) continue;
      // Keep the approved Historical knowledge artwork with its own Riverbend renderer.
      if (screen.name.startsWith('backup-') || ['setup-upload', 'setup-invalid', 'setup-restore-review',
        'setup-interrupted', 'setup-restore-complete'].includes(screen.name)) continue;
      // The approved template PNGs come from the single-stack visual review.
      if (screen.name.startsWith('template-') || /^(?:public|website)-templates?(?:-withdrawn)?$/.test(screen.name) ||
        ['setup-start', 'setup-template', 'setup-template-review', 'setup-template-complete'].includes(screen.name)) continue;
      // The approved public Current edition PNGs come from the single-stack visual review.
      if (/^(?:public|website)-(?:shelves|preview|copied|withdrawal|unavailable)$/.test(screen.name)) continue;
      await page.setContent(pageMarkup(screen));
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('h1').count(), 1, screen.name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen.name + ' overflows at ' + size.width);
      const output = new URL(screen.name + '-' + size.name + '.png', screen.shell === 'website' ? websiteTarget : target);
      await page.screenshot({ path: output.pathname, fullPage: true, animations: 'disabled' });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log('Rendered the legacy review states in both widths.');
