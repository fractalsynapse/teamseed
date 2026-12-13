import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const back = (text = 'People & memberships') => '<a class="back" href="#">← ' + text + '</a>';
const link = (text: string) => '<a href="#">' + text + '</a>';
const action = (text: string, style = 'primary') => '<button class="button ' + style + '" type="button">' + text + '</button>';
const tag = (text: string, style = '') => '<span class="tag ' + style + '">' + text + '</span>';
const panel = (body: string, style = 'panel') => '<section class="' + style + ' stack">' + body + '</section>';
const intro = (title: string, text: string, control = '') =>
  '<div class="intro"><div><h1>' + title + '</h1><p>' + text + '</p></div>' + control + '</div>';
const group = (body: string) => '<div class="controls">' + body + '</div>';
const footer = (main: string, style = 'primary') =>
  '<div class="actions">' + action('Cancel', 'secondary') + action(main, style) + '</div>';
const facts = (items: string[][]) => '<dl class="details">' + items.map(([key,value]) => '<div><dt>' + key +
  '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
const field = (label: string, value: string, description = '', type = 'text') =>
  '<label class="field"><span>' + label + '</span><input type="' + type + '" value="' + value + '">' +
  (description ? '<small>' + description + '</small>' : '') + '</label>';
const selection = (label: string, value: string, alternates: readonly string[] = []) =>
  '<label class="field">' + label + '<select><option selected>' + value + '</option>' +
  alternates.map(item => '<option>' + item + '</option>').join('') + '</select></label>';
const checked = (label: string) => '<label class="checkbox"><input type="checkbox" checked><span>' + label + '</span></label>';
const callout = (title: string, description: string, detail = '') => '<div class="callout"><strong>' + title +
  '</strong><small>' + description + '</small>' + detail + '</div>';
const twoColumns = (form: string, context: string) => '<div class="split">' + panel(form) + panel(context, 'context') + '</div>';
const tabs = '<nav class="tabset" aria-label="People and membership views"><a href="#" aria-current="page">People</a>' +
  '<a href="#">Memberships</a><a href="#">Invitations</a></nav>';
const directoryFilter = '<div class="filter">' + field('Search people and organizations', '', '', 'search') +
  selection('Show', 'People and organizations', ['People', 'Organizations']) + '</div>';
const directoryRow = (name: string, description: string, membership: string, label: string, status = '') =>
  '<li><div>' + link(name) + '<p>' + description + '</p></div><p>' + membership + '</p>' + tag(label, status) + '</li>';
const personDirectory = (rows: string) => panel('<h2>People and organizations</h2><ul class="records">' + rows + '</ul>');
const ballotImpact = (detail: string) => '<section class="banner warning stack"><div><h2>One ballot is already open</h2><p>' + detail +
  ' Teamseed keeps that ballot’s opening snapshot and receipts.</p></div>' + link('Shared storage policy · candidate v2') + '</section>';

const home = intro('Home', 'Jordan Rivera · Riverbend Cooperative') +
  '<section class="banner"><div class="intro"><div><h2>Admit your first members</h2>' +
  '<p>Your founding setup gave you administrative access. Record a chamber admission when you have the member’s acceptance and the required approval.</p></div>' +
  action('People & memberships') + '</div></section>' +
  panel('<h2>Your drafts</h2><p>No drafts to resume.</p>' + link('Open Knowledge'));

const memberHome = intro('Home', 'Jordan Rivera · Riverbend Cooperative') +
  panel('<h2>Your drafts</h2><p>No drafts to resume.</p>' + link('Open Knowledge')) +
  '<div class="split">' + panel('<h2>Chamber membership</h2><p>Your capacity in cooperative governance.</p>' +
    callout('Growers', 'Individual membership', link('View Membership'))) +
    panel('<h2>Your working groups</h2><p>Groups you work with and the records you can access.</p>' +
      callout('Operations', 'Internal documents and projects', link('Open Operations'))) + '</div>';

const firstDirectory = back('Administration') +
  intro('People & memberships', 'Find people and organizations, record chamber admissions, and manage who can represent an organization.', action('Invite someone', 'outline')) +
  tabs + '<section class="banner"><div class="intro"><div><h2>Admit your first member</h2><p>Start with a verified person or organization. Teamseed shows the rule and the evidence required for the chamber you choose.</p></div>' +
  group(action('Review first admission') + link('Chamber settings')) + '</div></section>' + directoryFilter +
  personDirectory(directoryRow('Jordan Rivera', 'Verified account', '0 active chamber memberships', 'Founding administrator', 'green'));

const directory = back('Administration') +
  intro('People & memberships', 'Find people and organizations, record chamber admissions, and manage who can represent an organization.', action('Invite someone', 'outline')) +
  tabs + directoryFilter + personDirectory(
    directoryRow('Jordan Rivera', 'Verified account', '1 active chamber membership', 'Founding administrator', 'green') +
    directoryRow('Maya Ortiz', 'Verified account', '0 active chamber memberships', 'Person') +
    directoryRow('Northline Systems', 'Organization', '1 active chamber membership', 'Organization') +
    directoryRow('Robin Shah', 'Verified account', '0 active chamber memberships', 'Person'));

const person = back() + intro('Maya Ortiz', 'Verified account · Individual', action('Add to chamber')) +
  twoColumns('<h2>Chamber memberships</h2><p>This person has no chamber memberships in their own name.</p>',
    '<h2>Organization representation</h2><p>Maya Ortiz acts for Northline Systems in Delivery partners.</p>' + link('Open membership for Northline Systems'));

const authority = back('Chambers') + intro('Growers', 'Manage the chamber’s name and how it admits members.') +
  twoColumns('<div><h2>Chamber admissions</h2><p>Use the governing bylaws to choose who can record an admission.</p></div>' +
    selection('Who admits members?', 'Human review', ['Connected system', 'Set up later']) +
    callout('Admission bylaw', 'Bylaws v1 · §2.3 Grower membership', link('Read section')) +
    field('Authorized role or body', 'Membership committee') +
    callout('Assigned reviewer', 'Jordan Rivera · Membership administrator') +
    checked('Require a binding decision for admission or decline') +
    '<div><h3>First admission authority</h3><p>Use an existing founding decision only when the bylaws authorize it.</p></div>' +
    callout('First-admission bylaw', 'Bylaws v1 · §2.6 Founding admissions', link('Change bylaw section')) +
    footer('Save admissions'),
  '<div><h2>First admission</h2><p>Open until the first member in this founding chamber takes effect.</p></div>' +
    '<p>The named reviewer records the decision, eligibility evidence, and the member’s acceptance. Later admissions use the regular rule.</p>');

const firstAdmission = back() + intro('Record first admission', 'Review the exact holder, chamber rule, and evidence before admitting a member.') +
  twoColumns('<div><h2>Admission details</h2><p>Choose the chamber the decision names.</p></div>' +
    selection('Chamber', 'Growers', ['Local shops', 'Delivery partners']) +
    '<div class="pair">' + field('Decision date', '2026-12-10', '', 'date') + field('Founding decision reference', 'Founding resolution R-01, item 2') + '</div>' +
    field('Eligibility evidence reference', 'Grower eligibility review ER-01') +
    field('Member acceptance reference', 'Signed membership acceptance MA-01') +
    checked('I reviewed the decision, verified eligibility, and confirmed acceptance for this member.') +
    footer('Record first admission'),
  '<div class="header-row"><h2>Jordan Rivera</h2>' + tag('Verified', 'green') + '</div>' +
    '<p>Individual · No active chamber memberships</p>' +
    callout('First-admission decision', 'Decision authority · Membership committee', link('Bylaws v1 · §2.6 Founding admissions')) +
    '<p>Membership starts when you record it. Teamseed uses the saved rule and voting policy for future eligibility.</p>');

const existingAdmission = back() + intro('Add existing person to a chamber', 'Use the verified account that is already in Riverbend Cooperative.') +
  twoColumns('<div><h2>Admission details</h2><p>Choose a chamber and verify the two records.</p></div>' +
    selection('Chamber', 'Local shops', ['Growers', 'Delivery partners']) +
    field('Eligibility evidence reference', 'Local shop eligibility review ER-14') +
    field('Member acceptance reference', 'Accepted membership terms MA-14') +
    '<label class="field">Admission reason<textarea>Checked the business relationship and the signed membership terms.</textarea></label>' +
    checked('I verified this person’s eligibility and acceptance.') + footer('Admit Maya Ortiz'),
  '<div class="header-row"><h2>Maya Ortiz</h2>' + tag('Verified', 'green') + '</div>' +
    '<p>Individual · No active chamber memberships</p>' +
    callout('Human review', 'Assigned reviewer Jordan Rivera', link('Bylaws v1 · §2.4 Local shop membership')) +
    '<p>Maya Ortiz will use the same account. Membership takes effect when you record the admission.</p>');

const receipt = back() + intro('Jordan Rivera', 'Growers membership · Individual') +
  '<section class="banner stack"><div><h2>Membership recorded</h2><p>Jordan Rivera is an active member of the Growers chamber.</p></div>' +
  group(action('Return to People & memberships') + link('Open Growers chamber')) + '</section>' +
  twoColumns('<h2>Admission record</h2>' + facts([['Status',tag('Active','green')],['Member since','Dec 10, 2026 · 9:42 a.m. ET'],
    ['Approval','Founding decision'],['Recorded by','Jordan Rivera']]) +
    callout('Authority', 'Membership committee', link('Bylaws v1 · §2.6 Founding admissions')),
  '<h2>Membership actions</h2><p>Review the exact record before changing this person’s chamber membership.</p>' + link('End membership'));

const endMembership = back('Maya Ortiz · Local shops') +
  intro('End membership', 'Review the change to this specific chamber membership and record its basis.') +
  twoColumns('<div><h2>Record the membership end</h2><p>The end time is set when you confirm.</p></div>' +
    selection('Basis', 'Member resignation', ['Verified loss of eligibility', 'Recorded expulsion decision', 'Other authorized end']) +
    field('Evidence reference', 'Maya Ortiz resignation notice, Dec 9, 2026') +
    '<label class="field">Private reason<textarea>Received and verified the member’s written resignation.</textarea></label>' +
    field('Message to member (optional)', 'We recorded your resignation from Local shops.') +
    footer('End membership', 'destructive'),
  '<h2>Maya Ortiz</h2>' + facts([['Membership','Local shops'],['Status', tag('Active','green')]]) +
    '<p>The account and other memberships remain available under their existing permissions.</p>' +
    ballotImpact('This member has an eligibility record on the open ballot. Review it under the voting policy.'));

const endRepresentation = back('Northline Systems · Delivery partners') +
  intro('End representation', 'Review who will stop acting for this organization in the selected chamber.') +
  twoColumns('<div><h2>Record the end of representation</h2><p>End this person’s authorization for the selected holding.</p></div>' +
    '<label class="field">Private reason<textarea>Northline withdrew Robin’s authorization for this chamber.</textarea></label>' +
    footer('End representation', 'destructive'),
  '<h2>Robin Shah</h2>' + facts([['Organization','Northline Systems'],['Chamber','Delivery partners'],
    ['Holding', tag('Active','green')], ['Remaining representative','Avery Chen']]) +
    '<p>The membership and Avery Chen’s authorization stay active.</p>' +
    ballotImpact('Review Robin Shah’s authorization against the open ballot before recording the change.'));

const views = {
  'founder-home': home,
  'member-home': memberHome,
  'people-first': firstDirectory,
  'people-directory': directory,
  'person-detail': person,
  'first-admission-authority': authority,
  'first-admission': firstAdmission,
  'existing-admission': existingAdmission,
  'admission-recorded': receipt,
  'end-membership': endMembership,
  'end-representation': endRepresentation,
};

function shell(content: string, style: string, active: string) {
  const menu = ['Home', 'Knowledge', 'Governance', 'Progress', 'Administration', 'Public site'];
  return '<!doctype html><html lang="en"><title>Riverbend Cooperative</title><style>' + style +
    '</style><body><header><div class="top"><a href="#" class="brand">Riverbend Cooperative</a><nav class="tools" aria-label="Workspace tools">' +
    '<a href="#" aria-label="Search">⌕ <span class="search-label">Search</span></a><a href="#">Notices</a>' +
    '<a class="account" href="#" aria-label="Account for Jordan Rivera"><span class="avatar">JR</span><strong>Jordan Rivera</strong></a>' +
    '<a href="#" class="button primary">Export</a></nav></div><div class="compact-bar"><button type="button">▸ Menu</button>' +
    '<a class="button primary" href="#">Export</a></div></header><div class="frame"><nav aria-label="Workspace" class="rail">' +
    menu.map(item => '<a href="#"' + (item === active ? ' aria-current="page"' : '') + '>' + item + '</a>').join('') +
    '</nav><main class="stack">' + content + '</main></div></body></html>';
}

const asset = async (path: string) => 'data:font/woff2;base64,' + await readFile(new URL(path, import.meta.url), 'base64');
const [styles, geist, space] = await Promise.all([
  readFile(new URL('./styles.css', import.meta.url), 'utf8'),
  asset('../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'),
  asset('../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2'),
]);
const fonts = '@font-face{font-family:Geist;src:url(' + geist + ');font-weight:100 900;}' +
  '@font-face{font-family:"Space Grotesk";src:url(' + space + ');font-weight:300 700;}';
const requested = process.argv.slice(2);
for (const state of requested) {
  if (!Object.hasOwn(views, state)) throw new Error('Unknown People & memberships mockup ' + state);
}
const selectedViews = Object.entries(views).filter(([name]) => !requested.length || requested.includes(name));
const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  for (const [width, height, suffix] of [[1440, 868, ''], [390, 854, '-mobile']] as const) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York' });
    for (const [name, html] of selectedViews) {
      await page.setContent(shell(html, fonts + styles, name.endsWith('-home') ? 'Home' : 'Administration'));
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        headingCount: document.querySelectorAll('main h1').length,
      }));
      if (layout.overflow || layout.headingCount !== 1) throw new Error(name + suffix + ' has invalid mockup layout.');
      await page.screenshot({ path: new URL(name + suffix + '.png', import.meta.url).pathname, fullPage: true, animations: 'disabled' });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
