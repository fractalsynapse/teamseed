import { sql as fixture } from '../db.mjs';
import { artifacts } from '../session.mjs';
import { clearPublicationRecords, documentId, pinNotices, slug, stageSupplierAdoption, version3, version4 } from './supplier-publication-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { expect } from '@playwright/test';
import { capturePublication, navigate as visitPublications, publicationBrowser, publisherView } from './publication-browser.mjs';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { signIn } from '../../acceptance/browser/sign-in.ts';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
expect(project).toMatch(/^teamseed-audit-\d+$/);
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const root = '/work/admin/publications';
const versionPath = `${root.replace('admin/publications','knowledge')}/${documentId}/versions/${version4}`;
const publishedAt = '2026-12-18T15:00:00.000Z';
const withdrawnAt = '2026-12-19T16:00:00.000Z';
const oldLink = `/record/${slug}/versions/${version3}`;
const newLink = `/record/${slug}/versions/${version4}`;
const browser = await publicationBrowser();
const output = new URL('live-latest/', artifacts('publication/'));
const views = [];
const facts = [];
await mkdir(output, { recursive: true });

function capture(state, context) {
  function reference(width) {
    const name = state === 'default' ? width === 1440 ? 'index' : 'mobile' : state + (width === 390 ? '-mobile' : '');
    return `docs/mockups/work/admin/publications/${name}.png`;
  }
  return capturePublication({state, context, reference, browser, output, facts});
}

const navigate = path => visitPublications(path, views);
async function run() {
  for (const width of [1440,390]) views.push(await publisherView(browser, origin, width));
  const operator = views[0].page;
  const csrf = await operator.locator('input[name="csrf"]').inputValue();
  const write = async (path,data,status) => {
    const response = await operator.request.post(path,{data, headers:{'X-CSRF-Token':csrf,'Idempotency-Key':randomUUID()}});
    const payload = await response.json();
    expect(response.status(),JSON.stringify(payload)).toBe(status);
    return payload;
  };
  const preview = (documentId,versionId,slug) => write('/api/v1/publication-previews',{source:{kind:'document', documentId,versionId},slug},201);
  const publish = (candidate) => write(`/api/v1/publication-previews/${candidate.id}/publish`,{digest:candidate.digest},201);
  clearPublicationRecords();
  await withReferenceTime('2026-11-04T17:00:00.000Z', async () => {
    const bylaws = await publish(await preview('doc_fractal_synapse_bylaws', 'ver_fractal_synapse_bylaws_1', 'bylaws'));
    expect(bylaws.edition.publishedAt).toBe('2026-11-04T17:00:00.000Z');
  });
  const earlier = await withReferenceTime('2026-11-10T17:00:00.000Z', async () => publish(await preview(documentId, version3, slug)));
  expect(earlier.edition.publishedAt).toBe('2026-11-10T17:00:00.000Z');
  stageSupplierAdoption();
  pinNotices();

  await navigate(root);
  for (const {page} of views) {
    const queue = page.getByRole('region',{name:'Supplier onboarding v4 is ready for public review'});
    await expect(queue).toContainText('The current public edition is v3.');
    await expect(page.getByRole('link',{name:'Supplier onboarding · Edition 3',exact:true}).and(page.locator(`a[href="${oldLink}"]`))).toHaveAttribute('href',oldLink);
    await expect(page.getByRole('link',{name:'New preview'})).toBeVisible();
  }
  await capture('publication-queue', views);

  for (const {page} of views) {
    await page.getByRole('link',{name:'Preview public edition'}).click();
    await expect(page.getByRole('combobox',{name:'Exact source'}).locator('option:checked')).toHaveText('Supplier onboarding · Edition 4');
    await expect(page.getByRole('textbox',{name:'Public address suffix'})).toHaveValue(slug);
    await expect(page.getByRole('complementary')).toContainText(newLink);
  }
  await capture('select-document', views);

  for (const {page} of views) {
    await page.getByRole('combobox',{name:'Source type'}).selectOption('decision');
    await expect(page).toHaveURL(/source=decision$/);
    const exact = page.getByRole('combobox',{name:'Exact source'});
    const candidate = await exact.locator('option').filter({hasText:'Supplier onboarding v4 · Adoption decision'}).first().getAttribute('value');
    await exact.selectOption(candidate);
    await expect(exact.locator('option:checked')).toHaveText('Supplier onboarding v4 · Adoption decision');
    await expect(page.getByRole('textbox',{name:'Public address suffix'})).toHaveValue('supplier-onboarding-v4-decision');
    await expect(page.getByRole('complementary')).toContainText('/record/supplier-onboarding-v4-decision');
  }
  await capture('select-decision', views);

  const latest = await publish(await preview(documentId,version4,slug));
  expect(latest.edition.publishedAt).toBe(publishedAt);
  pinNotices();
  await navigate(root);
  for (const {page} of views) {
    await expect(page.getByRole('region',{name:'Published editions'}).getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('link',{name:'New preview'})).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Review withdrawal'})).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Supplier onboarding · Edition 4',exact:true}).and(page.locator(`a[href="${newLink}"]`))).toHaveAttribute('href',newLink);
  }
  await capture('default', views);

  for (const {page} of views) {
    await page.getByRole('link', { name:'← Administration', exact:true }).click();
    await page.getByRole('link', { name:'Manage publication records' }).click();
    await page.getByRole('listitem').filter({has:page.locator(`a[href="${newLink}"]`)}).getByRole('link',{name:'Manage record'}).click();
    await expect(page.getByRole('region',{name:'Publication records'}).getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('link',{name:'Review withdrawal'})).toHaveCount(1);
  }
  await capture('edition-management', views);

  for (const {page} of views) {
    await page.getByRole('link',{name:'Review withdrawal'}).click();
    const access = page.getByRole('region',{name:'Effect on access'});
    await expect(access.getByText(newLink,{exact:true})).toBeVisible();
    await expect(access.getByRole('link',{name:'Available by its exact link'})).toHaveAttribute('href',oldLink);
    await expect(access.getByRole('link',{name:'Version 4 in force'})).toHaveAttribute('href',versionPath);
    await expect(page.getByRole('button',{name:'Withdraw public edition'})).toBeDisabled();
    await page.getByRole('textbox',{name:'Reason recorded for withdrawal'}).fill('The publisher received authorization to remove this public edition pending a disclosure review.');
  }
  await capture('withdraw-edition', views);
  for (const {page,width} of views) {
    const columns = await page.locator('.withdraw-review').evaluate((panel) => getComputedStyle(panel).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(width===390?1:2);
  }

  await withReferenceTime(withdrawnAt, async () => {
    const completed = operator.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === `/api/v1/publications/${latest.id}/withdraw`);
    await operator.getByRole('button',{name:'Withdraw public edition'}).click();
    expect((await completed).status()).toBe(200);
    await expect(operator).toHaveURL(new RegExp(`withdrawn=${latest.id}$`));
    await navigate(`${root}?withdrawn=${latest.id}`);
    const listing = await (await operator.request.get('/api/v1/publications')).json();
    expect(listing.items.find(({ id }) => id === latest.id)).toMatchObject({ publicSeriesState: 'withdrawn', withdrawnAt });
  });
  for (const {page} of views) {
    await expect(page.getByRole('status')).toContainText('The book’s current public address is unavailable.');
    await expect(page.getByRole('status').locator('time')).toHaveAttribute('datetime',withdrawnAt);
    await expect(page.getByRole('status').locator('time')).toHaveText('Dec 19, 2026 at 16:00:00 UTC');
    await expect(page.getByRole('region',{name:'Publication records'})).toContainText('Exact link still available');
    await expect(page.getByRole('link',{name:'Open official edition v4'})).toHaveAttribute('href',versionPath);
  }
  await capture('edition-withdrawn', views);

  const visitor = await browser.newPage({baseURL:origin});
  expect((await visitor.request.get(root,{maxRedirects:0})).status()).toBe(302);
  expect((await visitor.request.get(`/record/${slug}`)).status()).toBe(404);
  expect((await visitor.request.get(newLink)).status()).toBe(404);
  expect((await visitor.request.get(oldLink)).status()).toBe(200);
  expect((await visitor.request.get(`/record/${slug}/versions/missing`)).status()).toBe(404);
  facts.push({role:'visitor', states:['authorization_redirect','current_unavailable','withdrawn_unavailable','earlier_exact_available']});

  const employee = await browser.newPage({baseURL:origin});
  await signIn(employee,'/work/account','employee');
  expect((await employee.goto(`${root}?record=${earlier.id}`)).status()).toBe(404);
  facts.push({role:'member',state:'management_unavailable'});
  fixture(`INSERT INTO authority_grants (id,workspace_id,participant_id,capabilities,issued_by,reason)
    SELECT 'audit_admin_preview_only',workspace_id,'employee-author',ARRAY['publication:manage'],'governance-operator','Isolated preview-only browser fixture'
    FROM governance_books WHERE id='${documentId}';`);
  expect((await employee.goto(`${root}?record=${earlier.id}`)).status()).toBe(200);
  await expect(employee.getByRole('link',{name:'New preview'})).toBeVisible();
  await expect(employee.getByRole('link',{name:'Review withdrawal'})).toHaveCount(0);
  expect((await employee.goto(`${root}?withdraw=${earlier.id}`)).status()).toBe(404);
  facts.push({role:'preview_only_publisher',states:['record_readable','review_withdrawal_unavailable','new_preview_available']});
}

try {
  await withProfileNames({'governance-operator':'Jordan Rivera'}, () => withReferenceTime(publishedAt, run));
} finally {
  await browser.close();
  await writeFile(new URL('verified.json',output),JSON.stringify(facts,null,2));
}
