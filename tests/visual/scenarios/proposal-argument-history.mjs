import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { proposalDiscussionPath } from '../../../packages/contracts/src/site.ts';
import { sql } from '../db.mjs';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';
import { artifacts } from '../session.mjs';
import { session, submitCandidate } from './governance-fixture.mjs';
import { weeklyArgument, weeklyComment, weeklyReply, weeklySelection } from './proposal-argument-content.mjs';
import { openDiscussionReplies, positionInReader } from './proposal-discussion-states.mjs';
import { verify } from './screen.mjs';
import { withSupplierObserver } from './supplier-observer-fixture.mjs';

const folder = 'docs/mockups/work/governance/proposals/pr_supplier_onboarding_v4/';
const saved = artifacts(`proposal-fixtures${process.env.TEAMSEED_PROPOSAL_FIXTURE_SUFFIX ?? ''}.json`);
const { record, against, root } = JSON.parse(await readFile(saved, 'utf8'));
const originalDate = '2026-12-03T17:00:00Z';
const revisedDate = '2026-12-04T17:00:00Z';
const revisedText = [
  'Keep the weekly email during the pilot. Test the new status page with suppliers whose applications are still under review.',
  'Before retiring the email, confirm that those suppliers can find their current status, see what they need to do next, and contact their assigned reviewer.',
  'If a supplier can’t get that information from the status page, keep the email in place until the problem is fixed.',
];
const profiles = { 'platfolio-observer': 'Taylor Reed', 'supplier-delegate': 'Avery Chen' };
const mockup = (name, mobile = true) => ({ 1440: `${folder}${name}.png`, ...(mobile ? { 390: `${folder}${name}-mobile.png` } : {}) });

await withSupplierObserver(() => withProfileNames(profiles, async () => {
  const browser = await chromium.launch();
  try {
    const observer = await session(browser, 'observer');
    const employee = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    const supplier = await session(browser, 'supplier');
    const proposal = await submitCandidate(employee, operator, {
      documentId: record.version.documentId, baseVersionId: record.base.id, candidateVersionId: record.version.id,
      title: record.proposal.title, rationale: record.proposal.rationale,
    });
    const original = await observer.write('postArgument', {
      candidateVersionId: record.version.id, position: 'oppose', title: against.title, bodyMarkdown: weeklyArgument,
      evidence: [], anchor: against.anchor,
    }, { proposalId: proposal.id }, 201);
    const argument = { proposalId: proposal.id, argumentId: original.id };
    const comment = await supplier.write('postArgumentComment', {
      argumentRevisionId: original.argumentRevisionId, bodyMarkdown: weeklyComment,
      anchor: { ...root.anchor, sourceId: original.id, versionId: original.argumentRevisionId, quote: weeklySelection },
    }, argument, 201);
    await observer.write('postArgumentComment', {
      argumentRevisionId: original.argumentRevisionId, parentId: comment.id, bodyMarkdown: weeklyReply,
    }, argument, 201);
    sql(`UPDATE proposal_argument_revisions SET created_at='${originalDate}' WHERE id='${original.argumentRevisionId}';
      UPDATE proposal_argument_comments SET created_at='${revisedDate}' WHERE argument_revision_id='${original.argumentRevisionId}';
      INSERT INTO proposal_argument_upvotes (argument_revision_id,participant_id)
      SELECT '${original.argumentRevisionId}','visual_prior_support_'||sample FROM generate_series(1,20) sample;`);
    for (const participant of Object.keys(profiles)) {
      showThreeUnread(participant, record.version.documentId, record.base.id);
    }
    const filter = new URLSearchParams({ q: 'weekly email', sectionId: against.anchor.sectionId, argumentId: original.id });
    const latestPath = `${proposalDiscussionPath(proposal.id, record.version.id)}&${filter}`;
    const originalPath = `${latestPath}&${new URLSearchParams({ argumentRevisionId: original.argumentRevisionId })}`;
    const reader = (page) => page.getByRole('dialog', { name: original.title });
    const previous = (page) => reader(page).locator('[data-argument-previous-revision]').getByRole('link', { name: 'Read revision 1', exact: true });
    let revised;
    await verify({ slug: 'proposal', variant: 'verified-argument-history', desktopChromium: true, partialRaster: false, cases: [
      { state: 'argument-revise', role: 'observer', width: 1440, path: originalPath, mockup: mockup('argument-revise', false), viewportCapture: true,
        async check(page) {
          const dialog = reader(page);
          await openDiscussionReplies(dialog);
          await dialog.getByText('Revise your argument', { exact: true }).click();
          const words = dialog.getByLabel('Argument text', { exact: true });
          await expect(words).toBeFocused();
          await expect(words).toHaveValue(weeklyArgument);
          await expect(dialog.getByLabel('Argument title', { exact: true })).toHaveValue(original.title);
          await words.fill(revisedText.join('\n\n'));
          await words.press('Control+Home');
          await dialog.getByRole('heading', { name: original.title, exact: true }).click();
          await words.evaluate((field) => { field.scrollTop = 0; });
          await positionInReader(dialog.locator('.argument-revision-editor'));
        }, async after(page) {
          const editor = reader(page).locator('.argument-revision-form');
          const publish = editor.getByRole('button', { name: 'Publish revision', exact: true });
          const endpoint = (url) => url.pathname.endsWith(`/proposals/${proposal.id}/arguments/${original.id}`);
          const message = 'The revision service is temporarily unavailable.';
          const unavailable = (route) => route.request().method() === 'POST'
            ? route.fulfill({ status: 503, json: { message } }) : route.fallback();
          await page.route(endpoint, unavailable);
          await publish.click();
          await expect(editor.getByRole('alert')).toHaveText(message);
          await expect(editor.getByLabel('Argument title', { exact: true })).toHaveValue(original.title);
          await expect(editor.getByLabel('Argument text', { exact: true })).toHaveValue(revisedText.join('\n\n'));
          await page.unroute(endpoint, unavailable);
          await publish.click();
          await expect(reader(page).getByText(revisedText[0], { exact: true })).toBeVisible();
          revised = (await observer.read('getArgument', argument)).argument;
          expect(revised.revision).toBe(2);
          sql(`UPDATE proposal_argument_revisions SET created_at='${revisedDate}' WHERE id='${revised.argumentRevisionId}';`);
        } },
      { state: 'argument-revised', role: 'supplier', path: latestPath, mockup: mockup('argument-revised'), viewportCapture: true,
        async check(page) {
          expect(revised?.bodyMarkdown).toBe(revisedText.join('\n\n'));
          await expect(reader(page)).toContainText('Argument revision 2');
          await expect(reader(page).getByText(revisedText[0], { exact: true })).toBeVisible();
          const citations = reader(page).getByRole('region', { name: 'Related proposal sections' }).getByRole('link');
          await expect(citations).toHaveText(['Weekly status email in v3']);
          await expect(citations).toHaveAttribute('href', record.base.path+'#weekly-status-email');
          await expect(previous(page)).toHaveAttribute('href', originalPath);
          await expect(reader(page).getByText('Argument revisions', { exact: true })).toHaveCount(0);
          await expect(reader(page).getByText(weeklyComment, { exact: true })).toHaveCount(0);
          await expect(reader(page).getByText(weeklyReply, { exact: true })).toHaveCount(0);
        }, async after(page) {
          await previous(page).click();
          await expect(page).toHaveURL(originalPath);
          await expect(reader(page).getByText(weeklyComment, { exact: true })).toBeVisible();
          await expect(reader(page).getByRole('button', { name: /^Upvote/ })).toHaveCount(0);
        } },
      { state: 'argument-original', role: 'supplier', width: 1440, path: originalPath, mockup: mockup('argument-original', false), viewportCapture: true,
        async check(page) {
          await expect(reader(page).getByText('Original wording', { exact: true })).toBeVisible();
          const latest = reader(page).getByRole('link', { name: `Return to revision ${revised.revision}`, exact: true });
          await expect(latest).toHaveAttribute('href', `${latestPath}&${new URLSearchParams({ argumentRevisionId: revised.argumentRevisionId })}`);
          await expect(reader(page).getByText(weeklyComment, { exact: true })).toBeVisible();
          await expect(reader(page).getByRole('button', { name: /^Upvote/ })).toHaveCount(0);
        } },
      { state: 'argument-revision-history', role: 'supplier', width: 390, path: latestPath, async check(page) {
        const third = await observer.write('reviseArgument', { expectedArgumentRevisionId: revised.argumentRevisionId,
          title: revised.title, bodyMarkdown: `${revised.bodyMarkdown}\n\nReview the results before retiring the weekly email.`, evidence: [] }, argument);
        const thirdPath = `${latestPath}&${new URLSearchParams({ argumentRevisionId: third.argumentRevisionId })}`;
        await page.goto(thirdPath);
        const dialog = reader(page);
        await expect(dialog.getByRole('link', { name: 'Read revision 2', exact: true })).toBeVisible();
        await dialog.getByText('Argument revisions', { exact: true }).click();
        const history = dialog.locator('details[open]');
        await expect(history.getByText('Revision 3 · Reading now', { exact: true })).toBeVisible();
        await expect(history.getByRole('link', { name: 'Read revision 1', exact: true })).toHaveAttribute('href', originalPath);
      } },
    ] });
  } finally {
    clearUnreadFixture();
    await browser.close();
  }
}));
