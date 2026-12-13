import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import type { FoundingReceipt } from '../../packages/founding/src/model.ts';
import { csrfForRequest } from '../../packages/access/src/browser-sessions.ts';
import { sitePath } from '../../packages/contracts/src/site.ts';
import { captureAmendment } from '../visual/amendment-review-captures.mts';
import { sql } from '../visual/db.mts';
import { read, write, prepare } from './founding-governance.mts';
import { provisionNeutralMcpToken, provisionNeutralParticipant } from './neutral-fixture.ts';
import { sandboxMcpClient } from './live-clients.ts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN!;

export async function configureAmendmentRule(page: Page, origin: string) {
  await page.goto(origin + '/setup?step=voting-policy');
  await page.getByText('Abstentions, ties, and members in multiple chambers', { exact: true }).click();
  await page.locator('summary').filter({ hasText: /^Bylaw amendments$/ }).click();
  await page.getByRole('checkbox', { name: 'Use amendment-specific chamber consent' }).check();
  for (const key of ['customer', 'supplier', 'investor']) {
    await page.getByLabel('Amendment chamber to edit').selectOption(key);
    await page.getByLabel('Amendment vote weights').selectOption('eligible_capital_interest');
  }
  await page.getByRole('checkbox', { name: 'Enable caretaker activation' }).check();
  await expect(page.getByLabel('Minimum eligible members per chamber')).toHaveValue('1');
  await expect(page.getByLabel('Amendment approval comparison')).toHaveValue('more_than');
  await expect(page.getByLabel('Amendment approval (%)')).toHaveValue('50');
  await captureAmendment(page, 'setup-amendment-rule');
  await page.getByRole('button', { name: 'Test with sample votes', exact: true }).click();
  await page.getByLabel('Rule to test').selectOption('caretaker');
  await page.getByLabel('Sample date and time').fill('2026-12-12T15:30');
  await page.getByRole('button', { name: 'Test policy', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Quorum was not met in this test' })).toBeVisible();
  await expect(page.getByText(/Required chambers None/)).toBeVisible();
  await captureAmendment(page, 'setup-amendment-sandbox');
  await page.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Voting configuration approval', exact: true })).toBeVisible();
}

export async function verifyAmendmentWorkflow(browser: Browser, owner: BrowserContext, page: Page, receipt: FoundingReceipt,
  provider: typeof import('../visual/scenarios/provider-fixture.mts')) {
  const initial = await read(owner, 'getBylawAmendmentCaretaker');
  assert.equal(initial.policyVersionId, receipt.policy.versionId);
  assert.deepEqual(initial.caretaker.assessment.requiredClasses, []);
  assert.equal(initial.caretaker.startsAt, receipt.recordedAt);
  assert.equal(initial.caretaker.commencement, null);
  const policy = await read(owner, 'getVotingPolicy', { path: { policyVersionId: receipt.policy.versionId } });
  assert.equal(policy.rules.bylawAmendment.chambers.find(chamber => chamber.class === 'employee').weightBy, 'eligible_member');
  const regular = await prepare(owner, receipt.policy, { summary: 'A voting policy text revision.',
    bodyMarkdown: '## Approval\nThe approved ordinary and amendment rules apply.', rules: policy.rules });
  assert.equal(regular.preview.amendmentConsent, undefined);
  const prepared = await prepare(owner, receipt.bylaws, { summary: 'Clarify the record of caretaker activity.',
    bodyMarkdown: '## Caretaker records\nRecord the relevant governing decisions.' });
  assert.deepEqual(prepared.preview.amendmentConsent.requiredClasses, []);
  assert.equal(sql('SELECT count(*) FROM bylaw_caretaker_activations;'), '0');

  const voter = await provisionNeutralParticipant({ firstName: 'Bylaw', lastName: 'Voter' });
  // The same holder qualified, departed, and returned. Delayed processing must find the first active period.
  const activation = new Date(Date.parse(receipt.recordedAt) + 1).toISOString();
  sql(`INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,effective_at,updated_at)
    SELECT 'audit-amendment-former',workspace_id,'${voter.participantId}','investor','active','teamseed_invitation','${activation}','${activation}'
    FROM installation_workspace;
    INSERT INTO membership_capital_interests VALUES ('audit-amendment-former','${activation}',1,'Historical voting capital');
    UPDATE memberships SET state='revoked',updated_at=clock_timestamp() WHERE id='audit-amendment-former';`);
  const historical = await read(owner, 'getBylawAmendmentCaretaker');
  const investor = historical.caretaker.chambers.find(chamber => chamber.class === 'investor');
  assert.equal(investor.eligibleMembers, 0);
  assert.equal(investor.activatedAt, activation);
  assert.deepEqual(historical.caretaker.assessment.requiredClasses, ['investor']);
  await page.goto(origin + sitePath('document-revision', { documentId: receipt.policy.documentId }));
  await page.locator('summary').filter({ hasText: /^Voting settings$/ }).click();
  await expect(page.getByText('Bylaw amendments', { exact: true })).toBeVisible();
  await captureAmendment(page, 'policy-amendment-editor');
  const preparationPath = sitePath('proposal-review', prepared.path);
  await page.goto(origin + preparationPath + '?' + new URLSearchParams({ tab: 'ballot', candidateVersionId: prepared.candidate.id }));
  await expect(page.getByRole('region', { name: 'Bylaw amendment consent', exact: true })).toBeVisible();
  await captureAmendment(page, 'projected-chamber-consent');
  const voterContext = await browser.newContext({ viewport: { width: 390, height: 854 }, locale: 'en-US' });
  try {
    sql("UPDATE memberships SET state='active',updated_at=clock_timestamp() WHERE id='audit-amendment-former';");
    const memberPage = await voterContext.newPage();
    await memberPage.goto(origin + '/sign-in');
    await memberPage.getByRole('link', { name: 'Use your cooperative account', exact: true }).click();
    await provider.signIntoProvider(memberPage, voter);
    await expect.poll(async () => (await voterContext.request.get(origin + '/api/v1/voting-policy/caretaker')).status()).toBe(403);
    const pinned = { policyVersionId: policy.id, candidateVersionId: prepared.candidate.id };
    const closesAt = new Date(Date.now() + 12_000).toISOString();
    const ballot = await write(owner, 'openBallot', { ...pinned, opensAt: new Date().toISOString(), closesAt, effectiveAtIfAdopted: closesAt }, 201, prepared.path);
    const ballotPath = { ballotId: ballot.id };
    const detail = await read(voterContext, 'getBallot', { path: ballotPath });
    assert.deepEqual(detail.amendmentConsent.requiredClasses, ['investor']);
    assert.deepEqual(detail.amendmentConsent.exemptClasses, ['employee', 'customer', 'supplier']);
    assert.equal(detail.amendmentConsent.status, 'frozen');
    assert.equal(detail.amendmentConsent.asOf, ballot.opensAt);
    assert.deepEqual(detail.slots.map(slot => [slot.class, slot.weight]), [['investor', '1']]);
    await memberPage.goto(origin + ballot.path);
    await expect(memberPage.getByRole('region', { name: 'Bylaw amendment consent', exact: true })).toContainText('Investors');
    await captureAmendment(memberPage, 'frozen-chamber-consent');
    await write(voterContext, 'castVote', { candidateVersionId: pinned.candidateVersionId, participationId: detail.slots[0].id, choice: 'approve' }, 200, ballotPath);

    sql(`INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,effective_at,updated_at)
      SELECT 'audit-amendment-employee',workspace_id,'${receipt.recordedById}','employee','active','employee_system',clock_timestamp(),clock_timestamp()
      FROM installation_workspace;`);
    const evolved = await read(owner, 'getBylawAmendmentCaretaker');
    assert.deepEqual(evolved.caretaker.assessment.requiredClasses, ['employee', 'investor']);
    assert.deepEqual((await read(owner, 'getBallot', { path: ballotPath })).amendmentConsent, detail.amendmentConsent);

    await page.goto(origin + sitePath('admin-policies'));
    await expect(page.getByRole('heading', { name: 'Bylaw amendment caretaker', exact: true })).toBeVisible();
    await captureAmendment(page, 'caretaker-commencement');
    const record = { policyVersionId: policy.id, commencedAt: receipt.recordedAt, reference: 'Initial trading ledger entry' };
    const key = randomUUID();
    const endpoint = origin + '/api/v1/voting-policy/caretaker/commencement';
    const cookie = (await owner.cookies()).map(item => item.name + '=' + item.value).join('; ');
    const csrf = csrfForRequest(new Request(endpoint, { headers: { Cookie: cookie } }))!;
    const submitCommencement = (from = origin, replay = key, data = record) => owner.request.post(endpoint, { data,
      headers: { Origin: from, 'X-CSRF-Token': csrf, 'Idempotency-Key': replay } });
    assert.equal((await submitCommencement('https://other.example')).status(), 403);
    const recorded = await submitCommencement();
    assert.equal(recorded.status(), 200, await recorded.text());
    assert.equal(recorded.headers()['cache-control'], 'private, no-store');
    assert.deepEqual(await (await submitCommencement()).json(), await recorded.json());
    assert.equal((await submitCommencement(origin, randomUUID())).status(), 409);
    await page.reload();
    await expect(page.getByText(record.reference, { exact: true })).toBeVisible();

    await expect.poll(async () => (await read(owner, 'getBallot', { path: ballotPath })).ballot.state).toBe('closed');
    const closed = await read(owner, 'getBallot', { path: ballotPath });
    assert.equal(closed.finalizationPreview.outcome, 'adopted');
    assert.equal(closed.finalizationPreview.bylawApprovalEvidenceRequired, true);
    await write(owner, 'finalizeBallot', pinned, 422, ballotPath);
    assert.equal((await read(owner, 'getBallot', { path: ballotPath })).ballot.state, 'closed');
    await page.goto(origin + ballot.path);
    await page.getByLabel('Approval evidence reference').fill('Verified separate member approval, fixture item 8');
    await captureAmendment(page, 'finalize-bylaw-amendment');
    await page.getByRole('checkbox', { name: /verified the required separate member approvals/i }).check();
    await page.getByRole('button', { name: 'Finalize ballot', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Separate member approvals', exact: true })).toBeVisible();
    await captureAmendment(page, 'bylaw-amendment-decision');
    const decisionId = new URL(page.url()).pathname.split('/').at(-1);
    const decision = await read(owner, 'getDecision', { path: { decisionId } });
    assert.equal(decision.adoptedVersionId, pinned.candidateVersionId);
    assert.equal(decision.bylawApprovalEvidence.confirmedBy, receipt.recordedById);
    assert.deepEqual(decision.amendmentConsent, detail.amendmentConsent);
    const memberDecision = await read(voterContext, 'getDecision', { path: { decisionId } });
    assert.deepEqual(memberDecision.amendmentConsent, detail.amendmentConsent);
    assert.equal(memberDecision.bylawApprovalEvidence, undefined);

    await write(owner, 'createAgentGrant', { agentId: 'sponsored-drafter', scopes: ['decisions:read'],
      targetIds: [receipt.bylaws.documentId], expiresAt: new Date(Date.now() + 600000).toISOString() }, 201);
    const { client, transport } = sandboxMcpClient(await provisionNeutralMcpToken());
    try {
      await client.connect(transport);
      assert.ok((await client.listTools()).tools.every(tool => !/caretak|commencement|finalize_ballot/i.test(tool.name)));
      const response = await client.callTool({ name: 'teamseed_get_decision', arguments: { decisionId } });
      assert.equal(response.isError ?? false, false, JSON.stringify(response.structuredContent));
      const exact = response.structuredContent!.result as typeof memberDecision;
      assert.equal(exact.bylawApprovalEvidence, undefined);
      assert.deepEqual(exact.amendmentConsent, detail.amendmentConsent);
      const resource = await client.readResource({ uri: decision.citationUri });
      assert.deepEqual(JSON.parse(resource.contents[0].text as string), exact);
    } finally { await client.close(); }
  } finally { await voterContext.close(); }
}
