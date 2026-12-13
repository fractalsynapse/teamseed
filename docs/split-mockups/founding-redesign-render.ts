import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import MarkdownIt from 'markdown-it';
import { sectionLayout, sectionText } from '../../packages/founding/src/section-layout.ts';

const source = process.argv[2];
if (!source) throw new Error('Pass the path to the privately backed-up, exact Draft 2 Markdown.');
const body = await readFile(source, 'utf8');
const sections = sectionLayout(body);
const articles = sections.filter(section => /^Article [IVXLCDM]+\./.test(section.label));
const articleCount = articles.length;
const clauses = sections.filter(section => /^\d+\.\d+ /.test(section.label));
if (articleCount !== 12 || clauses.length < 35) throw new Error('The redesign requires the complete Fractal Synapse bylaws Draft 2.');
const clause = (number: string) => {
  const section = clauses.find(item => item.label.startsWith(number + ' '));
  if (!section) throw new Error('Missing clause ' + number);
  return sectionText(body, section).replace(/^\s*\*\*[^\n]*?\*\* +/, '').trimEnd();
};
const rendering = new MarkdownIt({ html: false });
const escaped: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (text: string) => text.replace(/[&<>"']/g, character => escaped[character]);
const markdown = (text: string) => rendering.render(text);
const markdownFiles = 'docs/split-mockups/founding-redesign/setup';
const font = async (packageName: string) => 'data:font/woff2;base64,' + await readFile(
  'node_modules/@fontsource-variable/' + packageName + '/files/' + packageName + '-latin-wght-normal.woff2', 'base64');
const logo = 'data:image/png;base64,' + await readFile('packages/ui/src/assets/teamseed-logo.png', 'base64');
const [geist, space] = await Promise.all([font('geist'), font('space-grotesk')]);
const styles = await readFile('docs/split-mockups/founding-redesign.css', 'utf8');
const steps = ['Purpose & objectives', 'Founding bylaws', 'Chambers', 'Voting policy', 'Review'];
const cooperation = 'Fractal Synapse Labs LCA PBC';
const bands = ['Employees', 'Customers', 'Suppliers', 'Investors'];
const tag = (text: string, style = 'positive') => '<span class="tag ' + style + '">' + esc(text) + '</span>';
const button = (text: string, style = 'secondary', disabled = false) =>
  '<button type="button" class="' + style + '"' + (disabled ? ' disabled' : '') + '>' + esc(text) + '</button>';
const field = (label: string, value: string, attr = '') =>
  '<label class="field">' + esc(label) + '<input value="' + esc(value) + '" ' + attr + '></label>';
const select = (label: string, value: string) =>
  '<label class="field">' + esc(label) + '<select><option>' + esc(value) + '</option></select></label>';
const actions = (primary: string, secondary = '') => '<footer class="actions">' +
  (secondary ? button(secondary, 'link') : '') + button(primary, 'primary') + '</footer>';
const intro = (title: string, detail: string, status = '') => '<div class="intro"><div><h1>' + esc(title) +
  '</h1><p>' + esc(detail) + '</p></div>' + status + '</div>';
const recoveredObjective = [
  ['Individual ownership', 'Decentralize computing and promote individual ownership of hardware, software systems, and technology organizations.'],
  ['Environment and communities', 'Promote computing systems that benefit the environment and the communities they serve.'],
  ['Accessible AI', 'Make AI available to all and easy to integrate into work while preserving freedom and security.'],
];
const purposeLine = body.split('\n').find(line => line.startsWith('> Fractal Synapse is building'));
if (!purposeLine) throw new Error('The preserved bylaws must contain the founding purpose.');

function frame(step: number, content: string) {
  return '<header class="masthead"><img src="' + logo + '" alt=""><strong>' + cooperation +
    '</strong><span>Setup</span></header><main><nav class="steps" aria-label="Setup progress"><ol>' +
    steps.map((label, index) => '<li class="' + (index < step ? 'done' : '') + '"' + (step === index ? ' aria-current="step"' : '') +
      '><span>' + (index + 1) + '</span>' + esc(label) + '</li>').join('') +
    '</ol><div class="step-compact">Step ' + (step + 1) + ' of ' + steps.length +
    '<progress max="5" value="' + (step + 1) + '"></progress></div></nav>' + content + '</main>';
}
function editor(content: string, change = '', full = false) {
  const tab = (name: string, selected: boolean) => '<button type="button" role="tab" aria-selected="' + selected + '">' + name + '</button>';
  const sizeLabel = full ? 'Exit full screen' : 'Open full screen';
  const sizeIcon = full ? 'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5' : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5';
  return '<div class="editor"><div class="editor-nav"><div role="tablist" aria-label="Editor view">' +
    tab('Edit', !change) + tab('Changes', !!change) + '</div><button type="button" class="editor-size" aria-label="' +
    sizeLabel + '" title="' + sizeLabel + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + sizeIcon +
    '"/></svg></button></div>' + (change || '<div class="toolbar" aria-label="Formatting"><button>Paragraph ▾</button>' +
      '<button aria-label="Bold"><strong>B</strong></button><button aria-label="Italic"><em>I</em></button>' +
      '<button aria-label="Bulleted list">☷</button><button>Link</button></div><div class="wording">' + content + '</div>') + '</div>';
}
function objectives() {
  return frame(0, intro('Purpose & objectives', 'Write why your cooperative exists and what it is working toward.') +
    field('Cooperative name', cooperation) +
    '<section class="stack"><h2>Purpose</h2>' + editor(markdown(purposeLine!.slice(2))) +
    '</section><section class="stack"><div class="section-heading"><div><h2>Core objectives</h2>' +
    '<p>Include public benefit objectives if they apply to your cooperative.</p></div>' + button('+ Add objective') + '</div>' +
    '<div class="objective-list">' + recoveredObjective.map(([title, detail], index) => {
      const expanded = index === 0;
      return '<section class="objective"><h3><button type="button" class="objective-bar" aria-expanded="' + expanded +
        '" aria-controls="objective-' + index + '"><span>' + esc(title) + '</span><span>' +
        (expanded ? 'Hide editor' : 'Open editor') + '</span></button></h3><div id="objective-' + index + '"' +
        (expanded ? ' class="objective-body stack">' + field('Objective title', title) + editor(markdown(detail)) + button('Remove objective', 'link danger') : ' hidden>') +
        '</div></section>';
    }).join('') + '</div></section>' + actions('Save and continue'));
}

function visibleClauses(articlePosition: number, insert: boolean) {
  return clauses.filter(item => item.parentPosition === articlePosition).flatMap(({ label }) => {
    const number = /^2\.(\d+)/.exec(label);
    if (!insert || !number) return [label];
    if (number[1] === '3') return [label, '2.4 Untitled section'];
    return [Number(number[1]) > 3 ? label.replace(number[0], '2.' + (Number(number[1]) + 1)) : label];
  });
}

function articleOutline(selected: 'II' | 'IV', active: string, insert = false) {
  return '<aside class="outline" aria-label="Bylaws contents"><div class="outline-head"><h2>Contents</h2><p>' + articleCount +
    ' articles · ' + (clauses.length + Number(insert)) + ' numbered clauses</p>' + field('Find a title or clause', '', 'placeholder="e.g. 2.3 or customer"') + '</div>' +
    '<details class="fold"><summary>Preamble</summary></details>' +
    articles.map(article => {
      const number = /^Article ([IVXLCDM]+)\./.exec(article.label)![1];
      const entries = number === selected ? visibleClauses(article.position, insert) : [];
      return '<details class="fold"' + (number === selected ? ' open' : '') + '><summary>' + esc(article.label) +
        '</summary>' + (entries.length ? '<ul>' + entries.map(title => '<li class="' +
          (title.startsWith(active + ' ') ? 'selected' : '') + '">' + esc('§' + title) + '</li>').join('') + '</ul>' : '') + '</details>';
    }).join('') + '<details class="fold"><summary>Drafting notes</summary></details>' + button('+ Add article', 'link') + '</aside>';
}
function wordingDiff() {
  const old = 'At ballot opening, record the exact text, policy edition, electorate, legal and chamber capacities, weights, quorum, decision rule, and closing time.';
  const now = 'At ballot opening, record the exact text, policy edition, electorate, legal and chamber capacities, weights, quorum, decision rule, and opening and closing times.';
  if (!clause('4.5').includes(old)) throw new Error('The example must compare actual Draft 2 wording.');
  return '<section class="diff stack"><div><h3>1 wording change</h3><p>Compared with saved Draft 2 · Unsaved edit</p></div><div class="diff-pair">' +
    '<section><strong>Saved in Draft 2</strong><p>' + esc(old).replace('closing time', '<del>closing time</del>') + '</p></section>' +
    '<section><strong>Your edits</strong><p>' + esc(now).replace('opening and closing times', '<ins>opening and closing times</ins>') + '</p></section></div>' +
    '<details class="fold"><summary>Read the full clause</summary><div>' + markdown(clause('4.5')) + '</div></details></section>';
}
function reorderSections() {
  const article = articles.find(item => item.label.startsWith('Article II.'))!;
  const entries = visibleClauses(article.position, false);
  [entries[1], entries[2]] = [entries[2], entries[1]];
  return '<section class="panel stack"><div><h2>Reorder sections in Article II</h2><p>Select a section, then move it up or down. The draft numbers update in this preview.</p></div>' +
    '<ol class="reorder-list" aria-label="Proposed section order">' + entries.map((entry, index) => {
      const selected = index === 1;
      return '<li' + (selected ? ' class="selected"' : '') + '><label><input type="radio" name="moving"' +
        (selected ? ' checked' : '') + '><span>§2.' + (index + 1) + ' ' + esc(entry.replace(/^2\.\d+ /, '')) + '</span></label>' +
        (index === 1 || index === 2 ? '<span class="old-number">was §' + entry.split(' ')[0] + '</span>' : '') + '</li>';
    }).join('') + '</ol><div class="local-nav reorder-controls">' + button('↑ Move up') + button('↓ Move down') + '</div>' +
    '<p class="note">Review references to renumbered sections before recording the bylaws.</p>' +
    '<div class="actions">' + button('Cancel', 'link') + button('Apply order', 'primary') + '</div></section>';
}

function importFile() {
  return '<section class="panel file-picker stack" role="dialog" aria-label="Import bylaws">' +
    '<div><h2>Import bylaws</h2><p>Choose a Markdown file to preview its articles and sections.</p></div>' +
    '<label class="field file-control">Markdown file<input type="file" accept=".md,.markdown,text/markdown">' +
    '<span class="file-selection"><span>Choose file</span><strong>bylaws-draft-2-exact.md</strong></span></label>' +
    '<p>Your current draft stays saved while you review the import.</p>' +
    '<div class="actions">' + button('Cancel', 'link') + button('Review import', 'primary') + '</div></section>';
}

function bylaws(view: 'edit' | 'changes' | 'fullscreen' | 'contents' | 'add' | 'reorder' | 'import' = 'edit') {
  const change = view === 'changes';
  const full = view === 'fullscreen';
  const inserting = view === 'add';
  const number = change ? '4.5' : inserting ? '2.4' : '2.3';
  const title = change ? 'Proposals and evidence of decisions' : 'Customer patrons';
  const article = change ? 'IV' : 'II';
  const status = change || inserting ? tag('Unsaved changes', 'attention') : tag('Saved · Draft 2');
  const content = '<section class="panel stack editor-panel"><div class="section-heading"><div><p class="context">Article ' +
    (change ? esc(articles.find(item => item.label.startsWith('Article IV.'))!.label.replace(/^Article IV\. /,'IV · ')) : 'II · Members, chambers, and interests') +
    '</p><h2>§' + number + ' ' + (inserting ? 'Untitled section' : title) + '</h2></div></div>' +
    (inserting ? '<p class="note">Added after §2.3 Customer patrons. Later sections in Article II have new numbers in this draft.</p>' : '') +
    field('Section title', inserting ? '' : title, 'placeholder="Enter a section title"') +
    editor(inserting ? '<p class="placeholder">Write this section…</p>' : markdown(clause(change ? '4.5' : '2.3')), change ? wordingDiff() : '', full) +
    (full ? '' : '<div class="adjacent">' + button('Previous section', 'link') + button('Next section', 'link') +
      '</div><div class="remove-section">' + button('Remove section', 'link danger') + '</div>') + '</section>';
  if (full) return '<main class="full-editor" role="dialog" aria-label="Edit bylaw section"><div class="full-frame">' +
    intro('Edit bylaw section', 'Founding bylaws · Draft 2', status) + content + '</div></main>';
  if (view === 'contents') return frame(1, intro('Founding bylaws', 'Find an article or clause and open it in the editor.', status) +
    '<section class="contents-dialog" role="dialog" aria-label="Bylaws contents"><div class="section-heading"><h2>Jump to a section</h2>' +
    button('Close contents', 'link') + '</div>' + articleOutline('II', '2.3') + '</section>');
  const utilities = '<div class="local-nav bylaw-utilities">' + button('Import bylaws (.md)') + button('Read full bylaws', 'link') +
    button('Draft history', 'link') + button('Agent drafts', 'link') + '</div>';
  const ordering = '<div class="section-actions">' + button('+ Add section to Article ' + article) + button('Reorder sections', 'link') + '</div>';
  const work = view === 'reorder' ? reorderSections() : '<div class="stack">' + ordering + content +
    '<div class="actions">' + button('Save and continue', 'primary', inserting) + '</div></div>';
  return frame(1, intro('Founding bylaws', 'Edit one section at a time. Read the saved bylaws as a single book.', status) +
    utilities + (view === 'import' ? importFile() :
    '<div class="book"><div class="compact-outline">' + button('Contents · ' + articleCount + ' articles') + '</div>' +
    articleOutline(article, number, inserting) + work + '</div>'));
}
function reviewImport() {
  const sample = articles.slice(0, 4);
  return frame(1, intro('Review Markdown import', 'Check the articles and sections Teamseed found in your file.', tag('Matches saved Draft 2')) +
    '<section class="panel stack"><h2>Fractal Synapse Labs LCA PBC bylaws</h2><p>Draft 2 · ' + articleCount + ' articles · ' + clauses.length +
    ' numbered clauses</p><ol class="plain-list">' + sample.map(article => '<li><strong>' + esc(article.label) + '</strong><span>' +
      clauses.filter(item => item.parentPosition === article.position).length + ' clauses</span></li>').join('') +
    '</ol>' + button('View all ' + articleCount + ' articles', 'link') + '<details class="fold"><summary>Review preamble and drafting notes</summary></details></section>' +
    '<p class="note">The file and its section structure match your saved Draft 2. You can return to the existing draft.</p>' +
    actions('Return to Draft 2', 'Choose a different file'));
}
function history() {
  return frame(1, intro('Bylaws draft history', 'Open a saved draft or compare it with another draft.') +
    '<section class="panel stack"><div class="section-heading"><h2>Draft 2</h2>' + tag('Current saved draft') +
    '</div><p>Imported as the founding baseline.</p><div class="local-nav">' + button('Read exact draft', 'link') +
    button('Compare with another draft', 'link', true) + '</div></section><p class="note">The original numbering starts at Draft 2.</p>' +
    actions('Back to Founding bylaws'));
}
function chambers(picker = false) {
  const links = ['§2.2 Employee patrons', '§2.3 Customer patrons', '§2.4 Supplier patrons', '§2.5 Investor members'];
  return frame(2, intro('Chambers', 'Create the stakeholder groups and link each one to its governing bylaw sections.', tag('Bylaws · Draft 2')) +
    '<div class="book chamber-grid"><aside class="outline chamber-list"><div class="outline-head"><h2>Your chambers</h2></div><ul>' +
    bands.map((name, index) => '<li class="' + (index === 1 ? 'selected' : '') + '"><strong>' + name +
      '</strong><small>' + links[index] + '</small></li>').join('') + '</ul>' + button('+ Add chamber', 'link') + '</aside>' +
    '<section class="panel stack"><div class="section-heading"><h2>Customers</h2>' + tag('2 linked sections') +
    '</div>' + field('Chamber name', 'Customers') + '<div class="stack"><h3>Bylaw sections</h3><ul class="plain-list">' +
    [links[1], '§2.6 Admissions and correction of records'].map(label =>
      '<li><strong>' + esc(label) + '</strong><span>' + button('Read', 'link') + button('Remove', 'link danger') + '</span></li>').join('') +
    '</ul>' + button('+ Link a section') + (picker ? '<div class="picker stack">' + field('Search bylaw sections', 'organization') +
      '<div class="picker-match"><strong>§2.7 Organizations and multiple capacities</strong>' + button('Link section', 'primary') + '</div>' +
      '<p>Found in Article II · Draft 2</p></div>' : '') + '</div><details class="fold"><summary>Admission process</summary></details>' +
      button('Remove chamber', 'link danger') + '</section></div>' +
    actions('Save and continue', 'Back to bylaws'));
}
function voting() {
  const row = (name: string) => '<tr><th scope="row">' + name + '</th>' +
    '<td data-label="Participation"><select aria-label="' + name + ' participation"><option>Choose…</option></select></td>' +
    '<td data-label="Relative weight"><input aria-label="' + name + ' relative weight" placeholder="Set weight" inputmode="decimal"></td>' +
    '<td data-label="Share"><span>—</span></td></tr>';
  return frame(3, intro('Voting policy', 'Set the rules Teamseed uses to determine the result of a ballot.', tag('Configuration draft', 'neutral')) +
    '<aside class="note"><strong>Bylaws · Draft 2</strong><p>Read §4.2 for policy requirements and §4.3 for approvals the system must record separately.</p>' +
    '<div class="local-nav">' + button('Read §4.2', 'link') + button('Read §4.3', 'link') + button('Agent drafts', 'link') + '</div></aside>' +
    '<section class="panel stack"><h2>Decision rule</h2><div class="radio-grid">' +
    '<label><input type="radio" name="rule" checked> <strong>Weighted chamber shares</strong><small>Combine results using the share of each participating chamber.</small></label>' +
    '<label><input type="radio" name="rule"> <strong>Chamber consent</strong><small>Require the participating chambers you select to approve separately.</small></label>' +
    '</div><h2>Participating chambers</h2><table><thead><tr><th>Chamber</th><th>Participation</th><th>Relative weight</th><th>Calculated share</th></tr></thead><tbody>' +
    bands.map(row).join('') + '</tbody></table><details class="fold" open><summary>Approval and quorum</summary><div class="two"><div class="two">' +
    select('Overall approval comparison', 'At least') + field('Overall approval (%)', '', 'placeholder="Enter threshold" type="number"') +
    '</div>' + select('Quorum requirement', 'All participating chambers') + '</div></details>' +
    '<details class="fold"><summary>Abstentions, ties, and members in multiple chambers</summary></details>' +
    '<details class="fold"><summary>Separate member approvals</summary></details>' +
    '<div class="section-heading">' + button('Test with sample votes', 'secondary', true) + '<p>Complete the required rules to run a test.</p></div></section>' +
    actions('Save draft', 'Back to chambers'));
}
function review() {
  const row = (title: string, detail: string, action: string, status: string) => '<li><div><strong>' + esc(title) +
    '</strong><p>' + esc(detail) + '</p></div>' + tag(status, 'neutral') + button(action, 'link') + '</li>';
  return frame(4, intro('Review founding setup', 'Check the saved versions and their approval evidence before recording setup.') +
    '<section class="panel stack"><h2>What will be recorded</h2><ul class="review-list">' +
    row('Purpose & objectives', 'One purpose · Three core objectives', 'Read purpose & objectives', 'Saved') +
    row('Founding bylaws', 'Draft 2 · ' + articleCount + ' articles · ' + clauses.length + ' numbered clauses', 'Read exact draft', 'Evidence needed') +
    row('Chambers', 'Employees, Customers, Suppliers, Investors', 'Review chamber links', 'Saved') +
    row('Voting policy', 'Complete and save the required voting rules.', 'Finish voting policy', 'Incomplete') +
    '</ul></section><section class="panel stack"><h2>Bylaw ratification</h2><p>Evidence will be tied to exact Draft 2.</p>' +
    '<div class="two">' + field('Ratified on', '', 'type="date"') + field('Approval reference', '', 'placeholder="e.g. Founding meeting minutes, item 4"') +
    '</div></section><div class="actions">' + button('Back to voting policy', 'link') + button('Record founding setup', 'primary', true) + '</div>');
}

const states = [
  ['purpose-objectives', objectives()], ['bylaws', bylaws()], ['bylaws-changes', bylaws('changes')], ['bylaws-fullscreen', bylaws('fullscreen')],
  ['bylaws-contents', bylaws('contents')], ['bylaws-add-section', bylaws('add')], ['bylaws-reorder', bylaws('reorder')],
  ['bylaws-import-file', bylaws('import')], ['bylaws-import', reviewImport()], ['bylaws-history', history()],
  ['chambers', chambers()], ['chambers-link-section', chambers(true)],
  ['voting-policy', voting()], ['review', review()],
] as const;
const requested = process.argv.slice(3);
const selectedStates = requested.length ? states.filter(([state]) => requested.includes(state)) : states;
if (requested.length && requested.length !== selectedStates.length) throw new Error('Choose named mockup states.');
await mkdir(markdownFiles, { recursive: true });
const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  for (const [width, height, suffix] of [[1440, 868, ''], [390, 854, '-mobile']] as const) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US' });
    for (const [state, content] of selectedStates) {
      await page.setContent('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>' + state + ' · Founding setup</title><style>@font-face{font-family:Geist;src:url(' + geist + ') format("woff2");font-weight:100 900}' +
        '@font-face{font-family:Space Grotesk;src:url(' + space + ') format("woff2");font-weight:300 700}' + styles + '</style></head><body>' +
        content + '</body></html>');
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (overflow) throw new Error('Horizontal overflow in ' + state + suffix);
      await page.screenshot({ path: markdownFiles + '/' + state + suffix + '.png', fullPage: true, animations: 'disabled' });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(selectedStates.length * 2 + ' screenshots · ' + articleCount + ' articles · ' + clauses.length + ' numbered clauses');
