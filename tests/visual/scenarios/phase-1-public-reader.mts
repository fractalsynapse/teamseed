import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { verify, verifyCopiedCitation } from './screen.mts';
import { requirePhaseOneCaptures, riverbendProfile } from './phase-1-references.mts';

if (!riverbendProfile) throw new Error('Run the public reader captures through the neutral single-stack audit.');
const slug = process.argv[2];
const references = 'docs/split-mockups/record';
const library = '/record';
const bylaws = '/record/riverbend-bylaws';
const exact = bylaws + '/versions/ver_riverbend_bylaws_1';
const title = 'Riverbend Cooperative bylaws';
const body = 'Members participate through the chambers established in the cooperative’s governing policy.';
const fixture = `
  INSERT INTO imported_public_editions (workspace_id, id, slug, payload, published_at)
  SELECT workspace_id, 'pub_visual_' || document_type, slug,
    jsonb_build_object('source', jsonb_build_object('kind', 'document', 'documentId', document_id, 'versionId', version_id),
      'targets', '[]'::jsonb, 'edition', jsonb_build_object('kind', 'document', 'documentType', document_type,
      'title', title, 'summary', summary, 'slug', slug, 'editionNumber', 1, 'versionId', version_id,
      'bodyMarkdown', body, 'publicPath', '/record/' || slug, 'editionPath', '/record/' || slug || '/versions/' || version_id)),
    '2026-12-04T15:30:00Z'
  FROM installation_workspace CROSS JOIN (VALUES
    ('bylaw', 'riverbend-bylaws', 'doc_riverbend_bylaws', 'ver_riverbend_bylaws_1',
      '${title}', 'Membership and decision rules for Riverbend Cooperative.', '## Membership' || E'\\n\\n' || '${body}'),
    ('purpose', 'riverbend-purpose', 'doc_riverbend_purpose', 'ver_riverbend_purpose_1',
      'Why we exist', 'The cooperative’s purpose.', '## Purpose' || E'\\n\\n' || 'Support the people who grow and buy our food.')
  ) AS fixture(document_type, slug, document_id, version_id, title, summary, body)
  ON CONFLICT DO NOTHING
`;

const cases = {
  'public-record': {
    state: 'built-in-library', path: library, mockup: { 1440: `${references}/index.png`, 390: `${references}/mobile.png` },
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Governance documents' })).toBeVisible();
      await expect(page.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', bylaws);
      await expect(page.getByRole('link', { name: 'Why we exist', exact: true })).toBeVisible();
    },
    async after(page) {
      await page.getByRole('searchbox').fill('bylaws');
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Why we exist', exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Export knowledge' }).click();
      await page.getByRole('button', { name: 'Preview export' }).click();
      await expect(page.getByRole('heading', { name: 'Public knowledge snapshot' })).toBeVisible();
      await expect(page.getByRole('link', { name: title })).toHaveAttribute('href', exact);
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download Markdown' }).click();
      expect(await (await download).failure()).toBeNull();
    },
  },
  'public-version': {
    state: 'built-in-exact-edition', path: exact,
    mockup: { 1440: `${references}${exact.slice(library.length)}/index.png`, 390: `${references}${exact.slice(library.length)}/mobile.png` },
    async check(page) {
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
      await expect(page.getByText(body)).toBeVisible();
      await expect(page.getByRole('link', { name: 'Exact edition link' })).toHaveAttribute('href', exact);
    },
    async after(page) {
      await page.getByText('Contents', { exact: true }).first().click();
      await page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Membership' }).click();
      await expect(page).toHaveURL(/#membership$/);
      await verifyCopiedCitation(page, page.getByRole('main'), new URL(exact + '#membership', page.url()).href);
    },
  },
};
if (!Object.hasOwn(cases, slug)) throw new Error('Choose public-record or public-version.');
sql(fixture);
try {
  const captures = await verify({ slug, variant: 'riverbend-built-in-publication', desktop: [1440, 868], mobileHeight: 1100,
    desktopContext: true, cases: [{ ...cases[slug], viewportCapture: true }] });
  requirePhaseOneCaptures(slug, captures);
} finally {
  sql("DELETE FROM imported_public_editions WHERE id IN ('pub_visual_bylaw', 'pub_visual_purpose')");
}
