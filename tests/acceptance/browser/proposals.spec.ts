import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

const documentId = 'doc_supplier_onboarding';
const baseVersionId = 'ver_supplier_onboarding_3';

test('a scoped agent hands the exact candidate to its sponsor and a reviewer returns and opens that candidate', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'This end-to-end proof writes with one dedicated sponsored OAuth client.');
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const writeHeaders = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf };
  const grantResponse = await page.request.post(apiEndpoint('createAgentGrant'), {
    headers: writeHeaders, data: { agentId: 'sponsored-drafter', targetIds: [documentId, 'doc_improve_supplier_participation'],
      scopes: ['knowledge:draft', 'proposals:read', 'proposals:draft', 'arguments:read'], expiresAt: new Date(Date.now() + 60_000 * 15).toISOString() },
  });
  expect(grantResponse.status()).toBe(201);
  const grant = await grantResponse.json();
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  const sponsor = await browser.newPage({ baseURL });
  const reviewer = await browser.newPage({ baseURL });
  const member = await browser.newPage({ baseURL });
  try {
    await client.connect(transport);
    const edition = await client.callTool({ name: 'teamseed_draft_version', arguments: {
      documentId, baseVersionId, idempotencyKey: randomUUID(), title: 'Supplier onboarding', summary: 'Clarify handoffs and reporting.',
      bodyMarkdown: '## Onboarding commitment\n\nReview complete applications within 15 business days.\n\n## Application follow-up\n\nConfirm receipt within two business days.\n\n## Measurement and reporting\n\nUse the target that applied at the time of the observation.',
      measureTargetChanges: [{ measureId: 'measure_supplier_review_duration', target: '10' }],
      links: [{ relation: 'serves_goal', target: { type: 'document', id: 'doc_improve_supplier_participation', versionId: 'ver_improve_supplier_participation_1' } }],
    } });
    expect(edition.isError).not.toBe(true);
    const { result: saved } = edition.structuredContent as { result: { id: string } };
    const draft = await client.callTool({ name: 'teamseed_draft_proposal', arguments: {
      documentId, baseVersionId, candidateVersionId: saved.id, idempotencyKey: randomUUID(), title: 'Supplier onboarding review',
      rationale: 'Show an exact candidate and give reviewers enough context to examine the changes.',
    } });
    expect(draft.isError).not.toBe(true);
    const { result: proposal } = draft.structuredContent as { result: { id: string; candidateVersionId: string; reviewPath: string; path: string } };
    expect(proposal.candidateVersionId).toBe(saved.id);
    await signIn(member, '/work/account', 'supplier');
    const detailPath = expandPath(apiEndpoint('getProposal'), { proposalId: proposal.id });
    const versionPath = (versionId: string) => expandPath(apiEndpoint('getDocumentVersion'), { documentId, versionId });
    const agentRead = await client.callTool({ name: 'teamseed_get_proposal', arguments: { proposalId: proposal.id } });
    expect(agentRead.isError).not.toBe(true);
    const httpRead = await page.request.get(detailPath, { headers: { Authorization: `Bearer ${await sponsoredToken('api')}` } });
    expect(httpRead.status()).toBe(200);
    expect(agentRead.structuredContent).toEqual({ ok: true, result: await httpRead.json() });
    expect((await member.request.get(detailPath)).status()).toBe(404);
    expect((await member.request.get(versionPath(saved.id))).status()).toBe(404);
    await signIn(sponsor, proposal.reviewPath);
    await expect(sponsor.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
    await expect(sponsor.getByRole('heading', { name: 'Application follow-up', exact: true })).toBeVisible();
    await sponsor.getByRole('link', { name: 'Full document' }).click();
    await expect(sponsor.getByText('Confirm receipt within two business days.', { exact: true })).toBeVisible();
    await sponsor.getByRole('button', { name: 'Send for review' }).click();
    await expect(sponsor.getByText('In review', { exact: true })).toBeVisible();

    await signIn(reviewer, proposal.reviewPath, 'operator');
    await reviewer.getByText('Request changes', { exact: true }).click();
    await reviewer.getByLabel('Review note').fill('Keep the observation date next to the governing target.');
    await reviewer.getByRole('button', { name: 'Record review note' }).click();
    await expect(reviewer.getByText('Keep the observation date next to the governing target.')).toBeVisible();
    await sponsor.reload();
    await expect(sponsor.getByText('Keep the observation date next to the governing target.')).toBeVisible();
    await sponsor.getByRole('link', { name: 'Revise candidate' }).click();
    await expect(sponsor.getByRole('heading', { name: 'Revise candidate' })).toBeVisible();
    await sponsor.getByLabel('Section to edit').selectOption({ label: '3. Measurement and reporting' });
    await sponsor.getByLabel('Section text').fill('Keep the observation date and the governing target together.');
    await sponsor.getByLabel('Proposal rationale').fill('Clarify what operators retain with each observation.');
    await sponsor.getByRole('button', { name: 'Save and replace candidate' }).click();
    await expect(sponsor.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
    await expect(sponsor.getByText('Clarify what operators retain with each observation.')).toBeVisible();
    const replacementPath = new URL(sponsor.url()).pathname + new URL(sponsor.url()).search;
    const replacementId = new URL(sponsor.url()).searchParams.get('candidateVersionId')!;
    expect(replacementId).not.toBe(saved.id);
    await sponsor.goto(proposal.reviewPath);
    await expect(sponsor.getByRole('heading', { name: 'This link names a different candidate' })).toBeVisible();
    await expect(sponsor.getByRole('button', { name: 'Send for review' })).toHaveCount(0);
    await expect(sponsor.getByRole('link', { name: /Read earlier candidate v/ })).toHaveAttribute('href', expect.stringMatching(`/${saved.id}$`));
    const archivedReview = await client.callTool({ name: 'teamseed_get_proposal', arguments: { proposalId: proposal.id, candidateVersionId: saved.id } });
    expect(archivedReview.structuredContent).toMatchObject({ ok: true, result: { proposal: { candidateVersionId: replacementId },
      comparison: { candidateVersion: { id: saved.id }, baseVersion: { id: baseVersionId } }, actions: [] } });
    const history = await client.callTool({ name: 'teamseed_list_proposal_candidates', arguments: { proposalId: proposal.id, limit: 3 } });
    expect(history.structuredContent).toMatchObject({ ok: true, result: { items: [{ versionId: saved.id, authorId: 'sponsored-drafter', sponsorId: 'employee-author' }] } });
    await sponsor.getByRole('link', { name: 'Candidate history' }).click();
    await expect(sponsor.getByRole('heading', { name: 'Candidate history' })).toBeVisible();
    await expect(sponsor.getByText('Sponsored by employee-author', { exact: false })).toBeVisible();
    await expect(sponsor.getByRole('region', { name: 'Candidate history' }).getByRole('listitem')).toHaveCount(2);
    await sponsor.getByRole('link', { name: 'Open current candidate' }).click();
    await expect(sponsor).toHaveURL(replacementPath);
    await expect(sponsor.getByRole('link', { name: 'Changes since returned candidate' })).toHaveAttribute('aria-current', 'page');
    await sponsor.getByRole('link', { name: 'Compare with governing base' }).click();
    await expect(sponsor.getByRole('link', { name: 'Compare with governing base' })).toHaveAttribute('aria-current', 'page');
    await sponsor.getByRole('button', { name: 'Send for review' }).click();
    await expect(sponsor.getByText('In review', { exact: true })).toBeVisible();
    expect((await member.request.get(versionPath(replacementId))).status()).toBe(404);
    await reviewer.goto('/work');
    const queueLink = reviewer.getByRole('link', { name: 'Supplier onboarding review', exact: true }).and(reviewer.locator(`a[href="${replacementPath}"]`));
    await expect(queueLink).toBeVisible();
    await queueLink.click();
    await expect(reviewer).toHaveURL(replacementPath);
    await reviewer.getByRole('button', { name: 'Open deliberation' }).click();
    await expect(reviewer).toHaveURL(proposal.path);
    await expect(reviewer.getByText('In deliberation', { exact: true })).toBeVisible();
    const detail = await reviewer.request.get(detailPath);
    expect(detail.status()).toBe(200);
    expect((await detail.json()).proposal).toMatchObject({ candidateVersionId: replacementId, state: 'deliberation' });
    expect((await member.request.get(versionPath(replacementId))).status()).toBe(200);
    expect((await member.request.get(versionPath(saved.id))).status()).toBe(404);

    const proposalId = proposal.id;
    const headersFor = async (holder: typeof member) => ({ 'X-CSRF-Token': await holder.locator('input[name="csrf"]').inputValue(), 'Idempotency-Key': randomUUID() });
    const postPath = expandPath(apiEndpoint('postArgument'), { proposalId });
    const headers = await headersFor(member);
    const firstParagraph = 'Test the change with applicants before retiring their weekly email.';
    const bodyMarkdown = [firstParagraph, ...Array.from({ length: 24 }, (_, index) =>
      `## Pilot checkpoint ${index + 1}\n\nAsk applicants which message helped them understand the review process.`)].join('\n\n');
    const input = { candidateVersionId: replacementId, position: 'oppose', title: 'Pilot the shorter timeline',
      bodyMarkdown, evidence: [{ type: 'document', id: documentId, versionId: baseVersionId }] };
    const posted = await member.request.post(postPath, { headers, data: input });
    expect(posted.status()).toBe(201);
    const argument = await posted.json();
    expect(argument).toMatchObject({ authorId: 'supplier-delegate', authorClass: 'supplier', candidateVersionId: replacementId });
    expect(await (await member.request.post(postPath, { headers, data: input })).json()).toEqual(argument);
    const notesPath = expandPath(apiEndpoint('listArguments'), { proposalId });
    expect((await (await member.request.get(notesPath)).json()).items).toEqual([argument]);
    const agentArguments = () => client.callTool({ name: 'teamseed_list_arguments', arguments: { proposalId, candidateVersionId: replacementId } });
    const visible = (await agentArguments()).structuredContent as { result: { items: { id: string; evidence: unknown[] }[] } };
    expect(visible.result.items).toMatchObject([{ id: argument.id, evidence: [] }]);

    const moderatePath = expandPath(apiEndpoint('moderateArgument'), { proposalId, argumentId: argument.id });
    const restriction = { visibility: 'restricted', reason: 'Review the passage before it is restored.' };
    expect((await member.request.post(moderatePath, { headers, data: restriction })).status()).toBe(403);
    await reviewer.goto(`${proposal.path}?tab=arguments`);
    await reviewer.getByRole('button', { name: 'Read argument' }).click();
    const moderationReader = reviewer.getByRole('dialog', { name: input.title });
    const manageVisibility = moderationReader.getByText('Manage visibility', { exact: true });
    await expect(manageVisibility).toBeVisible();
    await manageVisibility.click();
    await moderationReader.getByLabel('Reason recorded in Audit').fill(restriction.reason);
    const restrictionRequest = reviewer.waitForRequest((request) => new URL(request.url()).pathname === moderatePath && request.method() === 'POST');
    await moderationReader.getByRole('button', { name: 'Restrict visibility' }).click();
    const sent = await restrictionRequest;
    expect(sent.postDataJSON()).toEqual(restriction);
    const recordedHeaders = await sent.allHeaders();
    const moderationHeaders = { 'Idempotency-Key': recordedHeaders['idempotency-key'], 'X-CSRF-Token': recordedHeaders['x-csrf-token'] };
    await expect(moderationReader.getByRole('status')).toHaveText('Argument visibility restricted.');
    expect((await (await member.request.get(notesPath)).json()).items).toHaveLength(0);
    expect((await agentArguments()).structuredContent).toMatchObject({ ok: true, result: { items: [] } });
    expect((await member.request.post(postPath, { headers, data: input })).status()).toBe(404);
    expect((await reviewer.request.post(moderatePath, { headers: moderationHeaders, data: restriction })).status()).toBe(200);
    const audit = await (await reviewer.request.get(apiEndpoint('listAuditEvents'))).json();
    const events = audit.items.filter(({ target }: { target: { id: string } }) => target.id === argument.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorId: 'governance-operator', event: 'argument.visibility_changed', result: 'restricted', target: { kind: 'argument', versionId: expect.any(String) } });
    expect((await member.request.get(apiEndpoint('listAuditEvents'))).status()).toBe(403);
    const restorationReason = 'The passage review is complete.';
    await reviewer.setViewportSize({ width: 390, height: 844 });
    await moderationReader.getByLabel('Reason recorded in Audit').fill(restorationReason);
    await moderationReader.getByRole('button', { name: 'Restore visibility' }).click();
    await expect(moderationReader.getByRole('status')).toHaveText('Argument visibility restored.');
    expect((await (await member.request.get(notesPath)).json()).items).toEqual([argument]);
    await moderationReader.getByLabel('Reason recorded in Audit').fill(restriction.reason);
    await moderationReader.getByRole('button', { name: 'Restrict visibility' }).click();
    await expect(moderationReader.getByRole('status')).toHaveText('Argument visibility restricted.');
    expect((await (await member.request.get(notesPath)).json()).items).toHaveLength(0);
    await moderationReader.getByLabel('Reason recorded in Audit').fill(restorationReason);
    await moderationReader.getByRole('button', { name: 'Restore visibility' }).click();
    await expect(moderationReader.getByRole('status')).toHaveText('Argument visibility restored.');
    expect((await (await member.request.get(notesPath)).json()).items).toEqual([argument]);
    await moderationReader.getByRole('link', { name: 'Open Audit' }).click();
    await reviewer.getByText('Argument visibility restored', { exact: true }).first().click();
    await expect(reviewer.locator('details[open]').getByText(argument.id, { exact: true })).toBeVisible();

    await member.goto(proposal.path);
    await expect(member.getByRole('heading', { name: 'Review changes' })).toBeVisible();
    const pinnedDiscussion = `${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: replacementId })}`;
    const viewArguments = member.getByRole('link', { name: 'View arguments' });
    await expect(viewArguments).toHaveAttribute('href', pinnedDiscussion);
    await viewArguments.click();
    const against = member.getByRole('region', { name: 'Against the proposal' });
    const read = against.getByRole('button', { name: 'Read argument' });
    await read.click();
    const reader = member.getByRole('dialog', { name: 'Pilot the shorter timeline' });
    await expect(reader.getByText(firstParagraph, { exact: true })).toBeVisible();
    await expect(reader.getByRole('link', { name: `Document edition · ${baseVersionId}`, exact: true })).toHaveAttribute('href', expect.stringMatching(`/${baseVersionId}$`));
    await expect(reader.getByText('Manage visibility', { exact: true })).toHaveCount(0);
    await reader.getByRole('button', { name: 'Full screen' }).click();
    await expect(reader.getByRole('button', { name: 'Exit full screen' })).toHaveAttribute('aria-pressed', 'true');
    await reader.getByRole('button', { name: 'Exit full screen' }).click();
    await reader.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(read).toBeFocused();
    await expect(member).toHaveURL(pinnedDiscussion);
    const support = member.getByRole('region', { name: 'For the proposal' });
    await support.getByText('Argue for', { exact: true }).click();
    await support.getByLabel('Argument title').fill('Keep one review target');
    await support.getByLabel('Your argument').fill('A clear target helps applicants plan their next step.');
    await support.getByRole('button', { name: 'Post argument' }).click();
    await expect(support.getByRole('heading', { name: 'Keep one review target' })).toBeVisible();
    for (const size of [{ width: 1100, height: 500 }, { width: 390, height: 844 }]) {
      await member.setViewportSize(size);
      await read.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      const listScroll = await member.evaluate(() => window.scrollY);
      expect(listScroll).toBeGreaterThan(0);
      await read.click();
      await expect(reader.getByText(firstParagraph, { exact: true })).toBeVisible();
      expect(await reader.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      const box = (await reader.boundingBox())!;
      await member.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await member.mouse.wheel(0, 550);
      await expect.poll(() => reader.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
      await reader.evaluate((element) => { element.scrollTop = 0; });
      await member.mouse.wheel(0, -1500);
      await member.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      expect(await member.evaluate(() => window.scrollY)).toBe(listScroll);
      if (box.x > 4) {
        await member.mouse.move(2, box.y + box.height / 2);
        await member.mouse.wheel(0, -1500);
        await member.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        expect(await member.evaluate(() => window.scrollY)).toBe(listScroll);
      }
      await member.keyboard.press('Escape');
      await expect(read).toBeFocused();
      expect(await member.evaluate(() => window.scrollY)).toBe(listScroll);
      await member.mouse.wheel(0, -1500);
      await expect.poll(() => member.evaluate(() => window.scrollY)).toBe(0);
    }

    await sponsor.goto(proposal.path);
    await sponsor.getByRole('link', { name: 'Revise candidate' }).click();
    await sponsor.getByLabel('Section to edit').selectOption({ label: '3. Measurement and reporting' });
    await sponsor.getByLabel('Section text').fill('Report completed observations with the governing target once per quarter.');
    await sponsor.getByLabel('Proposal rationale').fill('Specify the cadence that follows from the discussion.');
    await sponsor.getByRole('button', { name: 'Save and replace candidate' }).click();
    await expect(sponsor).toHaveURL((url) => {
      const candidateId = url.searchParams.get('candidateVersionId');
      return Boolean(candidateId && candidateId !== replacementId && !url.searchParams.has('tab'));
    });
    await expect(sponsor.getByText('Specify the cadence that follows from the discussion.')).toBeVisible();
    const activeId = new URL(sponsor.url()).searchParams.get('candidateVersionId')!;
    const archivedHttp = await member.request.get(`${notesPath}?${new URLSearchParams({ candidateVersionId: replacementId })}`);
    expect(archivedHttp.status()).toBe(200);
    const archivedMcp = (await agentArguments()).structuredContent as { ok: boolean; result: { items: { id: string }[] } };
    expect(archivedMcp.ok).toBe(true);
    expect(archivedMcp.result.items.map(({ id }) => id)).toEqual((await archivedHttp.json()).items.map(({ id }: { id: string }) => id));

    const returningReader = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
    try {
      await signIn(returningReader, pinnedDiscussion, 'supplier');
      await expect(returningReader.getByRole('heading', { name: 'Earlier candidate discussion' })).toBeVisible();
      await expect(returningReader.getByRole('link', { name: 'Read the earlier candidate' })).toHaveAttribute('href', expect.stringMatching(`/${replacementId}$`));
      await expect(returningReader.getByRole('heading', { name: input.title })).toBeVisible();
      await expect(returningReader.getByText('Argue against', { exact: true })).toHaveCount(0);
      await expect(returningReader.getByText('Specify the cadence that follows from the discussion.')).toHaveCount(0);
      await returningReader.getByRole('link', { name: 'Return to current discussion' }).click();
      await expect(returningReader).toHaveURL(`${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: activeId })}`);
      await expect(returningReader.getByRole('heading', { name: input.title })).toHaveCount(0);
      await expect(returningReader.getByText('Argue against', { exact: true })).toBeVisible();
      await returningReader.goto(`${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: saved.id })}`);
      await expect(returningReader.getByText('Arguments are unavailable.')).toBeVisible();
      await expect(returningReader.getByRole('link', { name: 'Read the earlier candidate' })).toHaveCount(0);
      expect(await (await member.request.post(postPath, { headers: { ...headers, 'Idempotency-Key': randomUUID() }, data: input })).status()).toBe(409);
    } finally {
      await returningReader.close();
    }
  } finally {
    await client.close();
    await page.request.post(expandPath(apiEndpoint('revokeAgentGrant'), { grantId: grant.id }), {
      headers: { ...writeHeaders, 'Idempotency-Key': randomUUID() }, data: { expectedRevision: grant.revision, reason: 'End the proposal fixture grant.' },
    });
    await Promise.all([sponsor.close(), reviewer.close(), member.close()]);
  }
});

test('the proposals list pages within the selected document and stage', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The seeded list pagination is verified on desktop.');
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  async function create(operation: string, data: object, params = {}) {
    const response = await page.request.post(expandPath(apiEndpoint(operation), params), {
      data, headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
    });
    expect(response.status()).toBe(201);
    return response.json();
  }
  const book = await create('createDocument', { type: 'guide', title: 'Proposal list fixture' });
  const edition = await create('createDocumentVersion', {
    baseVersionId: null, title: 'Proposal list fixture', summary: 'Page the proposal list.', bodyMarkdown: 'Example guide.', links: [],
  }, { documentId: book.id });
  for (let index = 1; index <= 14; index += 1) {
    await create('createProposal', { documentId: book.id, baseVersionId: null, candidateVersionId: edition.id,
      title: `Supplier guide option ${index}`, rationale: `Consider guide option ${index}.` });
  }
  await page.goto(`/work/governance/proposals?state=draft&documentId=${book.id}`);
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(12);
  await expect(page.getByRole('link', { name: 'Supplier guide option 14', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Supplier guide option 1', exact: true })).toBeVisible();
  await expect(page.getByLabel('Stage')).toHaveValue('draft');
  await page.getByRole('link', { name: 'First page' }).click();
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(12);
});

test('an employee creates a document and reviews the proposed first edition in one flow', async ({ page }) => {
  await signIn(page, '/work/knowledge/new');
  const title = `Supplier support ${randomUUID().slice(0, 8)}`;
  await page.getByLabel('Document type').selectOption('guide');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Section heading').fill('Assistance with applications');
  await page.getByLabel('Section text').fill('Contact the review team for help submitting records.');
  await page.getByLabel('Revision summary').fill('How suppliers get support.');
  await page.getByLabel('Proposal rationale').fill('Give suppliers a clear point of contact.');
  await page.getByRole('button', { name: 'Review proposal' }).click();
  await expect(page.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
  await expect(page.getByText(title, { exact: false })).toBeVisible();
  await expect(page.getByText('Give suppliers a clear point of contact.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('In review', { exact: true })).toBeVisible();
});
