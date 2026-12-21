import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sitePath } from '../../../packages/ui/src/site/routes.ts';
import { sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';
import { captureHome } from './capture-home.ts';
import { withProfileNames } from '../../visual/profile-names.ts';
import { formerRepresentative } from '../../visual/scenarios/former-representative.mts';

if (process.env.TEAMSEED_CAPTURE_AFFILIATION === '1') {
  test.use({ channel: 'chromium', launchOptions: { args: ['--hide-scrollbars', '--disable-gpu'] } });
}

const operation = (id: string, parameters: Record<string, string>) => expandPath(apiEndpoint(id), parameters);

async function deliberation(author: Page, operator: Page, title: string) {
  await signIn(author, '/work/knowledge/new');
  await author.getByLabel('Document type').selectOption('guide');
  await author.getByLabel('Title', { exact: true }).fill(title);
  await author.getByLabel('Section text').fill('Give new applicants a single point of contact.');
  await author.getByLabel('Summary', { exact: true }).fill('Explain the onboarding contact.');
  await author.getByLabel('Why are you proposing this?').fill('Let members review this guide.');
  await author.getByRole('button', { name: 'Send for review' }).click();
  await expect(author.getByText('In review', { exact: true })).toBeVisible();
  const review = new URL(author.url());
  const proposalId = review.pathname.split('/').at(-2)!;
  const candidateVersionId = review.searchParams.get('candidateVersionId')!;
  const reviewPath = review.pathname + review.search;
  await signIn(operator, reviewPath, 'operator');
  await operator.getByRole('button', { name: 'Open deliberation' }).click();
  await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
  return { proposalId, candidateVersionId, reviewPath };
}

async function browserTime(page: Page, ahead: number) {
  return page.evaluate((milliseconds) => {
    const date = new Date(Date.now() + milliseconds);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }, ahead);
}

test('a supplier casts through the sandbox ballot reader, opens a private receipt, and retains it after cancellation', async ({ page, browser, baseURL, isMobile }, info) => {
  test.skip(isMobile, 'This exercises one live ballot, with both widths reviewed on its member page.');
  const operator = await browser.newPage({ baseURL });
  const supplier = await browser.newPage({ baseURL });
  try {
    const title = `Onboarding contact ${randomUUID().slice(0, 8)}`;
    const proposal = await deliberation(page, operator, title);
    await operator.goto(proposal.reviewPath);
    await operator.getByRole('link', { name: 'Prepare ballot' }).click();
    await operator.getByRole('radio', { name: 'Open now' }).check();
    await operator.getByLabel('Voting closes', { exact: true }).fill(await browserTime(operator, 3_600_000));
    await operator.getByLabel('Effective if adopted', { exact: true }).fill(await browserTime(operator, 7_200_000));
    await operator.getByRole('button', { name: 'Open ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Manage ballot' })).toBeVisible();
    const tally = '1 section affected · 0 changed · 1 added · 0 removed · 0 moved';
    const managedCandidate = operator.getByRole('region', { name: 'Pinned candidate' });
    await expect(managedCandidate).toContainText(tally);
    const policyLabel = 'Cooperative voting policy · v1';
    const policyId = 'ver_cooperative_voting_policy_1';
    const policyPath = sitePath('document-version', { documentId: 'doc_cooperative_voting_policy', versionId: policyId });
    await expect(managedCandidate.getByRole('link', { name: policyLabel, exact: true })).toHaveAttribute('href', policyPath);
    const ballot = new URL(operator.url());
    const ballotId = ballot.pathname.split('/').at(-1)!;
    await signIn(supplier, '/work/account', 'supplier');
    const priority = supplier.getByRole('region', { name: `Vote on the ${title} revision` });
    await expect(priority.getByRole('link', { name: 'Review ballot' })).toHaveAttribute('href', ballot.pathname);
    await expect(priority.locator('time')).toBeVisible();
    await expect(priority).toContainText('Supplier chamber · Northline Systems');
    const read = await supplier.request.get(operation('getBallot', { ballotId }));
    expect(read.status()).toBe(200);
    expect(await read.json()).toMatchObject({ ballot: { policyVersionId: policyId }, policy: { id: policyId, path: policyPath }, policyEditionNumber: 1 });
    await supplier.setViewportSize({ width: 1440, height: 868 });
    await supplier.goto(ballot.pathname);
    const rules = supplier.getByRole('region', { name: 'Voting rules' });
    const policyLink = rules.getByRole('link', { name: policyLabel, exact: true });
    await expect(policyLink).toHaveAttribute('href', policyPath);
    await supplier.setViewportSize({ width: 390, height: 844 });
    await supplier.goto('/work');
    const homePriority = supplier.getByRole('region', { name: 'Voting open' });
    await expect(homePriority).toContainText('Candidate v1 · Supplier chamber · Northline Systems');
    await captureHome(supplier, info, 'default');
    await homePriority.getByRole('link', { name: 'Review ballot' }).click();
    await expect(policyLink).toHaveAttribute('href', policyPath);
    await expect(supplier.getByRole('link', { name: '← Proposal', exact: true }))
      .toHaveAttribute('href', sitePath('proposal', { proposalId: proposal.proposalId }));
    const candidate = supplier.getByRole('region', { name: 'What you’re voting on' });
    await expect(candidate).toContainText(tally);
    await candidate.getByRole('link', { name: 'Review the section change', exact: true }).click();
    await expect(supplier).toHaveURL(new RegExp(`/versions/${proposal.candidateVersionId}\\?tab=changes$`));
    await expect(supplier.getByRole('region', { name: 'Document changes' })).toContainText(tally);
    await supplier.goBack();
    const voting = supplier.getByRole('region', { name: 'Your vote' });
    await expect(voting).toContainText('Representing Northline Systems');
    await expect(voting.getByText('1 vote', { exact: true })).toBeVisible();
    await expect(voting.getByText('40%', { exact: true })).toBeVisible();
    await supplier.setViewportSize({ width: 390, height: 844 });
    const choices = voting.getByRole('group', { name: 'Your choice' });
    const placements = await choices.getByRole('radio').evaluateAll((options) => options.map((option) => option.getBoundingClientRect().top));
    expect(placements).toHaveLength(3);
    expect(placements[0]).toBeLessThan(placements[1]);
    expect(placements[1]).toBeLessThan(placements[2]);
    await expect(supplier.getByRole('region', { name: 'Voting rules' })).toContainText('Only approve and reject votes enter the approval rate.');
    await supplier.getByRole('radio', { name: 'Approve v1' }).check();
    await supplier.getByRole('button', { name: 'Cast vote' }).click();
    await expect(supplier.getByRole('status')).toContainText('Vote received');
    await supplier.reload();
    await expect(voting).toContainText('Vote received');
    await expect(voting.locator('time')).toBeVisible();
    await supplier.getByRole('link', { name: 'Open vote receipt' }).click();
    await expect(supplier.getByRole('heading', { name: 'Vote receipt' })).toBeVisible();
    await expect(supplier.getByRole('region', { name: 'Private receipt' })).toContainText('Supplier chamber · Northline Systems');
    const receipt = new URL(supplier.url());
    await supplier.goto('/work');
    const received = supplier.getByRole('region', { name: 'Vote received' });
    await expect(received).toContainText('Candidate v1 · Supplier chamber · Northline Systems');
    await expect(received.getByRole('link', { name: 'View vote receipt' })).toHaveAttribute('href', receipt.pathname);
    await captureHome(supplier, info, 'vote-received');
    await supplier.goto('/work/account');
    await expect(priority).toHaveCount(0);
    await supplier.goto(receipt.pathname);
    await expect(supplier.getByRole('link', { name: 'Return to ballot' })).toHaveAttribute('href', ballot.pathname);
    const receiptId = receipt.pathname.split('/').at(-1)!;
    const receiptEndpoint = operation('getVoteReceipt', { ballotId, receiptId });
    const own = await supplier.request.get(receiptEndpoint);
    expect(own.status()).toBe(200);
    expect(await own.json()).not.toHaveProperty('choice');
    expect((await operator.request.get(receiptEndpoint)).status()).toBe(404);
    await operator.getByText('Review cancellation', { exact: true }).click();
    await operator.getByLabel('Reason for cancellation').fill('Check an intervening representation change.');
    await operator.getByRole('button', { name: 'Cancel ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Ballot cancelled' })).toBeVisible();
    await expect(operator.getByRole('region', { name: 'Voting rules' }).getByRole('link', { name: policyLabel, exact: true }))
      .toHaveAttribute('href', policyPath);
    await operator.getByRole('link', { name: 'Open deliberation' }).click();
    await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
    await supplier.reload();
    await expect(supplier.getByRole('heading', { name: 'Vote receipt' })).toBeVisible();
    expect((await (await operator.request.get(operation('getBallot', { ballotId }))).json()).ballot.state).toBe('cancelled');
    await supplier.goto('/work/governance/ballots');
    await supplier.getByLabel('Ballot state').selectOption('cancelled');
    await expect(supplier).toHaveURL(/\?state=cancelled$/);
    await expect(supplier.getByRole('link', { name: title, exact: true })).toBeVisible();
  } finally { await Promise.all([operator.close(), supplier.close()]); }
});

test('finalizing a closed sandbox ballot binds the exact read across browser, HTTP and MCP', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'This uses one dedicated sponsored MCP client.');
  const operator = await browser.newPage({ baseURL });
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  try {
    const title = `Sample no-quorum guide ${randomUUID().slice(0, 8)}`;
    const proposal = await deliberation(page, operator, title);
    const { proposal: stored } = await (await operator.request.get(operation('getProposal', { proposalId: proposal.proposalId }))).json();
    const preview = await (await operator.request.get(`${operation('previewBallot', { proposalId: proposal.proposalId })}?${new URLSearchParams({
      candidateVersionId: proposal.candidateVersionId,
    })}`)).json();
    await operator.goto('/work/account');
    const headers = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': await operator.locator('input[name="csrf"]').inputValue() };
    const opensAt = new Date();
    const closesAt = new Date(opensAt.getTime() + 3_000);
    const opened = await operator.request.post(operation('openBallot', { proposalId: proposal.proposalId }), { headers,
      data: { candidateVersionId: proposal.candidateVersionId, policyVersionId: preview.policy.id, opensAt: opensAt.toISOString(),
        closesAt: closesAt.toISOString(), effectiveAtIfAdopted: closesAt.toISOString() } });
    expect(opened.status()).toBe(201);
    const ballot = await opened.json();
    const exactBallot = operation('getBallot', { ballotId: ballot.id });
    await expect.poll(async () => (await (await operator.request.get(exactBallot)).json()).ballot?.state, { timeout: 10_000 }).toBe('closed');
    await operator.goto(ballot.path);
    const frozenTally = operator.getByRole('region', { name: 'Frozen tally' });
    await expect(frozenTally).toContainText('No quorum');
    await expect(operator.getByRole('region', { name: 'Review finalization' }).getByRole('link', { name: 'Cooperative voting policy · v1', exact: true })).toHaveAttribute('href', preview.policy.path);
    await operator.getByRole('button', { name: 'Finalize ballot' }).click();
    await expect(operator.getByRole('main').getByText('This is a sandbox decision.', { exact: true })).toBeVisible();
    await expect(operator.getByRole('region', { name: 'Vote result' })).toContainText('Quorum missed in Supplier, Customer, Employee, and Investor.');
    await expect(operator.getByRole('region', { name: 'Decision record' }).getByRole('link', { name: 'Review proposal and changes', exact: true }))
      .toHaveAttribute('href', new RegExp(`${proposal.proposalId}\\?candidateVersionId=${proposal.candidateVersionId}$`));
    const decisionId = new URL(operator.url()).pathname.split('/').at(-1)!;
    const decision = await (await operator.request.get(operation('getDecision', { decisionId }))).json();
    expect(decision).toMatchObject({ candidateVersionId: proposal.candidateVersionId, mode: 'sandbox', outcome: 'no_quorum', adoptedVersionId: null });
    const search = await operator.request.get(`${apiEndpoint('search')}?${new URLSearchParams({ kind: 'decision', q: title })}`);
    expect(search.status()).toBe(200);
    expect((await search.json()).items).toContainEqual(expect.objectContaining({ path: decision.path, target: { type: 'decision', id: decisionId } }));
    await page.goto('/work/account');
    const authorHeaders = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': await page.locator('input[name="csrf"]').inputValue() };
    const granted = await page.request.post(apiEndpoint('createAgentGrant'), { headers: authorHeaders,
      data: { agentId: 'sponsored-drafter', targetIds: [stored.documentId], scopes: ['decisions:read'], expiresAt: new Date(Date.now() + 120_000).toISOString() } });
    expect(granted.status()).toBe(201);
    const grant = await granted.json();
    try {
      await client.connect(transport);
      const listed = await client.callTool({ name: 'teamseed_list_decisions', arguments: { documentId: stored.documentId } });
      expect(listed.structuredContent).toMatchObject({ ok: true, result: { items: [decision] } });
      const read = await client.readResource({ uri: decision.citationUri });
      const content = read.contents[0];
      if (!content || !('text' in content)) throw new Error('Expected a JSON decision resource.');
      expect(JSON.parse(content.text)).toEqual(decision);
    } finally {
      await page.request.post(operation('revokeAgentGrant', { grantId: grant.id }), { headers: { ...authorHeaders, 'Idempotency-Key': randomUUID() },
        data: { expectedRevision: grant.revision, reason: 'End the decision read fixture.' } });
    }
  } finally { await Promise.all([operator.close(), client.close()]); }
});

test('Home and Account defer the choice when a participant has multiple voting capacities', async ({ page, browser, baseURL, isMobile }) => {
  const project = process.env.TEAMSEED_ACCEPTANCE_PROJECT;
  test.skip(isMobile || !project?.startsWith('teamseed-audit-'), 'A single disposable ballot freezes the added membership.');
  const representationId = `repr_parity_${randomUUID()}`;
  const sql = (command: string) => execFileSync('docker', ['compose', '-p', project!, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-c', command], { timeout: 10_000 });
  const operator = await browser.newPage({ baseURL });
  const supplier = await browser.newPage({ baseURL });
  try {
    sql(`INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source)
      VALUES ('org_fixture_customer', 'supplier-delegate', '${representationId}', now() - interval '1 minute', 'platfolio');
      INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason, created_at)
      VALUES ('${representationId}', 'mem_fixture_customer', 'org_fixture_customer', 'supplier-delegate', 'local-fixtures',
        'Verify a second eligible capacity.', now() - interval '1 minute')`);
    const title = `Capacity guide ${randomUUID().slice(0, 8)}`;
    const proposal = await deliberation(page, operator, title);
    await operator.goto(proposal.reviewPath);
    await operator.getByRole('link', { name: 'Prepare ballot' }).click();
    await operator.getByRole('radio', { name: 'Open now' }).check();
    await operator.getByLabel('Voting closes', { exact: true }).fill(await browserTime(operator, 3_600_000));
    await operator.getByLabel('Effective if adopted', { exact: true }).fill(await browserTime(operator, 7_200_000));
    await operator.getByRole('button', { name: 'Open ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Manage ballot' })).toBeVisible();
    await signIn(supplier, '/work/account', 'supplier');
    await expect(supplier.getByRole('region', { name: `Vote on the ${title} revision` })).toContainText('Choose your voting capacity on the ballot');
    await supplier.goto('/work');
    const card = supplier.getByRole('region', { name: 'Voting open' });
    await expect(card).toContainText('Choose your voting capacity on the ballot');
    await card.getByRole('link', { name: 'Review ballot' }).click();
    const ballot = supplier.getByRole('region', { name: 'Your vote' });
    await expect(ballot).toContainText('Customer chamber');
    await expect(ballot).toContainText('Supplier chamber');
    await operator.getByText('Review cancellation', { exact: true }).click();
    await operator.getByLabel('Reason for cancellation').fill('Finish the multiple capacity acceptance fixture.');
    await operator.getByRole('button', { name: 'Cancel ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Ballot cancelled' })).toBeVisible();
    await operator.getByRole('link', { name: 'Open deliberation' }).click();
    await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
  } finally {
    sql(`DELETE FROM membership_representations WHERE id = '${representationId}';
      DELETE FROM verified_organization_roles WHERE evidence_ref = '${representationId}'`);
    await Promise.all([operator.close(), supplier.close()]);
  }
});

test('a former representative reopens their exact receipt and only independently authorized activity', async ({ page, browser, baseURL, isMobile }, info) => {
  const project = process.env.TEAMSEED_ACCEPTANCE_PROJECT;
  test.skip(isMobile || !/^teamseed-audit-\d+$/.test(project ?? '') || project !== process.env.TEAMSEED_AUDIT_PROJECT,
    'One disposable ballot verifies the former representative at both viewport widths.');
  const operator = await browser.newPage({ baseURL });
  const otherMember = await browser.newPage({ baseURL });
  const holdingId = 'mem_fixture_supplier';
  const affiliationPath = sitePath('membership-request');
  const capture = process.env.TEAMSEED_CAPTURE_AFFILIATION === '1';
  const fixture = formerRepresentative;
  const atReference = <T>(time: string, operation: () => Promise<T>) => capture ? fixture.withTime(time, operation) : operation();
  const sql = (statement: string) => execFileSync('docker', ['compose', '-p', project!, 'exec', '-T', 'postgres', 'psql', '-U',
    'postgres', '-d', 'teamseed', '-v', 'ON_ERROR_STOP=1', '-c', statement], { timeout: 10000 });
  const account = async (view: Page) => {
    const response = await view.request.get(apiEndpoint('getSession'));
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('private, no-store');
    return response.json();
  };
  try {
    sql(`INSERT INTO workspace_participants (id, workspace_id, display_name)
      SELECT 'employee-author', workspace_id, 'Morgan Author' FROM installation_workspace ON CONFLICT (id) DO NOTHING;
      INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source)
      VALUES ('org_fixture_supplier', 'employee-author', 'former_representative_audit',
        ${capture ? "'2026-12-04T13:50:00Z'" : 'now()'}, 'platfolio')`);
    const proposal = capture ? await fixture.prepareCandidate(browser, page, operator)
      : await deliberation(page, operator, `Supplier receipt ${randomUUID().slice(0, 8)}`);
    await operator.goto('/work/account');
    const csrf = await operator.locator('input[name="csrf"]').inputValue();
    const operatorHeaders = () => ({ 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf });
    const createRepresentation = await operator.request.post(apiEndpoint('createRepresentation'), { headers: operatorHeaders(), data: {
      membershipId: holdingId, participantId: 'employee-author', reason: 'Prepare the disposable representation walkthrough.',
    } });
    expect(createRepresentation.status()).toBe(201);
    const representation = await createRepresentation.json();
    if (capture) sql(`UPDATE membership_representations SET created_at = '2026-12-04T13:55:00Z' WHERE id = '${representation.id}'`);

    const proposalPath = { proposalId: proposal.proposalId };
    const preview = await operator.request.get(`${operation('previewBallot', proposalPath)}?${new URLSearchParams({ candidateVersionId: proposal.candidateVersionId })}`);
    expect(preview.status()).toBe(200);
    const { policy } = await preview.json();
    const opensAt = capture ? fixture.opensAt : new Date().toISOString();
    const closesAt = capture ? fixture.closesAt : new Date(Date.now() + 3600000).toISOString();
    const opened = await atReference(fixture.opensAt, () => operator.request.post(operation('openBallot', proposalPath), { headers: operatorHeaders(), data: {
      candidateVersionId: proposal.candidateVersionId, policyVersionId: policy.id, opensAt, closesAt, effectiveAtIfAdopted: closesAt,
    } }));
    expect(opened.status()).toBe(201);
    const ballot = await opened.json();
    const ballotPath = { ballotId: ballot.id };
    const detail = await atReference(fixture.votesAt, async () => (await page.request.get(operation('getBallot', ballotPath))).json());
    const slot = detail.slots.find((slot: { class: string }) => slot.class === 'supplier');
    expect(slot?.state).toBe('eligible');
    await page.goto('/work/account');
    const authorToken = await page.locator('input[name="csrf"]').inputValue();
    const cast = await atReference(fixture.votesAt, () => page.request.post(operation('castVote', ballotPath), {
      headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': authorToken },
      data: { candidateVersionId: proposal.candidateVersionId, participationId: slot.id, choice: 'approve' },
    }));
    expect(cast.status()).toBe(200);
    const receipt = await cast.json();
    const endpoint = operation('getVoteReceipt', { ballotId: ballot.id, receiptId: receipt.id });
    const withdrawn = await operator.request.post(operation('revokeRepresentation', { representationId: representation.id }), {
      headers: operatorHeaders(), data: { expectedRevision: representation.revision, reason: 'End voting representation while affiliation continues.' },
    });
    expect(withdrawn.status()).toBe(200);

    const affiliation = async () => (await account(page)).membershipAffiliations.find((item: { membershipId: string }) => item.membershipId === holdingId);
    expect(await affiliation()).toEqual({ membershipId: holdingId, class: 'supplier', organizationName: 'Northline Systems',
      representationEndedAt: expect.any(String), priorVoteReceipt: { ballotId: ballot.id, receiptId: receipt.id,
        candidateNumber: detail.candidate.number, path: receipt.path } });
    await signIn(otherMember, affiliationPath, 'supplier');
    expect((await otherMember.request.get(endpoint)).status()).toBe(404);
    expect((await operator.request.get(endpoint)).status()).toBe(404);
    expect((await account(otherMember)).membershipAffiliations).not.toContainEqual(expect.objectContaining({ membershipId: holdingId }));

    sql(`INSERT INTO platfolio_activity_authorizations (membership_id, participant_id, authorized, checked_at, evidence_ref)
      VALUES ('mem_fixture_customer', 'employee-author', TRUE, clock_timestamp(), 'audit_other_holding'),
        ('mem_fixture_supplier', 'customer-delegate', TRUE, clock_timestamp(), 'audit_other_participant')`);
    expect(await affiliation()).not.toHaveProperty('platfolioActivity');
    sql(`INSERT INTO platfolio_activity_authorizations (membership_id, participant_id, authorized, checked_at, evidence_ref)
      VALUES ('mem_fixture_supplier', 'employee-author', TRUE, clock_timestamp(), 'audit_independent_source_consent')`);
    expect((await affiliation()).platfolioActivity).toMatchObject({ sync: { state: 'delayed', checkedAt: '2026-12-04T16:00:00.000Z' },
      asOf: '2026-12-04T14:10:00.000Z', periodStart: '2026-01-01T05:00:00.000Z', netSpend: null,
      netIncome: [{ amount: '6120.00', currency: 'USD' }], publicContributions: 12, level: { label: 'Sample Level 2' } });
    expect((await account(page)).memberships).not.toContainEqual(expect.objectContaining({ id: holdingId }));
    if (capture) {
      sql(`UPDATE membership_representations SET revoked_at = '${fixture.authorityEndedAt}' WHERE id = '${representation.id}'`);
      fixture.stageCurrentMembership();
    }
    const endedAt = (await affiliation()).representationEndedAt;
    const reviewAffiliation = async () => {
      const viewports = capture ? await fixture.viewports() : [{ width: 1440, height: 868 }, { width: 390, height: 844 }];
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        await page.goto(affiliationPath);
        const card = page.getByRole('region', { name: 'Organization affiliations' });
        await expect(card).toContainText('Affiliation only');
        await expect(card).toContainText('Representation ended');
        await expect(card.locator(`time[datetime="${endedAt}"]`)).toBeVisible();
        await expect(card.getByText('Member since', { exact: true })).toHaveCount(0);
        await expect(card).toContainText('$6,120');
        await expect(card).toContainText('Public contributions');
        await expect(card.locator('time[datetime="2026-12-04T14:10:00.000Z"]')).toBeVisible();
        const link = card.getByRole('link', { name: `View your v${detail.candidate.number} vote receipt` });
        await expect(link).toHaveAttribute('href', receipt.path);
        await expect(page.getByRole('link', { name: 'Open supplier chamber' })).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
        if (capture) {
          await expect(page.getByRole('link', { name: 'Account for Avery Chen' })).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: info.outputPath(`representation-changed-${viewport.width}.png`), animations: 'disabled', scale: 'css' });
        }
        await link.click();
        await expect(page.getByRole('region', { name: 'Private receipt' })).toContainText('Supplier chamber · Northline Systems');
        expect(await (await page.request.get(endpoint)).json()).not.toHaveProperty('choice');
      }
    };
    if (capture) await atReference(fixture.authorityEndedAt, () => withProfileNames({ 'employee-author': 'Avery Chen' }, reviewAffiliation));
    else await reviewAffiliation();
    sql(`UPDATE platfolio_activity_authorizations SET authorized = FALSE, checked_at = clock_timestamp()
      WHERE membership_id = 'mem_fixture_supplier' AND participant_id = 'employee-author'`);
    const revoked = await affiliation();
    expect(revoked).not.toHaveProperty('platfolioActivity');
    expect(revoked.priorVoteReceipt.path).toBe(receipt.path);
    await page.goto(affiliationPath);
    await expect(page.getByRole('region', { name: 'Organization affiliations' })).not.toContainText('$6,120');
    await expect(page.getByRole('link', { name: `View your v${detail.candidate.number} vote receipt` })).toBeVisible();
    sql(`UPDATE verified_organization_roles SET revoked_at = clock_timestamp() WHERE organization_id = 'org_fixture_supplier'
      AND participant_id = 'employee-author' AND evidence_ref = 'former_representative_audit'`);
    expect(await affiliation()).toBeUndefined();
    expect((await page.request.get(endpoint)).status()).toBe(200);
  } finally {
    if (capture) fixture.restoreCurrentMembership();
    sql(`DELETE FROM membership_representations WHERE membership_id = 'mem_fixture_supplier' AND participant_id = 'employee-author';
      DELETE FROM verified_organization_roles WHERE evidence_ref = 'former_representative_audit';
      DO $$ BEGIN IF to_regclass('platfolio_activity_authorizations') IS NOT NULL THEN
        DELETE FROM platfolio_activity_authorizations WHERE evidence_ref IN ('audit_independent_source_consent', 'audit_other_holding', 'audit_other_participant');
      END IF; END $$;`);
    await Promise.all([operator.close(), otherMember.close()]);
  }
});
