import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator } from '../../acceptance/neutral-fixture.ts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { verify, verifyCopiedCitation } from './screen.mts';
import { requirePhaseOneCaptures, riverbendProfile } from './phase-1-references.mts';

const canonical = process.env.TEAMSEED_PUBLIC_READER_ORIGIN;
if (!riverbendProfile || !canonical) throw new Error('Run using the neutral visual audit with the external origin configured.');
const root = '/work/admin/publications';
const target = process.argv[2];
const references = 'docs/split-mockups/work/admin/publications';
const title = 'Riverbend Cooperative bylaws';
const slug = 'riverbend-bylaws';
const documentId = 'doc_riverbend_bylaws';
const versionId = 'ver_riverbend_bylaws_1';
const publicAddress = new URL(`/record/${slug}/versions/${versionId}`, canonical).href;
const occurred = '2026-12-04T15:30:00.000Z';
const bodyMarkdown = '## Membership\n\nMembers participate through the chambers established in the cooperative’s governing policy.';
if (!['publication-preview', 'admin-publications'].includes(target)) throw new Error('Choose publication-preview or admin-publications.');
const operator = await provisionNeutralOperator();
const content = JSON.stringify({ title, summary: 'Membership and decision rules for Riverbend Cooperative.', bodyMarkdown, links: [], measureTargets: [] });
sql(`
  DELETE FROM imported_public_editions WHERE id IN ('pub_visual_bylaw', 'pub_visual_purpose');
  UPDATE workspaces SET public_reader_mode = 'external' WHERE id IN (SELECT workspace_id FROM installation_workspace);
  INSERT INTO documents (id, workspace_id, document_type, title, visibility)
  SELECT '${documentId}', workspace_id, 'bylaw', '${title}', 'organization' FROM installation_workspace ON CONFLICT DO NOTHING;
  INSERT INTO document_editions (id, document_id, number, created_at, author_id, content)
  VALUES ('${versionId}', '${documentId}', 1, '${occurred}', 'visual-operator', $content$${content}$content$)
  ON CONFLICT DO NOTHING;
  WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${documentId}', '${versionId}', 'decision_riverbend_founding', '${occurred}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
`);

async function authenticate(page, destination) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, operator);
}

async function openReview(page) {
  sql(`DELETE FROM publication_audit WHERE publication_id IN (SELECT id FROM publications WHERE slug = '${slug}');
    DELETE FROM publications WHERE slug = '${slug}';
    DELETE FROM publication_series WHERE slug = '${slug}';`);
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  async function write(path, data) {
    const response = await page.request.post(path, { data, headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() } });
    const payload = await response.json();
    expect(response.status(), JSON.stringify(payload)).toBe(201);
    return payload;
  }
  const preview = await write('/api/v1/publication-previews', { source: { kind: 'document', documentId, versionId }, slug });
  expect(preview.canPublish, JSON.stringify(preview.blockers)).toBe(true);
  const record = await write(`/api/v1/publication-previews/${preview.id}/publish`, { digest: preview.digest });
  sql(`INSERT INTO notice_reads (event_id, participant_id)
    SELECT id, '${operator.participantId}' FROM work_events ON CONFLICT DO NOTHING`);
  const response = await page.goto(target === 'publication-preview' ? `${root}/previews/${preview.id}` : `${root}?withdraw=${record.id}`);
  expect(response?.status()).toBe(200);
}

const preview = target === 'publication-preview';
const reference = preview ? 'previews/external' : 'withdraw-external';
const captures = await withReferenceTime(occurred, () => verify({ slug: target, variant: 'riverbend-external-reader', desktop: [1440, 1142], mobileHeight: 1240,
  desktopContext: true, authenticate, cases: [{
    state: preview ? 'external-edition' : 'external-withdrawal-review', role: 'operator', path: '/work/account', reportPath: root,
    mockup: { 1440: `${references}/${reference}.png`, 390: `${references}/${reference}-mobile.png` }, viewportCapture: true,
    async check(page) {
      await openReview(page);
      await expect(page.getByText(publicAddress, { exact: true })).toBeVisible();
      if (preview) {
        await expect(page.getByRole('link', { name: 'Open public edition' })).toHaveAttribute('href', publicAddress);
        await expect(page.getByRole('link', { name: title + ' · v1' })).toHaveAttribute('href', `/work/knowledge/${documentId}/versions/${versionId}`);
      } else {
        await expect(page.getByText('Becomes unavailable until another edition is published')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Version 1 in force' })).toHaveAttribute('href', `/work/knowledge/${documentId}/versions/${versionId}`);
        await page.getByLabel('Reason recorded for withdrawal').fill('The publisher received authorization to remove this public edition pending a disclosure review.');
        await page.getByRole('heading', { name: 'Effect on access' }).click();
      }
    },
    async after(page) {
      if (preview) {
        await verifyCopiedCitation(page, page.getByRole('main'), publicAddress, { label: 'Copy public link', confirmation: 'Public link copied.' });
      } else {
        await page.getByRole('button', { name: 'Withdraw public edition' }).click();
        await expect(page.getByRole('heading', { name: 'Public edition 1 withdrawn' })).toBeVisible();
        const anonymous = await fetch(new URL(`/api/v1/public/records/${slug}?versionId=${versionId}`, page.url()));
        expect(anonymous.status).toBe(404);
      }
    },
  }] }));
requirePhaseOneCaptures(target, captures);
