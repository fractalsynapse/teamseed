import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { foundingAuditStack, provisionFoundingService } from './founding-test-identity.mts';
import { setupDocuments, founder } from './founding-setup-fixture.mts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import { withReferenceTime } from '../visual/reference-time.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN!;
test('founder authorizes an agent and reviews both founding documents', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse', timeout: 170_000,
}, async () => {
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const tokens = await provisionFoundingService(provider.identityAdmin, { scope: 'setup:draft:suggest', environment: 'TEAMSEED_FOUNDING_DRAFT_AGENTS',
    id: 'founding_assistant', label: 'Founding drafting assistant' });
  const visuals = await foundingCaptures('founding-setup', 'agent-handoff');
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  let passed = false;
  async function exercise() {
    const operator = await provider.addUser('teamseed', { ...founder, nickname: 'founding-reviewer' });
    const context = await browser.newContext({ viewport: { width: 1440, height: 868 }, locale: 'en-US', timezoneId: 'America/New_York' });
    const page = await context.newPage();
    await page.goto(origin + '/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, operator);
    await page.getByLabel('Setup credential').fill(foundingAuditStack('exec', '-T', 'app', 'npm', 'run', '--silent', 'setup:credential'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await expect(page.getByLabel('Cooperative name')).toBeVisible();
    const api = origin + '/api/v1/installation/setup';
    const initial = await (await context.request.get(api)).json();
    const save = async (revision, draft) => {
      const result = await context.request.put(api + '/draft', { data: { expectedRevision: revision, draft },
        headers: { Origin: origin, 'X-CSRF-Token': initial.csrfToken, 'Idempotency-Key': randomUUID() } });
      assert.equal(result.status(), 200, await result.text());
      return result.json();
    };
    const fullDraft = setupDocuments();
    const partial = await save(initial.revision, { organizationName: fullDraft.organizationName, chambers: fullDraft.chambers });
    const saved = await save(partial.revision, fullDraft);
    await page.goto(origin + '/setup?step=documents&handoff=1');
    await expect(page.getByRole('heading', { name: 'Authorize a drafting agent' })).toBeVisible();
    await visuals.capture(page, 'authorize', 'verified founding claim owner', 'Choose the provisioned agent and both document types');
    await page.getByRole('button', { name: 'Authorize agent' }).click();
    await expect(page.getByRole('button', { name: 'Copy connection brief' })).toBeVisible();
    await visuals.capture(page, 'connection-ready', 'verified founding claim owner', 'Authorize one submission and inspect its connection actions');
    const { grant } = await (await context.request.get(api + '/draft-handoff')).json();
    const bylaws = { ...fullDraft.bylaws, summary: 'Membership and admission authority.',
      bodyMarkdown: '## Membership\nThe cooperative admits members through its registered chambers. The Membership administrator reviews applications from eligible growers.' };
    const policy = { ...fullDraft.policy.document, summary: 'Weighted shares and thresholds for regular ballots.',
      bodyMarkdown: '## Approval\nRegular ballots use weighted chamber shares. Growers hold a 60% share and Local shops a 40% share.' };
    const rules = structuredClone(fullDraft.policy.rules);
    rules.chambers[0].approval = { ...rules.chambers[0].approval, basisPoints: 6700 };
    const payload = { bylaws: { baseDraftId: saved.documentDrafts.bylaws, document: bylaws },
      policy: { baseDraftId: saved.documentDrafts.voting_policy, document: policy, rules } };
    const submit = () => fetch(api + '/draft-grants/' + grant.id + '/suggestions', { method: 'POST',
      headers: { Authorization: 'Bearer ' + tokens.api, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(payload) });
    const submitted = process.env.TEAMSEED_FOUNDING_HANDOFF_VISUAL ? await withReferenceTime('2026-12-08T15:06:00Z', submit) : await submit();
    assert.equal(submitted.status, 201, await submitted.text().catch(() => ''));
    const handoff = await (await context.request.get(api + '/draft-handoff')).json();
    await page.getByRole('button', { name: 'Check for suggestion' }).click();
    await expect(page.getByRole('link', { name: 'Review latest suggestion' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to founding documents' }).click();
    await expect(page.getByRole('link', { name: 'Review suggestion' })).toBeVisible();
    await expect(page.getByLabel('Ratified on')).toHaveCount(0);
    await expect(page.getByLabel('Ratification reference')).toHaveCount(0);
    await visuals.capture(page, 'documents-suggestion-ready', 'verified founding claim owner', 'Find the suggestion in Founding documents');
    await page.getByRole('link', { name: 'Review suggestion' }).click();
    await expect(page.getByRole('button', { name: 'Use bylaws in editor' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp('handoff=' + handoff.suggestion.receipt.id));
    await visuals.capture(page, 'review-bylaws', 'verified founding claim owner', 'Review complete suggested bylaws');
    await page.getByRole('navigation', { name: 'Suggested documents' }).getByRole('link', { name: 'Initial voting policy' }).click();
    await expect(page.getByRole('button', { name: 'Use initial voting policy in editor' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Growers approval/ })).toContainText('67%');
    await visuals.capture(page, 'review-voting-policy', 'verified founding claim owner', 'Review exact policy text and structured rules');
    await page.getByRole('button', { name: 'Use initial voting policy in editor' }).click();
    await expect(page.getByRole('button', { name: 'Save and review' })).toBeVisible();
    assert.deepEqual((await (await context.request.get(api)).json()).documentDrafts, saved.documentDrafts);
    passed = true;
  }
  try {
    if (process.env.TEAMSEED_FOUNDING_HANDOFF_VISUAL) await withReferenceTime('2026-12-08T15:00:00Z', exercise);
    else await exercise();
  } finally {
    await browser.close();
    await provider.removeUsers();
    if (passed) await visuals.finish(true);
    else await visuals.finish(false).catch(() => {});
  }
});
