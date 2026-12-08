import { sql as fixture } from '../db.mjs';
import { artifacts } from '../session.mjs';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { verifyCopiedCitation } from '../scenarios/screen.mjs';
import { capturePublication, navigate as visitPublications, publicationBrowser, publisherView } from './publication-browser.mjs';
import { clearPublicationRecords, decisionId, documentId, pinNotices, slug, stageSupplierAdoption, version3, version4 } from './supplier-publication-fixture.mjs';
import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { signIn } from '../../acceptance/browser/sign-in.ts';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
expect(project).toMatch(/^teamseed-audit-\d+$/);
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const root = '/work/admin/publications';
const oldLink = `/record/${slug}/versions/${version3}`;
const newLink = `/record/${slug}/versions/${version4}`;
const browser = await publicationBrowser();
const beforeEffective = '2026-12-18T13:50:00.000Z';
const reviewing = '2026-12-18T14:45:00.000Z';
const publishedAt = '2026-12-18T15:00:00.000Z';
const output = new URL('preview-approved-014/', artifacts('publication/'));
const views = [];
const facts = [];
await mkdir(output, { recursive: true });

const previewArt = 'docs/mockups/work/admin/publications/previews/preview_supplier_onboarding_v4';
const references = {
  ready: [previewArt,'index'], waiting: [previewArt,'waiting'], published: [previewArt,'published'],
  expired: [previewArt,'preview-expired'], changed: [previewArt,'preview-changed'],
  renewed: [previewArt+'_renewed','preview-renewed'], 'updated-projection': [previewArt+'_renewed','preview-updated-projection'],
  decision: [previewArt+'_decision','decision-preview'],
};
function capture(state, context) {
  const [folder,name] = references[state];
  return capturePublication({state, context, browser, output, facts, reference: width =>
    `${folder}/${width===1440?name:name==='index'?'mobile':name+'-mobile'}.png`});
}
const navigate = path => visitPublications(path, views);
const visiting = page => page.getByRole('region',{name:'What visitors will read'});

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
  const bylawsSource = { documentId: 'doc_fractal_synapse_bylaws', versionId: 'ver_fractal_synapse_bylaws_1' };
  const bylaws = await withReferenceTime('2026-11-04T17:00:00.000Z', async () =>
    publish(await preview(bylawsSource.documentId, bylawsSource.versionId, 'bylaws')));
  const oldPreview=await withReferenceTime('2026-11-10T17:00:00.000Z',async()=>{
    const previous=await preview(documentId,version3,slug);
    await publish(previous);
    return previous;
  });
  stageSupplierAdoption();
  pinNotices();
  fixture(`
    BEGIN;
    UPDATE governance_editions e SET content = jsonb_set(
      jsonb_set(content, '{summary}', '"How we review supplier applications, keep applicants informed, and measure review time."'),
      '{bodyMarkdown}', to_jsonb($body$## Scope

The member admission bylaw governs admission decisions.

## Onboarding commitment

Review complete supplier applications within 10 business days. Give each applicant a named point of contact and show their current application status.

## Applicant contact

Applicants can contact the onboarding team for help with a pending application.

## Application follow-up

Confirm receipt within two business days. If information is missing, send one list of requirements. The review period starts when the required information is received.

## Review ownership and escalation

Operations assigns a reviewer and a backup for each complete application. If a review is at risk of missing its target, the reviewer escalates it to the Operations lead and updates the applicant.

## Measurement and reporting

Report application review time and the share of reviews that meet the target each month. Keep the target that applied on the date of each observation.

## Record handling

Keep application materials with the review record and restrict access to authorized participants.$body$::text))
    WHERE e.id = '${version4}';
    UPDATE governance_editions SET content = jsonb_set(content, '{links}', COALESCE(content->'links', '[]') ||
      '[{"relation":"governed_by","target":{"type":"document","id":"doc_fractal_synapse_bylaws","versionId":"ver_fractal_synapse_bylaws_1"}}]'::jsonb)
    WHERE id='${version4}';
    COMMIT;
  `);

  const path = ({id}) => `${root}/previews/${id}`;
  const newPreview = () => preview(documentId,version4,slug);
  await withReferenceTime(beforeEffective, async () => {
    const waiting = await newPreview();
    expect(waiting.canPublish).toBe(false);
    await navigate(path(waiting));
    for (const {page} of views) {
      await expect(page.getByRole('heading',{name:/Publication opens/})).toBeVisible();
      await expect(page.getByRole('button',{name:'Publish edition'})).toBeDisabled();
      await expect(page.getByText('Waiting for effective date',{exact:true})).toBeVisible();
      await expect(page.getByRole('region',{name:'What visitors will read'})).toContainText('Application follow-up');
    }
    await capture('waiting',views);
    await withReferenceTime('2026-12-18T14:05:00.000Z', async () => {
      await navigate(path(waiting));
      await expect(operator.getByRole('link',{name:'Create fresh preview'})).toBeVisible();
    });
  });
  const ready = await newPreview();
  expect(ready.canPublish).toBe(true);
  await navigate(path(ready));
  for (const {page} of views) {
    await expect(page.getByRole('region',{name:'Ready to publish'})).toContainText(`Version ${ready.edition.editionNumber} is in force.`);
    await expect(page.getByRole('region',{name:'Related governance documents'})).toContainText('Fractal Synapse bylaws');
  }
  await capture('ready',views);

  const expired = await withReferenceTime('2026-12-18T14:10:00.000Z', newPreview);
  expect(expired.id).toMatch(/^preview_[0-9a-f-]+$/);
  expect(expired.expiresAt).toBe('2026-12-18T14:40:00.000Z');
  const expiredRead = await operator.request.get('/api/v1/publication-previews/' + expired.id);
  expect(expiredRead.status()).toBe(410);
  expect(await expiredRead.json()).toMatchObject({source:ready.source,slug,editionPath:newLink});
  for (const {page} of views) {
    expect((await page.goto(path(expired))).status()).toBe(410);
    await expect(page.getByRole('heading',{name:'This preview expired'})).toBeVisible();
    await expect(page.getByText('Review again',{exact:true})).toBeVisible();
    await expect(page.getByRole('region',{name:'What visitors will read'})).toHaveCount(0);
    await expect(page.getByRole('region',{name:'Preview source'})).toContainText(newLink);
  }
  await capture('expired',views);
  for (const {page} of views) {
    await page.getByRole('link',{name:'Create fresh preview'}).click();
    await expect(page.getByRole('textbox',{name:'Public address suffix'})).toHaveValue(slug);
    await page.getByRole('button',{name:'Create preview'}).click();
    await expect(page.getByRole('heading',{name:'Fresh preview ready'})).toBeVisible();
    await expect(page.getByText('Review deadline',{exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Recorded Dec 15, 2026'})).toHaveAttribute('href',sitePath('decision',{decisionId}));
  }
  await capture('renewed',views);

  await write(`/api/v1/publications/${bylaws.id}/withdraw`,{versionId:'ver_fractal_synapse_bylaws_1',reason:'The public relationship changed after review.'},200);
  await navigate(path(ready));
  for (const {page} of views) {
    const rejected = page.waitForResponse((response) => response.url().endsWith('/publish') && response.status() === 409);
    await page.getByRole('button',{name:'Publish edition'}).click();
    expect((await (await rejected).json()).details.publicationReviewReason).toBe('projection_changed');
    await expect(page.getByRole('heading',{name:'Public content changed since review'})).toBeVisible();
    await expect(page.getByText('Review again',{exact:true})).toBeVisible();
    await expect(page.getByRole('region',{name:'What visitors will read'})).toHaveCount(0);
  }
  await capture('changed',views);

  for (const {page} of views) {
    await page.getByRole('link',{name:'Create fresh preview'}).click();
    await page.getByRole('button',{name:'Create preview'}).click();
    await expect(page.getByRole('heading',{name:'Fresh preview ready'})).toBeVisible();
    await expect(page.getByText(/Public links refreshed/)).toBeVisible();
    await expect(page.getByRole('link',{name:'Fractal Synapse bylaws'})).toHaveCount(0);
  }
  await capture('updated-projection',views);
  const activePreview = new URL(operator.url()).pathname;
  await withReferenceTime(publishedAt, async () => {
    await operator.getByRole('button',{name:'Publish edition'}).click();
    await expect(operator.getByRole('region',{name:'Publication confirmed'})).toBeVisible();
    pinNotices();
    await navigate(activePreview);
    for (const {page} of views) {
      await expect(page.getByRole('region',{name:'Publication confirmed'}).getByText(`Edition ${ready.edition.editionNumber} published`,{exact:true})).toBeVisible();
      await expect(page.getByRole('link',{name:'Open public edition'})).toHaveAttribute('href',newLink);
      await expect(page.getByRole('button',{name:'Copy public link'})).toBeVisible();
    }
    await capture('published',views);
    for (const {page} of views) {
      await expect(visiting(page).getByText('Current publication',{exact:true})).toBeVisible();
      await expect(visiting(page).getByRole('link',{name:'Fractal Synapse bylaws'})).toHaveCount(0);
    }
    await verifyCopiedCitation(operator, operator.getByRole('region',{name:'Publication confirmed'}), new URL(newLink,origin).href, {
      label:'Copy public link', confirmation:'Public link copied.'
    });
    const oldState=await operator.request.get('/api/v1/publication-previews/'+oldPreview.id);
    expect(oldState.status()).toBe(410);
    const list=await (await operator.request.get('/api/v1/publications')).json();
    expect(list.items.find(({edition})=>edition.editionPath===oldLink)).toMatchObject({publicSeriesState:'earlier'});
    const decision = await write('/api/v1/publication-previews',
      {source:{kind:'decision',decisionId},slug:'supplier-onboarding-v4-decision'},201);
    expect(decision.canPublish).toBe(true);
    expect(decision.sourceDetails).toMatchObject({decisionRecordedAt:'2026-12-15T16:00:00.000Z',
      adoptedPublicEdition:{path:newLink,documentType:'strategy',editionNumber:ready.edition.editionNumber}});
    await navigate(path(decision));
    for (const {page} of views) {
      await expect(page.getByRole('heading',{name:'Ready to publish decision'})).toBeVisible();
      await expect(page.getByRole('button',{name:'Publish decision'})).toBeEnabled();
      await expect(page.getByRole('region',{name:'Adopted edition'}).getByRole('link',{name:'Supplier onboarding'})).toHaveAttribute('href',newLink);
      await expect(page.getByText('Decision recorded',{exact:true})).toBeVisible();
      await expect(page.getByText('Dec 15, 2026 at 11:00 a.m. ET',{exact:true})).toHaveCount(2);
      await expect(page.getByRole('region',{name:'Adopted edition'})).toContainText(`Strategy · Edition ${ready.edition.editionNumber}`);
      await expect(page.getByRole('heading',{name:'Effective date',exact:true})).toBeVisible();
    }
    await capture('decision',views);
    const visitor = await browser.newPage({baseURL:origin});
    expect((await visitor.request.get(path(decision),{maxRedirects:0})).status()).toBe(302);
    expect((await visitor.request.get(newLink)).status()).toBe(200);
    expect((await visitor.request.get(oldLink)).status()).toBe(200);
    const employee = await browser.newPage({baseURL:origin});
    await signIn(employee,'/work/account','employee');
    expect((await employee.goto(path(decision))).status()).toBe(404);
    fixture(`INSERT INTO authority_grants (id,workspace_id,participant_id,capabilities,issued_by,reason)
      SELECT 'audit_preview_preview_only',workspace_id,'employee-author',ARRAY['publication:manage'],'governance-operator','Isolated preview-owner check'
      FROM governance_books WHERE id='${documentId}';`);
    expect((await employee.goto(path(decision))).status()).toBe(404);
    expect((await employee.request.get('/api/v1/publication-previews/'+decision.id)).status()).toBe(404);
    facts.push({role:'different publisher',state:'cannot read another reviewer’s preview'});
    const winner=await (await operator.request.get('/api/v1/publication-previews/'+activePreview.split('/').at(-1))).json();
    expect(winner.publicSeriesState).toBe('current');
    await write(`/api/v1/publications/${winner.publication.id}/withdraw`,{versionId:version4,reason:'Exercise withdrawn public relationships.'},200);
    const lost=await (await operator.request.get('/api/v1/publication-previews/'+decision.id)).json();
    expect(lost.sourceDetails.adoptedPublicEdition).toBeUndefined();
    await navigate(path(decision));
    for (const {page} of views) await expect(page.getByRole('region',{name:'Adopted edition'})).toHaveCount(0);
    const withdrawn=await (await operator.request.get('/api/v1/publication-previews/'+winner.id)).json();
    expect(withdrawn).toMatchObject({canPublish:false,publication:null});
    expect(withdrawn.publicSeriesState).toBeUndefined();
    expect((await visitor.request.get(newLink)).status()).toBe(404);
    console.log('Verified published and expired previews, exact decision evidence, withdrawal, and two denied publisher roles.');
  });
}

try {
  await withProfileNames({'governance-operator':'Jordan Rivera'}, () => withReferenceTime(reviewing, run));
} finally {
  await browser.close();
  await writeFile(new URL('verified.json',output),JSON.stringify(facts,null,2));
}
