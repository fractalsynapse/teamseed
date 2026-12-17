import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { verify } from './screen.mts';

const operations = '/work/teams/team_operations';
const supplier = '/work/teams/team_supplier_operations';
const folder = 'docs/mockups/work/teams/team_operations';
const actor = 'employee-author';
const supplierTeam = sql("SELECT to_json(team_id) FROM documents WHERE id='doc_supplier_onboarding'");

function seedEditions() {
  sql(`BEGIN;
    UPDATE documents SET team_id='team_operations' WHERE id='doc_supplier_onboarding';
    INSERT INTO document_editions (id, document_id, number, parent_version_id, author_id, created_at, content)
      SELECT 'ver_visual_team_handoff_2', document_id, 2, id, author_id, '2026-11-07T12:00:00Z', content
      FROM document_editions WHERE id='ver_supplier_review_handoff_1';
    INSERT INTO documents (id, workspace_id, document_type, title, team_id, visibility)
      SELECT 'doc_visual_team_checklist', workspace_id, 'guide', 'Operations incident checklist', 'team_operations', 'team'
      FROM documents WHERE id='doc_supplier_review_handoff';
    INSERT INTO document_editions (id, document_id, number, author_id, created_at, content)
      SELECT 'ver_visual_team_checklist_1', id, 1, '${actor}', '2026-11-03T12:00:00Z', jsonb_build_object(
        'title', title, 'summary', 'Document the evidence and notify the response owner.',
        'bodyMarkdown', '## Record the event', 'links', '[]'::jsonb, 'measureTargets', '[]'::jsonb)
      FROM documents WHERE id='doc_visual_team_checklist';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT document_id, id, 'decision_' || id, created_at FROM document_editions
      WHERE id IN ('ver_visual_team_handoff_2','ver_visual_team_checklist_1')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  COMMIT;`);
}

const records = [
  { title: 'Supplier onboarding', type: 'Strategy', edition: 3, id: 'ver_supplier_onboarding_3' },
  { title: 'Supplier review handoff', type: 'Guide', edition: 2, id: 'ver_visual_team_handoff_2' },
  { title: 'Operations incident checklist', type: 'Guide', edition: 1, id: 'ver_visual_team_checklist_1' },
];

try {
  seedEditions();
  showThreeUnread(actor, 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
  await withProfileNames({ [actor]: 'Avery Chen' }, () => verify({
    slug: 'team', desktopChromium: true, mobileHeight: 780, cases: [
      { state: 'default', role: 'employee', path: operations, viewportCapture: true,
        mockup: { 1440: `${folder}/index.png`, 390: `${folder}/mobile.png` },
        async check(page) {
          await expect(page.getByRole('heading', { name: 'Operations', level: 1 })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Account for Avery Chen' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Notices, 3 unread' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Search Operations' })).toHaveAttribute('href', '/work/search?teamId=team_operations');
          await expect(page.getByRole('link', { name: 'Browse in Knowledge' })).toHaveAttribute('href', '/work/knowledge?teamId=team_operations');
          const panel = page.getByRole('region', { name: 'Operations documents' });
          await expect(panel.getByRole('listitem')).toHaveCount(records.length);
          for (const [index, record] of records.entries()) {
            const row = panel.getByRole('listitem').nth(index);
            await expect(row.getByRole('link', { name: record.title })).toHaveAttribute('href', new RegExp(`/versions/${record.id}$`));
            await expect(row).toContainText(`${record.type} · v${record.edition} in force`);
          }
        },
        async after(page) {
          await page.getByRole('link', { name: 'Search Operations' }).click();
          await expect(page).toHaveURL(/\/work\/search\?teamId=team_operations$/);
          await page.goBack();
          await page.getByRole('link', { name: 'Browse in Knowledge' }).click();
          await expect(page).toHaveURL(/\/work\/knowledge\?teamId=team_operations$/);
          await page.goBack();
          await page.getByRole('link', { name: 'Supplier review handoff' }).click();
          await expect(page).toHaveURL(/\/versions\/ver_visual_team_handoff_2$/);
          await expect(page.getByRole('heading', { name: 'Supplier review handoff', exact: true })).toBeVisible();
        },
      },
      { state: 'operator-member', role: 'operator', path: operations, async check(page) {
        await expect(page.getByRole('heading', { name: 'Operations documents' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Search Operations' })).toBeVisible();
      } },
      { state: 'supplier-member', role: 'supplier', path: supplier, async check(page) {
        await expect(page.getByRole('heading', { name: 'Supplier Operations', level: 1 })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Browse in Knowledge' })).toHaveAttribute('href', '/work/knowledge?teamId=team_supplier_operations');
      } },
      ...['supplier', 'customer', 'investor', 'applicant', 'observer'].map((role) => ({
        state: 'out-of-scope', role, path: operations, status: 404, async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
          await expect(page.getByRole('heading', { name: 'Operations documents' })).toHaveCount(0);
        },
      })),
    ],
  }));
} finally {
  clearUnreadFixture();
  sql(`BEGIN;
    UPDATE documents SET team_id=('${supplierTeam || 'null'}'::jsonb #>> '{}') WHERE id='doc_supplier_onboarding';
    DELETE FROM effective_editions WHERE version_id IN ('ver_visual_team_handoff_2','ver_visual_team_checklist_1');
    DELETE FROM document_editions WHERE id IN ('ver_visual_team_handoff_2','ver_visual_team_checklist_1');
    DELETE FROM documents WHERE id='doc_visual_team_checklist';
  COMMIT;`);
}
