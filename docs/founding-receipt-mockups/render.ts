import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { renderBookMarkdown } from '../../packages/knowledge/src/reader-markdown.ts';

const organization = 'Fractal Synapse Labs LCA PBC';
const chambers = [
  { name: 'Employees', membership: ['2.2', 'Employee patrons'], admission: 'Connection needed' },
  { name: 'Customers', membership: ['2.3', 'Customer patrons'], admission: 'Connection needed' },
  { name: 'Suppliers', membership: ['2.4', 'Supplier patrons'], admission: 'Connection needed' },
  { name: 'Investors', membership: ['2.5', 'Investor members'], admission: 'Human review' },
] as const;
type Chamber = typeof chambers[number];
type Clause = readonly [number: string, title: string];

const objectives = ['Individual ownership', 'Environment and communities', 'Accessible AI'];
const purpose = 'Fractal Synapse is building a cooperatively owned and controlled cloud computing environment, modular platform, and tools that integrate and manage infrastructure, data, processing, and virtual agents for federated knowledge and AI ecosystems';
const output = new URL('../founding-receipt-refinements/', import.meta.url);

function groups(chamber: Chamber): { article: string; sections: Clause[] }[] {
  return [
    { article: 'II · Members, chambers, and interests', sections: [
      ['2.1', 'Classes of membership'], chamber.membership, ['2.6', 'Admissions and correction of records'],
      ['2.7', 'Organizations and multiple capacities'], ['2.8', 'Transfer, resignation, and expulsion'],
    ] },
    { article: 'III · Members’ meetings, notice, and consent', sections: [
      ['3.2', 'Special meetings'], ['3.3', 'Notice and record date'],
      ['3.4', 'Quorum and adjournment'], ['3.5', 'Votes and actions without a meeting'],
    ] },
    { article: 'IV · Voting power, chamber decisions, and governance records', sections: [
      ['4.1', 'Member voting power'], ['4.2', 'One governing voting policy'], ['4.3', 'Two checks for binding decisions'],
      ['4.4', 'Reserved matters and strategies'], ['4.5', 'Proposals and evidence of decisions'],
    ] },
    { article: 'V · Board of Directors', sections: [['5.2', 'Size, eligibility, and elections'], ['5.3', 'Terms, vacancies, and removal']] },
    { article: 'IX · Contributions, finances, allocations, and distributions', sections: [['9.1', 'Contributions'], ['9.2', 'Allocation and reserves']] },
    { article: 'XI · Amendment and governing editions', sections: [
      ['11.1', 'Proposal and consideration'], ['11.2', 'Approvals and effective date'], ['11.3', 'Chamber consent and caretaker transition'],
    ] },
  ];
}

function chamberPanel(chamber: Chamber) {
  const articles = groups(chamber);
  const count = articles.reduce((sum, group) => sum + group.sections.length, 0);
  const tone = chamber.admission === 'Human review' ? 'ready' : 'waiting';
  return `<details class="receipt-disclosure chamber">
    <summary class="chamber-summary">
      <span class="chamber-name"><strong>${chamber.name}</strong>
        <span class="when-closed">Show ${count} linked sections</span>
        <span class="when-open">Hide linked sections</span>
      </span>
      <span class="status ${tone}">${chamber.admission}</span>
      <span class="chevron" aria-hidden="true"></span>
    </summary>
    <div class="chamber-content">
      <p class="citation-note">Linked sections in Founding bylaws · v1</p>
      <div class="articles">${articles.map(({ article, sections }) => `<details class="receipt-disclosure article">
        <summary class="article-summary"><strong>Article ${article}</strong>
          <span class="article-count">${sections.length} sections</span><span class="chevron" aria-hidden="true"></span>
        </summary>
        <ul class="article-links">${sections.map(([number, title]) => `<li><a href="#section-${number}"><span>§${number}</span> ${title}</a></li>`).join('')}</ul>
      </details>`).join('')}</div>
    </div>
  </details>`;
}

const records = [
  { title: 'Founding bylaws', edition: 'Read bylaws', source: 'Read founding draft 4', dateLabel: 'Ratified',
    reference: 'Written founder approval, December 13, 2026, approving Fractal Synapse Bylaws Draft 4.' },
  { title: 'Voting policy', edition: 'Read voting policy', source: 'Read exact configuration', dateLabel: 'Approved',
    reference: 'Written founder approval, December 13, 2026, approving Teamseed Voting Configuration 6.' },
] as const;

function governingRecord(record: typeof records[number]) {
  return `<section class="receipt-card governing-record">
    <div class="card-heading"><h2>${record.title}</h2><span class="version">v1</span></div>
    <p class="record-date">${record.dateLabel} <time datetime="2026-12-13">Dec 13, 2026</time></p>
    <div class="record-links"><a href="#edition">${record.edition}</a><a href="#source">${record.source}</a></div>
    <details class="approval"><summary>Approval reference <span class="chevron" aria-hidden="true"></span></summary>
      <p>${record.reference}</p></details>
  </section>`;
}

function purposeAndObjectives() {
  const links = objectives.map((title, index) => `<li><a href="#objective-${index + 1}">${title}</a></li>`).join('');
  return `<div class="purpose-stack">
    <section class="receipt-card purpose-card">
      <h2>Purpose</h2>
      <div class="purpose-markdown">${renderBookMarkdown(purpose, 'founding-purpose-').html}</div>
    </section>
    <section class="receipt-card objectives-card">
      <h2>Objectives</h2><ul class="record-list">${links}</ul>
    </section>
  </div>`;
}

function receipt(logo: string, styles: string) {
  return `<!doctype html>
  <html lang="en"><meta charset="utf-8"><title>Founding receipt · ${organization}</title><style>${styles}</style>
  <body>
    <header class="top receipt-top">
      <div class="receipt-masthead">
        <a href="#setup" class="receipt-brand"><img src="${logo}" width="28" height="28" alt=""><span>${organization}</span></a>
        <span class="setup-label">Setup</span>
      </div>
    </header>
    <main class="receipt">
      <header id="setup" class="receipt-intro">
        <div class="intro-copy">
          <div class="title-row"><h1>Founding receipt</h1>
            <button type="button" class="help" aria-label="Help: Use the founding receipt" command="show-modal" commandfor="receipt-help">?</button>
          </div>
          <p>Your cooperative is ready. The bylaws and voting policy are in force.</p>
        </div>
        <dl class="receipt-meta">
          <div><dt>Recorded by</dt><dd>Local Administrator</dd></div>
          <div><dt>Effective</dt><dd><time datetime="2026-12-13T05:37:00Z">Dec 13, 2026 at 12:37 a.m. ET</time></dd></div>
        </dl>
        <div class="next-actions">
          <a class="button primary" href="/work/admin/memberships">Manage people &amp; memberships <span aria-hidden="true">→</span></a>
          <a href="/work/admin/memberships?view=invitations&amp;new=1">Invite a member</a>
          <a href="/work">Open workspace</a>
        </div>
      </header>
      <div class="record-grid">${records.map(governingRecord).join('')}</div>
      <div class="inputs-grid">
        ${purposeAndObjectives()}
        <section class="receipt-card chambers-card">
          <header class="card-heading">
            <h2>Chambers</h2><a href="/work/admin/chambers">Manage chamber admissions</a>
          </header>
          <div class="chambers">${chambers.map(chamberPanel).join('')}</div>
        </section>
      </div>
    </main>
    <dialog id="receipt-help" aria-labelledby="help-title">
      <h2 id="help-title">Use the founding receipt</h2>
      <p>Open the governing records or review the bylaw sections linked to each chamber at setup. Use People &amp; memberships to start an admission or send an invitation.</p>
      <form method="dialog"><button class="button outline">Close</button></form>
    </dialog>
  </body></html>`;
}

const asset = async (path: string, type: string) => `data:${type};base64,` + await readFile(new URL(path, import.meta.url), 'base64');
const [shared, local, geist, space, logo] = await Promise.all([
  readFile(new URL('../people-memberships-mockups/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('./styles.css', import.meta.url), 'utf8'),
  asset('../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', 'font/woff2'),
  asset('../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2', 'font/woff2'),
  asset('../../packages/ui/src/assets/teamseed-logo.png', 'image/png'),
]);
const fonts = `@font-face{font-family:Geist;src:url('${geist}');font-weight:100 900;}
  @font-face{font-family:"Space Grotesk";src:url('${space}');font-weight:300 700;}`;
const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  for (const [width, height, suffix] of [[1440, 868, 'desktop'], [390, 854, 'mobile']] as const) {
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York',
    });
    await page.setContent(receipt(logo, fonts + shared + local));
    await page.evaluate(() => document.fonts.ready);
    const save = async (state: string) => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await page.screenshot({ path: new URL(`${state}-${suffix}.png`, output).pathname, fullPage: true, animations: 'disabled' });
    };
    assert.equal(await page.getByRole('link', { name: 'Manage people & memberships' }).getAttribute('href'), '/work/admin/memberships');
    assert.equal(await page.locator('.chambers > details[open]').count(), 0);
    assert.equal(await page.getByRole('heading', { name: 'Purpose', exact: true }).count(), 1);
    assert.match(await page.locator('.purpose-markdown p').innerText(), /Fractal Synapse is building/);
    assert.equal(await page.getByRole('link', { name: 'Read purpose' }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: 'Objectives', exact: true }).count(), 1);
    assert.equal(await page.locator('.objectives-card').getByRole('link').count(), 3);
    await save('receipt');

    const customer = page.locator('summary').filter({ hasText: 'Customers' });
    await customer.focus();
    await customer.press('Enter');
    assert.equal(await page.locator('.chambers > details[open]').count(), 1);
    const articles = page.locator('.chamber[open] .article');
    assert.equal(await articles.count(), 6);
    assert.equal(await articles.locator('a:visible').count(), 0);
    await customer.blur();
    await page.evaluate(() => window.scrollTo(0, 0));
    await save('chamber-articles');

    const article = articles.locator('summary').filter({ hasText: /^Article II ·/ });
    await article.press('Enter');
    assert.equal(await page.getByRole('link', { name: '§2.3 Customer patrons' }).getAttribute('href'), '#section-2.3');
    assert.equal(await articles.locator('a:visible').count(), 5);
    await article.blur();
    await page.evaluate(() => window.scrollTo(0, 0));
    await save('article-expanded');

    const employee = page.locator('summary').filter({ hasText: 'Employees' });
    await employee.click();
    assert.equal(await page.locator('.chambers > details[open]').count(), 2);
    await customer.focus();
    await customer.press('Enter');
    assert.equal(await page.locator('.chambers > details[open]').count(), 1);
    assert.equal(await customer.evaluate(el => el === document.activeElement), true);

    const approval = page.locator('.approval summary').first();
    await approval.click();
    assert.equal(await page.getByText(records[0].reference, { exact: true }).isVisible(), true);
    await approval.click();
    assert.equal(await page.getByText(records[0].reference, { exact: true }).isVisible(), false);

    await page.getByRole('button', { name: 'Help: Use the founding receipt' }).click();
    assert.equal(await page.getByRole('dialog', { name: 'Use the founding receipt' }).isVisible(), true);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    assert.equal(await page.getByRole('dialog').isVisible(), false);
    await page.close();
  }
} finally {
  await browser.close();
}
