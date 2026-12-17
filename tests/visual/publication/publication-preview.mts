import { sql as fixture } from '../db.mts';
import { artifacts, websiteVisualOrigin } from '../session.mts';
import { chromium, devices, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { captureBeforeSupplierPublication } from './reader.mts';
import { pinReaderFixture } from './reader-fixtures.mts';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
expect(project).toMatch(/^teamseed-audit-\d+$/);
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const root = '/work/admin/publications';
const documentId = 'doc_supplier_onboarding';
const version3 = 'ver_supplier_onboarding_3';
const version4 = 'ver_supplier_onboarding_4';
const slug = 'supplier-onboarding';
const publicOrigin = websiteVisualOrigin() ?? origin;
const oldLink = new URL(`/record/${slug}/versions/${version3}`, publicOrigin).href;
const editionPath = `/record/${slug}/versions/${version4}`;
const newLink = new URL(editionPath, publicOrigin).href;
const browser = await chromium.launch();
const output = new URL('preview-live/', artifacts('publication/'));
const views = [];
const facts = [];
await mkdir(output, { recursive: true });

async function capture(state, context, resume = true) {
  for (const {width, page} of context) {
    if (resume) await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: new URL(`${state}-${width}.png`, output).pathname, fullPage: true, animations: 'disabled' });
    facts.push({ state, width, location: new URL(page.url()).pathname + new URL(page.url()).search });
  }
}
async function navigate(path, contexts = views) {
  for (const {page} of contexts) expect((await page.goto(path)).status()).toBe(200);
}
try {
  for (const [width, model] of [[1440, 'Desktop Chrome'], [390, 'Pixel 7']]) {
    const {defaultBrowserType, ...device} = devices[model];
    const page = await browser.newPage({ ...device, viewport: {width,height: width===1440?868:844}, deviceScaleFactor: 1, baseURL: origin });
    await signIn(page, '/work/account', 'operator');
    views.push({ width, page });
  }
  const operator = views[0].page;
  const profileResponse = await operator.request.get('/api/v1/public/workspace');
  expect(profileResponse.status()).toBe(200);
  const profile = await profileResponse.json();
  const reviewedAddress = profile.publicReaderMode === 'external'
    ? new URL(editionPath, profile.publicRecordOrigin).href : editionPath;
  const csrf = await operator.locator('input[name="csrf"]').inputValue();
  const write = async (path,data,status) => {
    const response = await operator.request.post(path,{data, headers:{'X-CSRF-Token':csrf,'Idempotency-Key':randomUUID()}});
    const payload = await response.json();
    expect(response.status(),JSON.stringify(payload)).toBe(status);
    return payload;
  };
  const preview = (documentId,versionId,slug) => write('/api/v1/publication-previews',{source:{kind:'document', documentId,versionId},slug},201);
  const publish = (candidate) => write(`/api/v1/publication-previews/${candidate.id}/publish`,{digest:candidate.digest},201);
  const bylaws = {id: fixture("SELECT id FROM publications WHERE slug = 'bylaws' AND withdrawn_at IS NULL")};
  await publish(await preview(documentId, version3, slug));
  // The library fixture published this goal. In the supplier reader artwork, only the bylaws are public.
  fixture("UPDATE publications SET withdrawn_at=now() WHERE slug='supplier-goal-public-check' AND withdrawn_at IS NULL");
  pinReaderFixture('v3');
  await captureBeforeSupplierPublication();

  fixture(`
    BEGIN;
    INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content,review_visible,participant_visible)
    SELECT 'ver_supplier_onboarding_4',document_id,4,id,'employee-author',now()-interval '4 days',
      jsonb_set(content,'{bodyMarkdown}',to_jsonb(replace(content->>'bodyMarkdown','15 business days','10 business days'))),true,true
    FROM document_editions WHERE id='ver_supplier_onboarding_3';
    INSERT INTO proposals (id,workspace_id,document_id,base_version_id,candidate_version_id,title,rationale,state,created_by,ballot_id,decision_id)
    SELECT 'proposal_publication_fixture',workspace_id,id,'ver_supplier_onboarding_3','ver_supplier_onboarding_4',
      'Supplier onboarding revision','Audit fixture for the exact publication state.','decided','employee-author','ballot_publication_fixture','decision_publication_fixture'
    FROM documents WHERE id='doc_supplier_onboarding';
    INSERT INTO proposal_candidates (proposal_id,document_id,version_id,rationale,revision,actor_id)
    VALUES ('proposal_publication_fixture','doc_supplier_onboarding','ver_supplier_onboarding_4','Use the revised onboarding commitments.',1,'employee-author');
    INSERT INTO ballots (id,document_id,proposal_id,candidate_version_id,policy_version_id,opens_at,closes_at,terminal_state,mode,created_at,created_by,decision_id)
    VALUES ('ballot_publication_fixture','doc_supplier_onboarding','proposal_publication_fixture','ver_supplier_onboarding_4',
      'ver_cooperative_voting_policy_1',now()-interval '3 days',now()-interval '2 days','finalized','binding',
      now()-interval '3 days','governance-operator','decision_publication_fixture');
    INSERT INTO governance_decisions (id,ballot_id,outcome,class_tallies,decided_at,decided_by,effective_at,adopted_version_id)
    VALUES ('decision_publication_fixture','ballot_publication_fixture','adopted','[]',now()-interval '2 days',
      'governance-operator',now()+interval '1 day','ver_supplier_onboarding_4');
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('doc_supplier_onboarding','ver_supplier_onboarding_4','decision_publication_fixture',now()+interval '1 day')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    UPDATE document_editions e SET content = jsonb_set(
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
    WHERE e.id = 'ver_supplier_onboarding_4';
    UPDATE document_editions SET content = jsonb_set(content, '{links}', COALESCE(content->'links', '[]') ||
      '[{"relation":"governed_by","target":{"type":"document","id":"doc_fractal_synapse_bylaws","versionId":"ver_fractal_synapse_bylaws_1"}}]'::jsonb)
    WHERE id='ver_supplier_onboarding_4';
    COMMIT;
  `);

  const path = ({id}) => `${root}/previews/${id}`;
  const newPreview = () => preview(documentId,version4,slug);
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
  fixture(`UPDATE effective_editions SET effective_at=now()-interval '1 day' WHERE version_id='ver_supplier_onboarding_4';
    UPDATE governance_decisions SET effective_at=now()-interval '1 day' WHERE id='decision_publication_fixture';`);
  await navigate(path(waiting));
  await expect(operator.getByRole('link',{name:'Create fresh preview'})).toBeVisible();
  const ready = await newPreview();
  expect(ready.canPublish).toBe(true);
  await navigate(path(ready));
  for (const {page} of views) {
    await expect(page.getByRole('region',{name:'Ready to publish'})).toContainText('Version 4 is in force.');
    await expect(page.getByRole('region',{name:'Related governance documents'})).toContainText('Fractal Synapse bylaws');
  }
  await capture('ready',views);

  const expired = await newPreview();
  expect(expired.id).toMatch(/^preview_[0-9a-f-]+$/);
  fixture(`UPDATE publication_previews SET expires_at=now()-interval '1 minute',
    preview=jsonb_set(preview,'{expiresAt}',to_jsonb((now()-interval '1 minute')::text)) WHERE id='${expired.id}';`);
  for (const {page} of views) {
    expect((await page.goto(path(expired))).status()).toBe(410);
    await expect(page.getByRole('heading',{name:'This preview expired'})).toBeVisible();
    await expect(page.getByText('Review again',{exact:true})).toBeVisible();
    await expect(page.getByRole('region',{name:'What visitors will read'})).toHaveCount(0);
    await expect(page.getByRole('region',{name:'Preview source'}).getByText(reviewedAddress,{exact:true})).toBeVisible();
  }
  await capture('expired',views);
  for (const {page} of views) {
    await page.getByRole('link',{name:'Create fresh preview'}).click();
    await expect(page.getByRole('textbox',{name:'Public address suffix'})).toHaveValue(slug);
    await page.getByRole('button',{name:'Create preview'}).click();
    await expect(page.getByRole('heading',{name:'Fresh preview ready'})).toBeVisible();
    await expect(page.getByText('Review deadline',{exact:true})).toBeVisible();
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
  await operator.getByRole('button',{name:'Publish edition'}).click();
  await expect(operator.getByRole('region',{name:'Publication confirmed'})).toBeVisible();
  await navigate(activePreview);
  for (const {page} of views) {
    await expect(page.getByRole('region',{name:'Publication confirmed'}).getByText('Edition 4 published',{exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Open public edition'})).toHaveAttribute('href',reviewedAddress);
    await expect(page.getByRole('button',{name:'Copy public link'})).toBeVisible();
  }
  await capture('published',views);
  const decision = await write('/api/v1/publication-previews',
    {source:{kind:'decision',decisionId:'decision_publication_fixture'},slug:'supplier-onboarding-v4-decision'},201);
  expect(decision.canPublish).toBe(true);
  await navigate(path(decision));
  for (const {page} of views) {
    await expect(page.getByRole('heading',{name:'Ready to publish decision'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Publish decision'})).toBeEnabled();
    await expect(page.getByRole('region',{name:'Adopted edition'}).getByRole('link',{name:'Supplier onboarding · Strategy · Edition 4', exact:true}))
      .toHaveAttribute('href',reviewedAddress);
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
    SELECT 'fixture_preview_only',workspace_id,'employee-author',ARRAY['publication:manage'],'governance-operator','Isolated preview-owner check'
    FROM documents WHERE id='doc_supplier_onboarding';`);
  expect((await employee.goto(path(decision))).status()).toBe(404);
  expect((await employee.request.get('/api/v1/publication-previews/'+decision.id)).status()).toBe(404);
  facts.push({role:'different publisher',state:'cannot read another reviewer’s preview'});
} finally {
  try {
    fixture("DELETE FROM authority_grants WHERE id='fixture_preview_only';");
  } finally {
    await browser.close();
    await writeFile(new URL('verified.json',output),JSON.stringify(facts,null,2));
  }
}
