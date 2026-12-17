import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { clearReaderFixture, doc, stageReaderFixture } from './saved-revision-fixture.mts';
import { verify } from './screen.mts';

const mode = process.argv[2];
if (mode !== 'document-version' && mode !== 'document-revision') throw new Error('Choose the exact reader or the revision handoff.');
const reader = `/work/knowledge/${doc}/versions/ver_parity_reader_5`;
const handoff = `/work/knowledge/${doc}/revise?draftVersionId=ver_parity_reader_5&review=1`;
const versionParams = new URLSearchParams({ tab: 'changes', baseVersionId: 'ver_parity_reader_4' });
const comparison = `${reader}?${versionParams}`;
const sponsor = 'employee-author';
const references = 'docs/mockups/work/knowledge/doc_supplier_onboarding';
const review = mode === 'document-revision';
const mock = review ? references + '/revise/sponsor-handoff' : references + '/versions/ver_supplier_onboarding_5/sponsor-draft';

stageReaderFixture();
try {
  sql(`BEGIN;
    UPDATE document_editions SET participant_visible=false, author_id='sponsored-drafter',
    content=jsonb_set(jsonb_set(content, '{bodyMarkdown}', to_jsonb(E'## Scope\\n\\nThe member admission bylaw governs admission decisions.'::text)),
      '{measureTargets}', '[]') WHERE id='ver_parity_reader_5';
    INSERT INTO edition_evidence (version_id, sponsor_id) VALUES ('ver_parity_reader_5', '${sponsor}')
    ON CONFLICT (version_id) DO UPDATE SET sponsor_id = EXCLUDED.sponsor_id;
    COMMIT;`);
  showThreeUnread(sponsor, 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
  await withProfileNames({ [sponsor]: 'Avery Chen' }, () => verify({
    slug: mode, variant: 'sponsored-draft', desktop: [1440, 900], mobileHeight: 844, desktopContext: true, partialRaster: false,
    cases: [{
      state: review ? 'prepare-saved-draft' : 'private-sponsor-reader', role: 'employee', path: review ? handoff : reader, viewportCapture: true,
      mockup: { 1440: mock + '-desktop.png', 390: mock + '-mobile.png' },
      async check(page) {
        await expect(page.getByRole('heading', { level: 1, name: review ? 'Propose this draft' : 'Supplier onboarding' })).toBeVisible();
        if (review) {
          await expect(page.getByRole('link', { name: 'Read draft v5' })).toHaveAttribute('href', reader);
          await expect(page.getByRole('link', { name: 'Compare with governing v4' })).toHaveAttribute('href', comparison);
          await page.getByRole('textbox', { name: 'Why are you proposing this?' })
            .fill('Make review ownership and coordination clearer for applicants.');
          await expect(page.getByRole('button', { name: 'Send for review' })).toBeEnabled();
          await page.locator('textarea').blur();
        } else {
          await expect(page.getByRole('link', { name: 'Propose this draft' })).toHaveAttribute('href', handoff);
          await expect(page.getByRole('heading', { name: 'Scope' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Compare with v4' })).toHaveAttribute('href', comparison);
        }
      },
    }],
  }));
} finally {
  clearUnreadFixture();
  clearReaderFixture();
}
