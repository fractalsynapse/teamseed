import { sql as fixture } from '../db.mts';
import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { capturePublicReaders, publicReader, publicUnavailable } from './reader.mts';
import { pinReaderFixture, withEarlierOwnershipEdition, withSupportingBooks } from './reader-fixtures.mts';
import { catalogGoals } from './catalog-goals.mts';
import { websiteVisualOrigin } from '../session.mts';

const phase = process.argv[2];
const project = process.env.TEAMSEED_AUDIT_PROJECT;
expect(project).toMatch(/^teamseed-audit-\d+$/);
expect(project).toBe(process.env.TEAMSEED_ACCEPTANCE_PROJECT);
expect(project).toBe(process.env.COMPOSE_PROJECT_NAME);
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const publicOrigin = websiteVisualOrigin() ?? origin;
const browser = await chromium.launch();
const timeline = 'supplier-onboarding';
const ownershipSlug = 'individual-ownership';
const ownershipVersion = 'ver_individual_ownership_1';
const prior = 'ver_supplier_onboarding_3';
const recent = 'ver_supplier_onboarding_4';
const series = `/record/${timeline}`;
const decisionSlug = 'supplier-onboarding-v4-decision';
const decision = `/record/${decisionSlug}`;
const appeal = 'Withdraw for the visitor citation workflow acceptance.';

const heading = (page, text) => expect(page.getByRole('heading', {name: text, exact: true})).toBeVisible();
const captureCurrent = (state, path, check) => capturePublicReaders(state, [publicReader(state, path, check)]);
const editionStatus = (page, title) => expect(page.getByText(title, {exact: true})).toBeVisible();
const editionLink = (page, title, href) => expect(page.getByRole('link', {name: title, exact: true})).toHaveAttribute('href', href);
const readPublished = async (page, slug, params) => {
  const response = await page.request.get(`${origin}/api/v1/public/records/${slug}`, { params });
  expect(response.status()).toBe(200);
  return response.json();
};

async function checkCurrentBook(page, slug) {
  const book = await readPublished(page, slug);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(book.title);
  await expect(main.locator('time')).toHaveAttribute('datetime', book.publishedAt);
  await heading(page, 'Cite this edition');
  await editionStatus(page, `Edition ${book.editionNumber}`);
  await expect(main.getByRole('button', { name: 'Copy citation' })).toBeVisible();
  await editionLink(page, 'Read exact edition', book.editionPath);
  const exact = await readPublished(page, slug, { versionId: book.versionId });
  expect(exact).toMatchObject({
    slug, versionId: book.versionId, editionNumber: book.editionNumber,
    editionPath: book.editionPath, publishedAt: book.publishedAt, bodyMarkdown: book.bodyMarkdown,
  });
  for (const related of [book.ogsm?.parent, ...(book.ogsm?.children ?? [])].filter(Boolean)) {
    await expect(main.getByRole('complementary').getByRole('link', { name: related.title, exact: true }))
      .toHaveAttribute('href', related.path);
  }
  if (book.successCriterion) {
    const criterion = main.locator('#book-success-criterion');
    await expect(criterion.getByRole('heading', { name: 'Success criterion' })).toBeVisible();
    await expect(criterion).toContainText(book.successCriterion);
  }
}

async function checkPublicDecision(page) {
  const record = await readPublished(page, decisionSlug);
  expect(record.editionNumber).toBeNull();
  const main = page.getByRole('main');
  await expect(main.locator('time')).toHaveAttribute('datetime', record.publishedAt);
  await expect(main.locator('article')).toContainText('adopted Supplier onboarding version 4 on December 15, 2026');
  const citation = main.getByRole('region', { name: 'Cite this decision' });
  await expect(citation).toContainText('Published December 18, 2026');
  await expect(citation).not.toContainText('December 15, 2026');
}
try {
  const operator = await browser.newPage({ baseURL: origin });
  await signIn(operator, '/work/account', 'operator');
  const csrf = await operator.locator('input[name="csrf"]').inputValue();
  const post = async (path, data, status) => {
    const response = await operator.request.post(path, {data, headers:{'X-CSRF-Token':csrf, 'Idempotency-Key':randomUUID()}});
    const payload = await response.json();
    expect(response.status(), `${path} ${JSON.stringify(payload)}`).toBe(status);
    return payload;
  };
  const publish = async (source, slug) => {
    const candidate = await post('/api/v1/publication-previews',{source,slug},201);
    expect(candidate.canPublish).toBe(true);
    return post(`/api/v1/publication-previews/${candidate.id}/publish`,{digest:candidate.digest},201);
  };
  const document = async (documentId, versionId, slug) => {
    const exists = fixture(`SELECT id FROM publications WHERE slug='${slug}' AND version_id='${versionId}';`).trim();
    if (!exists) await publish({kind:'document',documentId,versionId},slug);
  };
  const withdraw = async (slug, versionId) => {
    const id = fixture(`SELECT id FROM publications WHERE slug='${slug}' AND version_id='${versionId}';`).trim();
    expect(id).toMatch(/^publication_[0-9a-z-]+$/);
    return post(`/api/v1/publications/${id}/withdraw`,{versionId,reason:appeal},200);
  };
  if (phase === 'current') {
    fixture("UPDATE publications SET withdrawn_at=NULL WHERE slug='bylaws' AND version_id='ver_fractal_synapse_bylaws_1'");
    pinReaderFixture('bylaws');
    pinReaderFixture('v4');
    const [goalSlug, goalTitle] = catalogGoals[0];
    const goalSource = 'doc_reader_self_hosted_deployments';
    const goalVersion = 'ver_reader_self_hosted_deployments_1';
    fixture(`BEGIN;
      INSERT INTO documents (id,workspace_id,document_type,title,visibility)
      SELECT '${goalSource}',workspace_id,document_type,'${goalTitle}',visibility
      FROM documents WHERE id='doc_improve_supplier_participation';
      INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content)
      SELECT '${goalVersion}','${goalSource}',1,NULL,author_id,created_at,
        jsonb_build_object('title','${goalTitle}',
          'summary','Help pilot teams demonstrate that they can deploy software on infrastructure they control.',
          'bodyMarkdown',E'## Track progress\n\nCount verified deployments against the 15 teams in the pilot. Keep each team in the denominator for the full pilot.',
          'successCriterion','By June 30, 2027, 12 of 15 pilot teams complete and verify a deployment in their own infrastructure account.',
          'links','[]'::jsonb,'measureTargets','[]'::jsonb)
      FROM document_editions WHERE id='ver_improve_supplier_participation_1';
      WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${goalSource}','${goalVersion}','decision_reader_self_hosted',now()-interval '1 day')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
      COMMIT;`);
    await document(goalSource, goalVersion, goalSlug);
    pinReaderFixture('goal');
    pinReaderFixture('strategy');
    fixture(`UPDATE publications SET payload = payload || jsonb_build_object('parent',
        jsonb_build_object('kind','document','id','ver_individual_ownership_1','versionId','ver_individual_ownership_1'))
        WHERE slug='${goalSlug}' AND version_id='${goalVersion}';
      UPDATE publications SET payload = payload || jsonb_build_object('parent',
        jsonb_build_object('kind','document','id','${goalSource}','versionId','${goalVersion}'))
        WHERE slug='guided-self-hosted-deployment' AND version_id='ver_self_hosted_deployment_1';`);

    const books = ['accessible-ai','environment-and-communities','individual-ownership','purpose','bylaws','guided-self-hosted-deployment',goalSlug];
    const goal = { kind: 'document', id: goalSource, versionId: goalVersion };
    await withSupportingBooks(goal, () => capturePublicReaders('current-books', books.map((slug) =>
      publicReader(slug, `/record/${slug}`, (page) => checkCurrentBook(page, slug)))));
    await captureCurrent('published-v4',series,async (page) => {
      await editionStatus(page,'Edition 4');
      await editionLink(page,'Read earlier edition 3',`${series}/versions/${prior}`);
      await expect(page.getByRole('main')).toContainText('10 business days');
      await heading(page,'Related governance documents');
    });
    await publish({kind:'decision',decisionId:'decision_publication_fixture'}, decisionSlug);
    pinReaderFixture('decision');
    await captureCurrent('published-decision',decision,async (page) => {
      await heading(page,'Adopted strategy');
      await expect(page.locator(`a[href="${series}/versions/${recent}"]`)).toContainText('Edition 4');
      await checkPublicDecision(page);
    });
    const withdrawn = await withdraw(timeline,recent);
    await captureCurrent('decision-after-withdrawal',decision,async (page) => {
      await checkPublicDecision(page);
      await expect(page.locator(`a[href="${series}/versions/${recent}"]`)).toHaveCount(0);
    });
    // Leave the adopted edition available for the next page's exact-edition transitions.
    expect(withdrawn.id).toMatch(/^publication_[0-9a-f-]+$/);
    fixture(`BEGIN;
      UPDATE publications SET withdrawn_at=NULL WHERE id='${withdrawn.id}';
      DELETE FROM publication_audit WHERE publication_id='${withdrawn.id}' AND operation='withdrawn';
      COMMIT;`);
  } else if (phase === 'exact') {
    const earlierPath = `${series}/versions/${prior}`;
    const recentPath = `${series}/versions/${recent}`;
    const exactPage = { slug: 'public-version' };
    await withEarlierOwnershipEdition(() => capturePublicReaders('historical-objective', [
      publicReader('individual-ownership-exact', `/record/${ownershipSlug}/versions/${ownershipVersion}`, async (page) => {
        const saved = await readPublished(page, ownershipSlug, { versionId: ownershipVersion });
        const current = await readPublished(page, ownershipSlug);
        expect(saved).toMatchObject({
          title: 'Individual ownership', versionId: ownershipVersion, editionNumber: 1, publishedAt: '2026-10-06T16:00:00.000Z',
        });
        expect(current.editionNumber).toBe(2);
        expect(saved.bodyMarkdown).not.toBe(current.bodyMarkdown);
        await heading(page, saved.title);
        await expect(page.getByRole('main').locator('time')).toHaveAttribute('datetime', saved.publishedAt);
        await expect(page.getByRole('main')).not.toContainText('Sample publication for review');
        await heading(page, 'Cite this edition');
        await editionStatus(page, 'Earlier published edition');
        await editionStatus(page, 'Edition 1');
        await editionLink(page, 'Read current edition', `/record/${ownershipSlug}`);
        await expect(page.getByRole('heading', { name: 'Supporting goals' })).toHaveCount(0);
      }),
    ], exactPage));

    // In the supplier read-and-cite artwork, the decision is not independently published.
    const unpublishedDecision = fixture(`WITH hidden AS (
      UPDATE publications SET withdrawn_at=now()
      WHERE slug='supplier-onboarding-v4-decision' AND withdrawn_at IS NULL RETURNING id
    ) SELECT id FROM hidden;`);
    expect(unpublishedDecision).toMatch(/^publication_[0-9a-f-]+$/);
    try {
      await capturePublicReaders('available-supplier-editions', [{
        ...publicReader('earlier-v3', earlierPath, async (page) => {
          const book = await readPublished(page, timeline, { versionId: prior });
          expect(book).toMatchObject({ versionId: prior, editionNumber: 3, editionPath: earlierPath });
          await editionStatus(page, 'Earlier published edition');
          await editionStatus(page, 'Edition 3');
          await editionLink(page, 'Read current publication · Edition 4', series);
          await expect(page.getByRole('main')).toContainText('15 business days');
        }),
        async after(page) {
          const contents = page.getByRole('navigation', { name: 'Contents', exact: true });
          if (!await contents.isVisible()) await page.locator('details[data-book-contents] summary').click();
          await contents.getByRole('link', { name: 'Onboarding commitment' }).click();
          await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
          await page.getByRole('button', { name: 'Copy citation' }).click();
          await expect(page.getByText('Citation copied.', { exact: true })).toBeVisible();
          expect(await page.evaluate(() => navigator.clipboard.readText()))
            .toBe(new URL(`${earlierPath}#onboarding-commitment`, publicOrigin).href);
          await page.getByRole('link', { name: 'Read current publication · Edition 4', exact: true }).click();
          await expect(page).toHaveURL(new URL(series, publicOrigin).href);
          await editionStatus(page, 'Edition 4');
        },
      }, publicReader('current-v4-exact', recentPath, async (page) => {
        const book = await readPublished(page, timeline, { versionId: recent });
        expect(book).toMatchObject({ versionId: recent, editionNumber: 4, editionPath: recentPath });
        await editionStatus(page, 'Current publication');
        await editionStatus(page, 'Edition 4');
        await heading(page, 'Cite this edition');
        await expect(page.getByRole('heading', { name: 'Other editions' })).toHaveCount(0);
        await expect(page.getByRole('main')).toContainText('10 business days');
      })], exactPage);

      await withdraw(timeline, recent);
      await capturePublicReaders('surviving-supplier-citation', [
        publicReader('earlier-link-after-withdrawal', earlierPath, async (page) => {
          await editionStatus(page, 'Earlier published edition');
          await heading(page, 'Cite this edition');
          await expect(page.getByRole('link', { name: /Read current publication/ })).toHaveCount(0);
          await expect(page.getByRole('main')).toContainText('15 business days');
        }),
      ], exactPage);
      await capturePublicReaders('withdrawn-supplier-citation', [{
        ...publicUnavailable('withdrawn-link', recentPath),
        async after(page) {
          const withdrawn = await page.request.get(`${origin}/api/v1/public/records/${timeline}?versionId=${recent}`);
          expect(withdrawn.status()).toBe(404);
          expect(await withdrawn.text()).not.toContain('10 business days');
          const earlier = await readPublished(page, timeline, { versionId: prior });
          expect(earlier).toMatchObject({ versionId: prior, editionNumber: 3, editionPath: earlierPath });
        },
      }], {
        ...exactPage, desktop: [1440, 900], mobileHeight: 820, partialRaster: !websiteVisualOrigin(),
      });
    } finally {
      fixture(`UPDATE publications SET withdrawn_at=NULL WHERE id='${unpublishedDecision}';`);
    }
  } else {
    throw new Error(`Unknown verification phase ${phase}`);
  }
} finally {
  await browser.close();
}
