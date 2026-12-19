import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium, expect, type APIResponse as BrowserResponse } from '@playwright/test';
import { sandboxMcpClient } from './live-clients.ts';
import { foundingAuditStack as stack, provisionFoundingService } from './founding-test-identity.mts';
import { founder, setupCompletion, setupDocuments, setupRatifications } from './founding-setup-fixture.mts';
import { sql } from '../visual/db.mts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import type { SetupEditing } from '../../packages/founding/src/model.ts';
import type { DraftComparison, DraftHistory, Grant, Handoff, Snapshot, SuggestionReceipt } from '../../packages/founding/src/draft-model.ts';
import { appendClause, longBylawVersions } from './founding-long-fixture.mts';
import { sectionText } from '../../packages/founding/src/section-layout.ts';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN!;
const setup = origin + '/api/v1/installation/setup';
const drafts = '/documents/bylaws/drafts';
const grants = '/draft-grants';
const documentScreen = '/setup?step=documents';
const tokenOptions = { scope: 'setup:draft:suggest', environment: 'TEAMSEED_FOUNDING_DRAFT_AGENTS', id: 'founding_assistant', label: 'Founding drafting assistant' };

const realFixture = process.env.TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE;
if (process.env.TEAMSEED_FOUNDING_DRAFT_VISUAL && !realFixture) {
  throw new Error('Set TEAMSEED_FOUNDING_LONG_BYLAWS_FIXTURE to the preserved Draft 2 used by the approved mockups.');
}
const title = realFixture ? 'Fractal Synapse bylaws' : 'Bylaws of Riverbend';
const body = realFixture ? readFileSync(realFixture, 'utf8') : '`Draft for review`\n\n'
  + Array.from({ length: 12 }, (_, index) => {
    const number = index + 1;
    return `## Article ${['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][index]}. ${number === 4 ? 'Voting power and records' : number === 8 ? 'Public benefit' : 'Rules for the cooperative'}\n\n`
      + Array.from({length: number === 4 ? 5 : number <= 8 ? 4 : 3}, (_, id) =>
        `**${number}.${id + 1} ${number === 4 && id === 4 ? 'Proposals and evidence of decisions' : number === 8 && id === 1 ? 'Annual public benefit report' : 'Section ' + (id + 1)}.** The cooperative records this provision and preserves its written reasoning. The underlying rule applies through the saved governing policy and remains part of this draft.\n\n`).join('');
  }).join('');
const content = { ...setupDocuments(), bylaws: { title, summary: 'Founding rules for the cooperative.', bodyMarkdown: body } };

async function json<T>(request: Promise<Response | BrowserResponse>, expected = 200): Promise<T> {
  const response = await request;
  const text = await response.text();
  assert.equal(typeof response.status === 'function' ? response.status() : response.status, expected, text.slice(0, 350));
  return JSON.parse(text) as T;
}

test('founder uses private long-draft history, MCP clause suggestions and exact ratification', {
  skip: !project || process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse', timeout: 160_000,
}, async () => {
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const tokens = await provisionFoundingService(provider.identityAdmin, tokenOptions);
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const visuals = await foundingCaptures('founding-setup', 'long-drafts');
  let passed = false;
  try {
    const operator = await provider.addUser('teamseed', { ...founder, nickname: 'founding-editor' });
    const context = await browser.newContext({ viewport: { width: 1440, height: 868 }, locale: 'en-US', timezoneId: 'America/New_York' });
    const page = await context.newPage();
    const other = await browser.newContext();
    const read = <T>(route = '', code = 200) => json<T>(context.request.get(setup + route), code);
    const otherRead = (route: string, code: number) => json(other.request.get(setup + route), code);
    await otherRead(drafts, 401);
    const response = await fetch(origin + '/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + tokens.mcp } });
    assert.equal(response.status, 503);
    await page.goto(origin + '/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, operator);
    await page.getByLabel('Setup credential').fill(stack('exec', '-T', 'app', 'npm', 'run', '--silent', 'setup:credential'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByLabel('Cooperative name')).toBeVisible();
    let saved = await read<SetupEditing>();
    const write = <T>(route: string, input?: object, code = 200, method = 'POST', key = randomUUID()) =>
      json<T>(context.request.fetch(setup + route, { method, data: input,
        headers: { Origin: origin, 'X-CSRF-Token': saved.csrfToken, 'Idempotency-Key': key } }), code);
    const save = (draft, fields = {}, code = 200, key?: string) => write<SetupEditing>('/draft', { expectedRevision: saved.revision, draft, ...fields }, code, 'PUT', key);
    assert.deepEqual((await read<DraftHistory>(drafts)).items, []);
    saved = await save(content, { documentEdits: { bylaws: { firstDraftNumber: 2, note: 'Imported the existing bylaws draft.' },
      voting_policy: { firstDraftNumber: 3 } } });
    const d2 = saved.documentDrafts.bylaws!;
    const exact2 = await read<Snapshot>(drafts + '/' + d2);
    assert.equal(exact2.document.bodyMarkdown, body);
    assert.equal(exact2.draft.draftNumber, 2);
    assert.equal((await save(content)).revision, saved.revision);
    await write('/complete', setupCompletion(saved), 422);
    const noEvidence = saved;

    const example = realFixture ? longBylawVersions(body) : undefined;
    const withText = (bodyMarkdown: string) => ({ ...content, bylaws: { ...content.bylaws, bodyMarkdown } });
    const third = example?.third ?? appendClause(appendClause(body, '2.2', 'Record when the review request was received.'), '3.3', 'Keep the exact notice and delivery record.');
    saved = await save(withText(third), { documentEdits: { bylaws: { note: 'Added an admissions review record and notice delivery evidence.' } } });
    const fourth = example?.fourth ?? appendClause(third, '3.4', 'Preserve the alternate participation channel with the meeting record.');
    saved = await save(withText(fourth), { documentEdits: { bylaws: { note: 'Selected changes to alternative participation, draft attribution, and reporting evidence.' } } });
    const d4 = saved.documentDrafts.bylaws!;
    const exact4 = await read<Snapshot>(drafts + '/' + d4);

    await page.goto(origin + documentScreen + '&handoff=1');
    await page.getByRole('button', { name: 'Authorize agent' }).click();
    await expect(page.getByRole('button', { name: 'Copy connection brief' })).toBeVisible();
    const grant = (await read<Handoff>('/draft-handoff')).grant!;
    assert.equal(grant.baseDrafts.bylaws, d4);
    const endpoint = grants + '/' + grant.id + '/suggestions';
    const section45 = exact4.document.sections.find(section => section.label.startsWith('4.5 '))!;
    const section82 = exact4.document.sections.find(section => section.label.startsWith('8.2 '))!;
    const request = (token: string, payload: object, key: string, status: number) => json<SuggestionReceipt>(fetch(setup + endpoint, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(payload),
    }), status);
    const agentText = (section, sentence: string) => sectionText(fourth, section).trimEnd() + ' ' + sentence + sectionText(fourth, section).match(/\s*$/)![0];
    const suggestion = { bylaws: { baseDraftId: d4, changes: [
      { op: 'replace', sectionId: section45.id, expectedSha256: section45.sha256,
        markdown: example ? sectionText(fourth, section45).replace(example.source, example.suggestion)
          : agentText(section45, 'The proposal author records the exact base before advancing an agent draft.') },
      { op: 'replace', sectionId: section82.id, expectedSha256: section82.sha256,
        markdown: agentText(section82, example?.reportSentence ?? 'Retain a citation to the exact governing objective for each reported outcome.') },
    ] } };
    const key = randomUUID();
    await request(tokens.mcp, suggestion, key, 401);
    await request(tokens.wrongScope, suggestion, key, 401);
    await request(tokens.api, { bylaws: { ...suggestion.bylaws, changes: [{ ...suggestion.bylaws.changes[0], expectedSha256: 'a'.repeat(64) }] } }, key, 422);

    const fifth = example?.fifth ?? appendClause(appendClause(fourth, '4.5',
      'Only the authorized human body can advance an agent draft for a binding decision.'), '11.2', 'Identify the exact ratified draft in the adoption record.');
    saved = await save(withText(fifth), { documentEdits: { bylaws: { note: 'Clarified who advances drafts and tied the adoption record to the exact text.' } } });
    const d5 = saved.documentDrafts.bylaws!;
    const accepted = await request(tokens.api, suggestion, key, 201);
    assert.equal(accepted.baseDrafts.bylaws, d4);
    assert.equal(await read<SetupEditing>().then(state => state.documentDrafts.bylaws), d5);
    await request(tokens.api, suggestion, randomUUID(), 409);
    const { client, transport } = sandboxMcpClient(tokens.mcp, new URL(origin + '/mcp'));
    try {
      await client.connect(transport);
      const result = await client.listTools();
      assert.deepEqual(result.tools.map(item => item.name), ['teamseed_submit_founding_draft_suggestion']);
      assert.deepEqual((await client.listResourceTemplates()).resourceTemplates, []);
      const reply = await client.callTool({ name: 'teamseed_submit_founding_draft_suggestion', arguments: { grantId: grant.id, idempotencyKey: key, ...suggestion } });
      assert.deepEqual(reply.structuredContent, { ok: true, result: accepted });
    } finally { await client.close(); }
    await otherRead('/draft-handoff?suggestionId=' + accepted.id, 401);
    await json(fetch(setup + drafts, { headers: { Authorization: 'Bearer ' + tokens.api } }), 403);

    const paged = await read<DraftHistory>(drafts + '?limit=2');
    assert.deepEqual(paged.items.map(row => row.draftNumber), [5, 4]);
    assert.deepEqual((await read<DraftHistory>(drafts + '?limit=2&cursor=' + encodeURIComponent(paged.nextCursor!))).items.map(row => row.draftNumber), [3, 2]);
    const compare = await read<DraftComparison>('/documents/bylaws/draft-comparison?' + new URLSearchParams({ fromDraftId: d2, toDraftId: d5 }));
    assert.equal(compare.sections.filter(row => row.change === 'changed').length, 5);
    if (example) assert.equal(compare.sections.filter(row => row.change === 'added').length, 1);
    if (process.env.TEAMSEED_FOUNDING_DRAFT_VISUAL) {
      sql(`UPDATE founding_document_drafts SET snapshot=jsonb_set(jsonb_set(snapshot,'{draft,savedBy}',to_jsonb('Founder'::text)),
        '{draft,savedAt}',to_jsonb((CASE draft_number WHEN 2 THEN '2026-12-09T19:15:00.000Z' WHEN 3 THEN '2026-12-10T16:05:00.000Z'
          WHEN 4 THEN '2026-12-10T20:42:00.000Z' ELSE '2026-12-11T15:20:00.000Z' END)::text)) WHERE kind='bylaws'`);
    }

    await page.goto(origin + documentScreen + '&document=bylaws&view=history');
    await expect(page.getByRole('heading', { name: 'Draft history' })).toBeVisible();
    await visuals.capture(page, 'draft-history', 'verified founding claim owner', 'Read four immutable drafts');
    await page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Draft 2', exact: true }) }).getByRole('link', { name: 'Compare with draft 5' }).click();
    await expect(page.getByRole('heading', { name: 'Compare drafts' })).toBeVisible();
    const changed = page.getByRole('button', { name: /4.5 Proposals and evidence/ });
    const group = page.locator('.draft-article-rows summary').filter({ hasText: /^Article IV(?:\.| ·)/ });
    if (!await changed.isVisible()) await group.click();
    await changed.click();
    await expect(page.getByRole('region', { name: 'Compared wording' })).toContainText('Only the authorized human body');
    await visuals.capture(page, 'compare-drafts', 'verified founding claim owner', 'Select §4.5 from the cumulative changes');
    await page.getByRole('link', { name: 'Read in full document' }).click();
    await expect(page.getByRole('heading', { name: 'Draft 5', exact: true })).toBeVisible();
    await expect(page.locator('[id="' + section45.id + '"]')).toBeAttached();
    await expect(page.getByLabel('Complete Draft 5')).toContainText('Only the authorized human body');
    await visuals.capture(page, 'full-document', 'verified founding claim owner', 'Open the exact clause in the full reader');

    await page.goto(origin + '/setup?step=review');
    await expect(page.getByRole('heading', { name: 'Exact drafts for ratification' })).toBeVisible();
    await visuals.capture(page, 'exact-founding-review', 'verified founding claim owner', 'Review exact Draft 5 and policy Draft 3 without ratification evidence');
    await page.goto(origin + accepted.reviewPath);
    await expect(page.getByText('Both changed')).toBeVisible();
    await page.getByLabel(/Bring §?8\.2/).check();
    await visuals.capture(page, 'stale-agent-suggestion', 'verified founding claim owner', 'Keep §4.5 and select §8.2');
    await page.getByRole('button', { name: 'Continue in editor' }).click();
    await expect(page.getByRole('button', { name: 'Save and review' })).toBeVisible();
    const articlePicker = page.getByLabel('Jump to article');
    const article = await articlePicker.locator('option').filter({ hasText: /^Article VIII\./ }).getAttribute('value');
    await articlePicker.selectOption(article!);
    await page.getByRole('button', { name: /8.2 Annual public benefit report/ }).click();
    await visuals.capture(page, 'edit-selected-section', 'verified founding claim owner', 'Inspect unsaved wording in the section editor');
    await page.getByRole('button', { name: 'Save and review' }).click();
    await expect(page.getByRole('heading', { name: 'Exact drafts for ratification' })).toBeVisible();
    saved = await read<SetupEditing>();
    const d6 = await read<Snapshot>(drafts + '/' + saved.documentDrafts.bylaws);
    assert.equal(d6.draft.draftNumber, 6);
    assert.equal(d6.draft.parentDraftId, d5);
    assert.equal(d6.draft.sourceSuggestion?.id, accepted.id);
    assert.ok(d6.document.bodyMarkdown.includes('Only the authorized human body'));
    assert.ok(d6.document.bodyMarkdown.includes('Retain a citation to the exact governing objective'));
    assert.ok(!d6.document.bodyMarkdown.includes('The proposal author records the exact base'));
    await write('/complete', setupCompletion(noEvidence), 409);
    const ratifications = setupRatifications(saved);
    saved = await save(saved.draft, { ratifications });
    const ratified = saved;
    saved = await save({ ...saved.draft, bylaws: { ...saved.draft.bylaws!, summary: 'Refined only after evidence.' } });
    assert.equal(saved.ratifications.bylaws, undefined);
    assert.equal(saved.ratifications.voting_policy?.draftId, ratified.documentDrafts.voting_policy);
    await write('/complete', setupCompletion(saved), 422);
    const revocation = await write<Grant>(grants + '/' + grant.id + '/revoke');
    assert.equal(revocation.state, 'revoked');
    await request(tokens.api, suggestion, key, 404);

    const policySuggestion = { policy: { baseDraftId: saved.documentDrafts.voting_policy, rules: saved.draft.policy!.rules } };
    const authorizePolicy = () => write<Grant>(grants, { agentId: tokenOptions.id, documents: ['voting_policy'], expectedRevision: saved.revision }, 201);
    const expiredGrant = await authorizePolicy();
    sql(`UPDATE founding_draft_grants SET expires_at=now()-interval '1 minute' WHERE id='${expiredGrant.id}'`);
    assert.equal((await read<Handoff>('/draft-handoff')).grant?.state, 'expired');
    await json(fetch(setup + grants + '/' + expiredGrant.id + '/suggestions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + tokens.api, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(policySuggestion),
    }), 404);
    const policyGrant = await authorizePolicy();
    const mcpKey = randomUUID();
    const secondClient = sandboxMcpClient(tokens.mcp, new URL(origin + '/mcp'));
    try {
      await secondClient.client.connect(secondClient.transport);
      const reply = await secondClient.client.callTool({ name: 'teamseed_submit_founding_draft_suggestion', arguments: {
        grantId: policyGrant.id, idempotencyKey: mcpKey, ...policySuggestion,
      } });
      const replay = await json<SuggestionReceipt>(fetch(setup + grants + '/' + policyGrant.id + '/suggestions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + tokens.api, 'Content-Type': 'application/json', 'Idempotency-Key': mcpKey },
        body: JSON.stringify(policySuggestion),
      }), 201);
      assert.deepEqual(reply.structuredContent, { ok: true, result: replay });
    } finally { await secondClient.client.close(); }

    await page.reload();
    await page.getByRole('button', { name: 'Enter ratification date and source for each draft' }).click();
    for (const group of ['Bylaws', 'Initial voting policy']) {
      const fieldset = page.getByRole('group', { name: group, exact: true });
      await fieldset.getByLabel('Ratified on').fill('2026-12-10');
      await fieldset.getByLabel('Ratification reference').fill('Founding meeting minutes, item 4');
    }
    await page.getByRole('button', { name: 'Save ratification evidence' }).click();
    const attestation = page.getByRole('checkbox', { name: 'I confirm that the cooperative ratified these exact documents.' });
    await expect(attestation).toBeEnabled();
    await attestation.check();
    await page.getByRole('button', { name: 'Record founding setup' }).click();
    await expect(page.getByRole('heading', { name: 'Founding receipt' })).toBeVisible();
    const receipt = (await read<any>()).receipt;
    assert.equal(receipt.bylaws.editionNumber, 1);
    assert.equal(receipt.bylaws.sourceDraftNumber, 7);
    assert.equal(receipt.bylaws.sourceDraftId, saved.documentDrafts.bylaws);
    assert.equal(receipt.policy.sourceDraftId, saved.documentDrafts.voting_policy);
    assert.equal(sql('SELECT count(*) FROM founding_ratifications'), '2');
    assert.equal(sql('SELECT count(*) FROM founding_ratifications WHERE source_draft_id IS NOT NULL'), '2');
    await json(fetch(setup + grants + '/' + policyGrant.id + '/suggestions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + tokens.api, 'Content-Type': 'application/json', 'Idempotency-Key': mcpKey },
      body: JSON.stringify(policySuggestion),
    }), 404);
    await context.clearCookies({ name: 'teamseed_setup_session' });
    assert.equal((await read<Snapshot>(drafts + '/' + d2)).draft.draftNumber, 2);
    await page.getByRole('link', { name: 'Read founding draft 7' }).click();
    await expect(page.getByRole('heading', { name: 'Draft 7' })).toBeVisible();
    await otherRead(drafts + '/' + d2, 401);
    passed = true;
  } finally {
    await browser.close();
    await provider.removeUsers();
    if (passed) await visuals.finish(true);
    else await visuals.finish(false).catch(() => {});
  }
});
