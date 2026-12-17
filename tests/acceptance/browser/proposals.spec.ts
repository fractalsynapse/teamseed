import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';
import { captureHome, captureState, expectSponsoredHomeCandidate } from './capture-home.ts';
import { restrictArgument } from './proposal-moderation.ts';
import { submitReplacementWithRecovery } from './proposal-replacement.ts';
const documentId = 'doc_supplier_onboarding';
const baseVersionId = 'ver_supplier_onboarding_3';
const reviewAction = /^(Check candidate(?: v\d+)?|Supplier onboarding review)$/;

test('a scoped agent hands the exact candidate to its sponsor and a reviewer returns and opens that candidate', async ({ page, browser, baseURL, isMobile }, info) => {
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
  async function captureAudit(view: Page, state: string) {
    if (process.env.TEAMSEED_CAPTURE_AUDIT) await captureState(view, info, `audit-${state}`);
  }
  try {
    await client.connect(transport);
    const edition = await client.callTool({ name: 'teamseed_draft_version', arguments: {
      documentId, baseVersionId, idempotencyKey: randomUUID(), title: 'Supplier onboarding', summary: 'Clarify handoffs and reporting.',
      bodyMarkdown: '## Onboarding commitment\n\nReview complete applications within 15 business days.\n\n## Application follow-up\n\nConfirm receipt within two business days.\n\n## Measurement and reporting\n\nUse the target that applied at the time of the observation.',
      measureTargetChanges: [{ measureId: 'measure_supplier_review_duration', target: '10' }],
      links: [{ relation: 'serves_goal', target: { type: 'document', id: 'doc_improve_supplier_participation', versionId: 'ver_improve_supplier_participation_1' } }],
    } });
    expect(edition.isError).not.toBe(true);
    const { result: saved } = edition.structuredContent as { result: { id: string; number: number } };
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
    await signIn(sponsor, '/work');
    const searchPath = `${apiEndpoint('search')}?${new URLSearchParams({ kind: 'proposal', q: 'Supplier onboarding review' })}`;
    const [sponsorSearch, memberSearch] = await Promise.all([sponsor.request.get(searchPath), member.request.get(searchPath)]);
    expect(sponsorSearch.status()).toBe(200);
    expect(memberSearch.status()).toBe(200);
    const hit = expect.objectContaining({ target: { type: 'proposal', id: proposal.id }, path: proposal.reviewPath });
    expect((await sponsorSearch.json()).items).toContainEqual(hit);
    expect((await memberSearch.json()).items).not.toContainEqual(expect.objectContaining({ target: { type: 'proposal', id: proposal.id } }));
    const candidate = sponsor.getByRole('link', { name: reviewAction })
      .and(sponsor.locator(`a[href="${proposal.reviewPath}"]`));
    await expectSponsoredHomeCandidate(sponsor, member, proposal, saved);
    await captureHome(sponsor, info, 'agent-draft-ready');
    await candidate.click();
    await expect(sponsor.getByRole('heading', { name: 'Check agent draft' })).toBeVisible();
    await expect(sponsor.getByRole('region', { name: 'Draft provenance' })).toContainText('sponsored-drafter');
    await expect(sponsor.getByRole('heading', { name: 'Application follow-up', exact: true })).toBeVisible();
    await sponsor.getByRole('link', { name: 'Full document' }).click();
    await expect(sponsor.getByText('Confirm receipt within two business days.', { exact: true })).toBeVisible();
    await sponsor.getByRole('button', { name: /^Send v\d+ for review$/ }).click();
    await expect(sponsor.getByText('In review', { exact: true })).toBeVisible();

    await signIn(reviewer, proposal.reviewPath, 'operator');
    const eventsResponse = await reviewer.request.get('/api/v1/admin/audit?limit=100');
    expect(eventsResponse.status()).toBe(200);
    const handoffEvents = (await eventsResponse.json()).items;
    expect(handoffEvents).toContainEqual(expect.objectContaining({ event: 'proposal.candidate_saved', actorId: 'sponsored-drafter',
      onBehalfOfId: 'employee-author', onBehalfOfLabel: 'Morgan Author', targetLabel: `Supplier onboarding · v${saved.number}`,
      target: { kind: 'proposal', id: proposal.id, versionId: saved.id } }));
    await reviewer.goto('/work/admin/audit');
    await captureAudit(reviewer, 'default');
    const handoffEvent = reviewer.locator('details').filter({ hasText: 'Candidate draft saved' }).filter({ hasText: 'Morgan Author' }).first();
    await handoffEvent.locator('summary').click();
    await expect(handoffEvent.getByRole('link', { name: `Supplier onboarding · v${saved.number}` })).toHaveAttribute('href', proposal.reviewPath);
    await captureAudit(reviewer, 'event-details');
    await reviewer.goto(proposal.reviewPath);
    await reviewer.getByRole('link', { name: 'Open handoff audit' }).click();
    const handoffAudit = reviewer.getByRole('region', { name: 'Handoff audit' });
    await expect(handoffAudit.getByRole('heading', { name: 'Proposal submitted for review' })).toBeVisible();
    await expect(handoffAudit.getByRole('heading', { name: 'Private proposal saved' })).toBeVisible();
    await expect(handoffAudit.getByRole('article')).toHaveCount(2);
    await expect(handoffAudit.getByRole('link', { name: `Supplier onboarding · Candidate v${saved.number}` }).first()).toHaveAttribute('href', proposal.reviewPath);
    expect((await member.request.get(reviewer.url())).status()).toBe(404);
    await captureAudit(reviewer, 'agent-handoff-events');
    await reviewer.goBack();
    await reviewer.getByText('Request changes', { exact: true }).click();
    await reviewer.getByLabel('What should the author change?').fill('Keep the observation date next to the governing target.');
    await reviewer.getByRole('button', { name: 'Send review note' }).click();
    await expect(reviewer.getByText('Keep the observation date next to the governing target.')).toBeVisible();
    await sponsor.reload();
    await expect(sponsor.getByText('Keep the observation date next to the governing target.')).toBeVisible();
    await sponsor.getByRole('link', { name: 'Edit candidate', exact: true }).click();
    await expect(sponsor.getByRole('heading', { name: 'Revise candidate' })).toBeVisible();
    await sponsor.getByLabel('Section to edit').selectOption({ label: '3. Measurement and reporting' });
    await sponsor.getByLabel('Section text').fill('Keep the observation date and the governing target together.');
    await sponsor.getByLabel('Proposal rationale').fill('Clarify what operators retain with each observation.');
    await sponsor.getByText('Summary and related records', { exact: true }).click();
    await sponsor.getByRole('button', { name: 'Add related record' }).click();
    await sponsor.getByRole('button', { name: 'Related document: Choose a document' }).click();
    await sponsor.getByRole('searchbox', { name: 'Search related document options' }).fill('Fractal Synapse bylaws');
    await sponsor.getByRole('button', { name: 'Fractal Synapse bylaws', exact: true }).click();
    const replacementPath = await submitReplacementWithRecovery(sponsor, proposal.id);
    await expect(sponsor.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
    await expect(sponsor.getByText('Clarify what operators retain with each observation.')).toBeVisible();
    const replacementId = new URL(sponsor.url()).searchParams.get('candidateVersionId')!;
    expect(replacementId).not.toBe(saved.id);
    const updated = await (await sponsor.request.get(detailPath)).json();
    expect(updated.comparison.candidateVersion.links).toContainEqual(expect.objectContaining({ relation: 'governed_by',
      target: { type: 'document', id: 'doc_fractal_synapse_bylaws', versionId: 'ver_fractal_synapse_bylaws_1' } }));
    expect(updated.comparison.baseVersion.id).toBe(baseVersionId);
    await sponsor.goto(proposal.reviewPath);
    await expect(sponsor.getByRole('heading', { name: /This link points to candidate v/ })).toBeVisible();
    await expect(sponsor.getByRole('button', { name: 'Send for review' })).toHaveCount(0);
    await expect(sponsor.getByRole('link', { name: /Read earlier candidate v/ })).toHaveAttribute('href', expect.stringMatching(`/${saved.id}$`));
    const archivedReview = await client.callTool({ name: 'teamseed_get_proposal', arguments: { proposalId: proposal.id, candidateVersionId: saved.id } });
    expect(archivedReview.structuredContent).toMatchObject({ ok: true, result: { proposal: { candidateVersionId: replacementId },
      comparison: { candidateVersion: { id: saved.id }, baseVersion: { id: baseVersionId } }, actions: [] } });
    const history = await client.callTool({ name: 'teamseed_list_proposal_candidates', arguments: { proposalId: proposal.id, limit: 3 } });
    expect(history.structuredContent).toMatchObject({ ok: true, result: { items: [{ versionId: saved.id, authorId: 'sponsored-drafter', sponsorId: 'employee-author' }] } });
    const candidatesEndpoint = expandPath(apiEndpoint('listProposalCandidates'), { proposalId: proposal.id });
    const historyPage = await page.request.get(`${candidatesEndpoint}?limit=3`, { headers: { Authorization: `Bearer ${await sponsoredToken('api')}` } });
    expect(historyPage.status()).toBe(200);
    expect(history.structuredContent).toEqual({ ok: true, result: await historyPage.json() });
    await sponsor.getByRole('link', { name: 'Candidate history' }).click();
    await expect(sponsor.getByRole('heading', { name: 'Candidate history' })).toBeVisible();
    await expect(sponsor.getByText('Sponsored by employee-author', { exact: false })).toBeVisible();
    await expect(sponsor.getByRole('region', { name: 'Candidate history' }).getByRole('listitem')).toHaveCount(2);
    await sponsor.getByRole('link', { name: 'Open current candidate' }).click();
    await expect(sponsor).toHaveURL(replacementPath);
    await expect(sponsor.getByRole('link', { name: `Since candidate v${saved.number}` })).toHaveAttribute('aria-current', 'page');
    const governingComparison = sponsor.getByRole('link', { name: /^(Against v\d+ in force|Against the governing base)$/ });
    await governingComparison.click();
    await expect(governingComparison).toHaveAttribute('aria-current', 'page');
    await expect(sponsor.getByText('In review', { exact: true })).toBeVisible();
    expect((await member.request.get(versionPath(replacementId))).status()).toBe(404);
    await reviewer.goto('/work');
    const queueLink = reviewer.getByRole('link', { name: reviewAction }).and(reviewer.locator(`a[href="${replacementPath}"]`));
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
    expect(argument).toMatchObject({ revision: 1, argumentRevisionId: expect.any(String), upvoteCount: 0 });
    expect(await (await member.request.post(postPath, { headers, data: input })).json()).toEqual(argument);
    const notesPath = expandPath(apiEndpoint('listArguments'), { proposalId });
    expect((await (await member.request.get(notesPath)).json()).items).toEqual([argument]);
    const agentArguments = () => client.callTool({ name: 'teamseed_list_arguments', arguments: { proposalId, candidateVersionId: replacementId } });
    const visible = (await agentArguments()).structuredContent as { result: { items: { id: string; evidence: unknown[] }[] } };
    expect(visible.result.items).toMatchObject([{ id: argument.id, evidence: [] }]);
    const votePath = expandPath(apiEndpoint('setArgumentUpvote'), { proposalId, argumentId: argument.id });
    const voteInput = { argumentRevisionId: argument.argumentRevisionId, upvoted: true };
    const voteHeaders = { ...headers, 'Idempotency-Key': randomUUID() };
    const votes = await Promise.all([member.request.post(votePath, { headers: voteHeaders, data: voteInput }),
      member.request.post(votePath, { headers: { ...voteHeaders, 'Idempotency-Key': randomUUID() }, data: voteInput })]);
    for (const vote of votes) {
      expect(vote.status()).toBe(200);
      expect(await vote.json()).toMatchObject({ argumentId: argument.id, upvoted: true, upvoteCount: 1 });
    }
    const exactArgument = expandPath(apiEndpoint('getArgument'), { proposalId, argumentId: argument.id });
    expect((await (await member.request.get(exactArgument)).json())).toMatchObject({ upvoted: true, argument: { upvoteCount: 1 } });
    const matching = await client.callTool({ name: 'teamseed_list_arguments', arguments: { proposalId, position: 'oppose', q: 'Sam Supplier' } });
    expect(matching.structuredContent).toMatchObject({ ok: true, result: { items: [{ id: argument.id, upvoteCount: 1 }] } });
    const nonmatching = await client.callTool({ name: 'teamseed_list_arguments', arguments: { proposalId, position: 'support', q: 'weekly email' } });
    expect(nonmatching.structuredContent).toMatchObject({ ok: true, result: { items: [] } });

    const moderatePath = expandPath(apiEndpoint('moderateArgument'), { proposalId, argumentId: argument.id });
    const restriction = { visibility: 'restricted' as const, reason: 'Review the passage before it is restored.' };
    expect((await member.request.post(moderatePath, { headers, data: restriction })).status()).toBe(403);
    await reviewer.goto(`${proposal.path}?tab=arguments`);
    await reviewer.getByRole('button', { name: 'Read argument' }).click();
    const moderationReader = reviewer.getByRole('dialog', { name: input.title });
    const moderationHeaders = await restrictArgument(reviewer, moderationReader, moderatePath, restriction);
    expect((await (await member.request.get(notesPath)).json()).items).toHaveLength(0);
    expect((await agentArguments()).structuredContent).toMatchObject({ ok: true, result: { items: [] } });
    expect((await member.request.get(exactArgument)).status()).toBe(404);
    expect((await (await reviewer.request.get(exactArgument)).json())).toMatchObject({ visibility: 'restricted' });
    expect((await member.request.post(postPath, { headers, data: input })).status()).toBe(404);
    expect((await reviewer.request.post(moderatePath, { headers: moderationHeaders, data: restriction })).status()).toBe(200);
    const audit = await (await reviewer.request.get(apiEndpoint('listAuditEvents'))).json();
    const events = audit.items.filter(({ target }: { target: { id: string } }) => target.id === argument.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorId: 'governance-operator', event: 'argument.visibility_changed', result: 'restricted', target: { kind: 'argument', versionId: expect.any(String) } });
    expect((await member.request.get(apiEndpoint('listAuditEvents'))).status()).toBe(403);
    await reviewer.setViewportSize({ width: 390, height: 844 });
    const exactFilteredArgument = new URLSearchParams({ tab: 'arguments', candidateVersionId: replacementId,
      q: 'unmatched text', argumentId: argument.id, argumentRevisionId: argument.argumentRevisionId });
    await reviewer.goto(`${proposal.path}?${exactFilteredArgument}`);
    await expect(moderationReader.locator('header').getByRole('button', { name: 'Restore visibility' })).toBeVisible();
    const changeVisibility = async (restore: boolean) => {
      await moderationReader.getByRole('button', { name: restore ? 'Restore visibility' : 'Manage visibility', exact: true }).click();
      await moderationReader.getByLabel('Reason recorded in Audit').fill(restore ? 'The passage review is complete.' : restriction.reason);
      await moderationReader.getByRole('button', { name: restore ? 'Restore visibility' : 'Restrict visibility', exact: true }).click();
      const receipt = restore ? 'Visibility restored' : 'Restricted visibility';
      await expect(moderationReader.getByRole('status').filter({ hasText: receipt })).toBeVisible();
      expect((await (await member.request.get(notesPath)).json()).items).toEqual(restore ? [{ ...argument, upvoteCount: 1 }] : []);
    };
    for (const restore of [true, false, true]) await changeVisibility(restore);
    await moderationReader.getByRole('link', { name: 'View argument audit history' }).click();
    await expect(reviewer).toHaveURL(new RegExp(`argumentId=${argument.id}$`));
    const moderationEvents = reviewer.getByRole('region', { name: 'Moderation events' });
    await expect(moderationEvents.getByRole('article')).toHaveCount(4);
    await expect(moderationEvents.getByRole('article').first()).toContainText('Restricted → Visible');
    await expect(moderationEvents.getByRole('article').nth(1)).toContainText('Visible → Restricted');
    expect((await member.request.get(reviewer.url())).status()).toBe(404);
    await captureAudit(reviewer, 'argument-visibility-event');

    await member.goto(proposal.path);
    await expect(member.getByRole('heading', { name: 'Review changes' })).toBeVisible();
    const pinnedDiscussion = `${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: replacementId })}`;
    const viewArguments = member.getByRole('link', { name: 'View arguments' });
    await expect(viewArguments).toHaveAttribute('href', pinnedDiscussion);
    await viewArguments.click();
    const against = member.locator('li[data-position="oppose"]');
    const read = against.getByRole('button', { name: 'Read argument' });
    await read.click();
    const reader = member.getByRole('dialog', { name: 'Pilot the shorter timeline' });
    await expect(reader.getByRole('article').getByText(firstParagraph, { exact: true })).toBeVisible();
    await expect(reader.getByRole('link', { name: `Document edition · ${baseVersionId}`, exact: true })).toHaveAttribute('href', expect.stringMatching(`/${baseVersionId}$`));
    await expect(reader.getByText('Manage visibility', { exact: true })).toHaveCount(0);
    await reader.getByRole('button', { name: 'Remove upvote · 1', exact: true }).click();
    await expect(reader.getByRole('button', { name: 'Upvote · 0', exact: true })).toBeVisible();
    await reader.getByRole('button', { name: 'Upvote · 0', exact: true }).click();
    await expect(reader.getByRole('button', { name: 'Remove upvote · 1', exact: true })).toBeVisible();
    await reader.getByRole('button', { name: 'Full screen' }).click();
    await expect(reader.getByRole('button', { name: 'Exit full screen' })).toHaveAttribute('aria-pressed', 'true');
    await reader.getByRole('button', { name: 'Exit full screen' }).click();
    await reader.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(read).toBeFocused();
    await expect(member).toHaveURL(pinnedDiscussion);
    const support = member.locator('li[data-position="support"]');
    await member.getByRole('link', { name: 'Argue for', exact: true }).click();
    const composers = member.getByRole('region', { name: 'Compose argument' });
    await composers.getByLabel('Title', { exact: true }).fill('Keep one review target');
    await composers.getByLabel('Argument', { exact: true }).fill('A clear target helps applicants plan their next step.');
    await composers.getByLabel('Evidence edition (optional)', { exact: true }).selectOption({ label: `Supplier onboarding · v${updated.comparison.candidateVersion.number}` });
    await composers.getByRole('button', { name: 'Post argument' }).click();
    await expect(support.getByRole('heading', { name: 'Keep one review target' })).toBeVisible();
    const currentArguments = (await (await member.request.get(notesPath)).json()).items;
    const [leadingArgument, editable] = currentArguments;
    expect([leadingArgument, editable]).toMatchObject([{ id: argument.id }, { position: 'support', evidence: [{ type: 'document', id: documentId, versionId: replacementId }] }]);
    const pageOne = await (await member.request.get(`${notesPath}?limit=1`)).json();
    expect(pageOne.items).toMatchObject([{ id: argument.id }]);
    expect(pageOne.positionCounts).toEqual({ support: 1, oppose: 1 });
    const nextPage = new URLSearchParams({ limit: '1', cursor: pageOne.nextCursor });
    expect((await (await member.request.get(`${notesPath}?${nextPage}`)).json()).items).toMatchObject([{ id: editable.id }]);
    nextPage.set('position', 'support');
    expect((await member.request.get(`${notesPath}?${nextPage}`)).status()).toBe(400);
    await support.getByRole('button', { name: 'Read argument' }).click();
    const editableReader = member.getByRole('dialog', { name: editable.title });
    await editableReader.getByText('Revise your argument', { exact: true }).click();
    await editableReader.getByLabel('Argument text').fill('A published review target lets applicants know when to follow up.');
    await editableReader.getByRole('button', { name: 'Publish revision', exact: true }).click();
    await expect(editableReader.getByRole('article').getByText('A published review target lets applicants know when to follow up.', { exact: true })).toBeVisible();
    const revisions = await client.callTool({ name: 'teamseed_list_argument_revisions', arguments: { proposalId, argumentId: editable.id } });
    expect(revisions.structuredContent).toMatchObject({ ok: true, result: { items: [{ revision: 2, upvoteCount: 0 }, { revision: 1, argumentRevisionId: editable.argumentRevisionId }] } });
    await expect(editableReader.getByText('Argument revisions', { exact: true })).toHaveCount(0);
    await editableReader.getByRole('link', { name: 'Read revision 1', exact: true }).click();
    await expect(editableReader.getByText('A clear target helps applicants plan their next step.', { exact: true })).toBeVisible();
    await expect(editableReader.getByRole('button', { name: /^Upvote/ })).toHaveCount(0);
    await expect(editableReader.getByText('Revise your argument', { exact: true })).toHaveCount(0);
    await editableReader.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(member).toHaveURL(pinnedDiscussion);
    await member.getByRole('navigation', { name: 'Argument positions' }).getByRole('link', { name: /^Against \(\d+\)$/ }).click();
    await member.getByRole('searchbox', { name: 'Search arguments', exact: true }).fill('weekly email');
    await member.getByRole('button', { name: 'Search arguments', exact: true }).click();
    await expect(member).toHaveURL(/position=oppose/);
    await expect(against.getByRole('heading', { name: input.title })).toBeVisible();
    const stances = member.getByRole('navigation', { name: 'Argument positions' });
    await expect(stances.getByRole('link', { name: 'For (0)', exact: true })).toBeVisible();
    await expect(stances.getByRole('link', { name: 'Against (1)', exact: true })).toBeVisible();
    await expect(support).toHaveCount(0);
    await member.getByRole('link', { name: 'Clear argument filters' }).click();
    await expect(member).toHaveURL(pinnedDiscussion);
    await expect(support).toBeVisible();
    const readingArea = reader.locator('.reader-scroll');
    for (const size of [{ width: 1100, height: 500 }, { width: 390, height: 844 }]) {
      await member.setViewportSize(size);
      await read.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      const listScroll = await member.evaluate(() => window.scrollY);
      expect(listScroll).toBeGreaterThan(0);
      await read.click();
      await expect(reader.getByRole('article').getByText(firstParagraph, { exact: true })).toBeVisible();
      expect(await readingArea.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      const box = (await reader.locator('.reader-panel').boundingBox())!;
      await member.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await member.mouse.wheel(0, 550);
      await expect.poll(() => readingArea.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
      await readingArea.evaluate((element) => { element.scrollTop = 0; });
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

    await read.click();
    const paragraph = reader.getByRole('article').getByText(firstParagraph, { exact: true });
    await expect(paragraph).toBeVisible();
    await expect(reader.getByRole('textbox', { name: 'Add a comment', exact: true })).toBeVisible();
    await paragraph.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element.querySelector('[data-reader-section]') ?? element);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
    });
    await reader.locator('article[data-passage-content]').getByRole('button', { name: 'Comment on selection', exact: true }).click();
    await expect(reader.locator('blockquote')).toContainText(firstParagraph);
    const commentText = 'Keep the email available while the new process is being verified.';
    await reader.getByRole('textbox', { name: 'Comment on passage', exact: true }).fill(commentText);
    await reader.getByRole('button', { name: 'Post comment' }).click();
    await expect(reader.getByText(commentText, { exact: true })).toBeVisible();
    await reader.getByRole('button', { name: 'Reply', exact: true }).click();
    const replyText = 'Measure how many applicants still use email during the pilot.';
    await reader.getByLabel('Reply to Sam Supplier').fill(replyText);
    await reader.getByRole('button', { name: 'Post reply' }).click();
    await expect(reader.getByText(replyText, { exact: true })).toBeVisible();
    const commentsPath = expandPath(apiEndpoint('listArgumentComments'), { proposalId, argumentId: argument.id });
    const query = new URLSearchParams({ argumentRevisionId: argument.argumentRevisionId, limit: '3' });
    const commentPage = await (await member.request.get(`${commentsPath}?${query}`)).json();
    expect(commentPage.items).toMatchObject([{ anchor: { sourceId: argument.id, versionId: argument.argumentRevisionId, quote: firstParagraph }, replyCount: 1 }]);
    const rootComment = commentPage.items[0];
    const revisionsPath = expandPath(apiEndpoint('listArgumentRevisions'), { proposalId, argumentId: argument.id });
    const revisionsPage = await member.request.get(`${revisionsPath}?limit=3`);
    expect(revisionsPage.status()).toBe(200);
    const agentComments = () => client.callTool({ name: 'teamseed_list_argument_comments',
      arguments: { proposalId, argumentId: argument.id, argumentRevisionId: argument.argumentRevisionId, limit: 3 } });
    expect((await agentComments()).structuredContent).toEqual({ ok: true, result: commentPage });
    await reviewer.goto(pinnedDiscussion);
    await reviewer.locator('li[data-position="oppose"]').getByRole('button', { name: 'Read argument' }).click();
    const threadReader = reviewer.getByRole('dialog', { name: input.title });
    const replies = threadReader.getByRole('list', { name: 'Replies', exact: true });
    await threadReader.getByRole('button', { name: 'Read 1 reply' }).click();
    await expect(replies.getByText('Sam Supplier', { exact: true })).toBeVisible();
    await threadReader.getByRole('button', { name: 'Restrict thread' }).click();
    const moderationReason = 'Verify that the comment refers to this pilot.';
    await threadReader.getByLabel('Reason recorded in Audit').and(threadReader.locator('.argument-threads textarea')).fill(moderationReason);
    await threadReader.getByRole('button', { name: 'Restrict comment thread' }).click();
    await expect(threadReader.getByText('Thread restricted', { exact: true })).toBeVisible();
    await expect(replies.getByText('Sam Supplier', { exact: true })).toHaveCount(0);
    await threadReader.getByRole('button', { name: 'Read 1 reply' }).click();
    await expect(replies.getByText(replyText, { exact: true })).toBeVisible();
    await expect(replies.getByText('Sam Supplier', { exact: true })).toHaveCount(0);
    expect((await agentComments()).structuredContent).toMatchObject({ ok: true, result: { items: [] } });
    expect((await member.request.get(`${commentsPath}?${query}&parentId=${rootComment.id}`)).status()).toBe(404);
    expect(await (await member.request.get(`${commentsPath}?${query}`)).json()).toMatchObject({ items: [] });
    expect(await (await member.request.get(exactArgument)).json()).toMatchObject({ argument: { upvoteCount: 1 } });
    const auditThread = (await (await reviewer.request.get(apiEndpoint('listAuditEvents'))).json()).items;
    expect(auditThread).toContainEqual(expect.objectContaining({ reason: moderationReason,
      target: { kind: 'argument_comment', id: rootComment.id, versionId: argument.argumentRevisionId } }));
    await threadReader.getByRole('button', { name: 'Restore thread' }).click();
    await threadReader.getByLabel('Reason recorded in Audit').and(threadReader.locator('.argument-threads textarea')).fill('Confirmed passage and context.');
    await threadReader.getByRole('button', { name: 'Restore comment thread' }).click();
    await expect(threadReader.getByText('Comment thread restored.', { exact: true })).toBeVisible();
    expect((await agentComments()).structuredContent).toEqual({ ok: true, result: commentPage });

    await member.goto(proposal.path);
    await member.getByRole('link', { name: 'Full document' }).click();
    const passageText = member.getByText('Confirm receipt within two business days.', { exact: true });
    await passageText.evaluate((element) => {
      const range = document.createRange();
      const span = element.querySelector('[data-reader-section]') ?? element;
      range.selectNodeContents(span);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
    });
    await member.locator('article[data-passage-content]').getByRole('button', { name: 'Argue against', exact: true }).click();
    const anchoredTitle = 'Clarify the receipt deadline';
    const anchoredComposer = member.getByRole('region', { name: 'Argument from a passage' });
    await expect(anchoredComposer.locator('blockquote')).toContainText('Confirm receipt within two business days.');
    await anchoredComposer.getByLabel('Title', { exact: true }).fill(anchoredTitle);
    await anchoredComposer.getByLabel('Argument', { exact: true }).fill('Explain whether the deadline applies to incomplete submissions.');
    await anchoredComposer.getByRole('button', { name: 'Post argument' }).click();
    await expect(member).toHaveURL(pinnedDiscussion);
    await member.getByRole('combobox', { name: /^Proposal section/ }).selectOption('application-follow-up');
    await member.getByRole('button', { name: 'Search arguments', exact: true }).click();
    await expect(against.getByRole('heading', { name: anchoredTitle })).toBeVisible();
    await expect(against.getByRole('heading', { name: input.title })).toHaveCount(0);
    await against.getByRole('button', { name: 'Read argument' }).click();
    await expect(member.getByRole('dialog', { name: anchoredTitle }).getByRole('link', { name: /^Application follow-up in v\d+$/ }))
      .toHaveAttribute('href', expect.stringMatching(`/${replacementId}#application-follow-up$`));
    const agentAnchored = await client.callTool({ name: 'teamseed_list_arguments', arguments: { proposalId,
      candidateVersionId: replacementId, sectionId: 'application-follow-up' } });
    expect(agentAnchored.structuredContent).toMatchObject({ ok: true, result: { items: [] } });
    await member.keyboard.press('Escape');
    await member.getByRole('link', { name: 'Clear argument filters' }).click();
    const ranked = member.getByRole('list', { name: 'Ranked arguments' }).locator(':scope > li');
    await expect(ranked).toHaveCount(3);
    expect(await ranked.evaluateAll((entries) => entries.map((entry) => (entry as HTMLElement).dataset.position)))
      .toEqual(['support', 'oppose', 'oppose']);
    expect((await ranked.nth(0).boundingBox())!.y).toBeLessThan((await ranked.nth(1).boundingBox())!.y);
    const citationPage = `/work/knowledge/${documentId}/versions/${replacementId}`;
    await member.goto(citationPage);
    await member.getByText('Choose a passage', { exact: true }).click();
    await member.getByLabel('Section', { exact: true }).selectOption('application-follow-up');
    await member.getByLabel('Section text', { exact: true }).evaluate((element, quote) => {
      const field = element as HTMLTextAreaElement;
      const offset = field.value.indexOf(quote);
      field.focus();
      field.setSelectionRange(offset, offset + quote.length);
    }, 'Confirm receipt');
    await member.getByRole('button', { name: 'Use selected wording', exact: true }).click();
    const handoff = member.getByRole('link', { name: 'Argue for this wording' });
    await expect(handoff).toHaveAttribute('href', expect.stringContaining(`${pinnedDiscussion}#compose=support&edition=${replacementId}`));
    await handoff.click();
    const handoffForm = member.getByRole('region', { name: 'Argument from a passage' });
    await expect(handoffForm.locator('blockquote')).toContainText('Confirm receipt');
    await handoffForm.getByRole('link', { name: 'Cancel', exact: true }).click();
    await expect(member).toHaveURL(`${citationPage}#application-follow-up`);
    await sponsor.goto(proposal.path);
    await sponsor.getByRole('link', { name: 'Revise candidate' }).click();
    await sponsor.getByLabel('Section to edit').selectOption({ label: '3. Measurement and reporting' });
    await sponsor.getByLabel('Section text').fill('Report completed observations with the governing target once per quarter.');
    await sponsor.getByLabel('Proposal rationale').fill('Specify the cadence that follows from the discussion.');
    await sponsor.getByRole('button', { name: 'Review replacement' }).click();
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
      await expect(returningReader.getByRole('heading', { name: /^Earlier discussion on v\d+$/ })).toBeVisible();
      await expect(returningReader.getByRole('link', { name: /^candidate v\d+$/ })).toHaveAttribute('href', expect.stringMatching(`/${replacementId}$`));
      await expect(returningReader.getByRole('heading', { name: input.title })).toBeVisible();
      await expect(returningReader.getByText('Argue against', { exact: true })).toHaveCount(0);
      await expect(returningReader.getByText('Specify the cadence that follows from the discussion.')).toHaveCount(0);
      await returningReader.getByRole('link', { name: /^Return to candidate v\d+$/ }).click();
      await expect(returningReader).toHaveURL(`${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: activeId })}`);
      await expect(returningReader.getByRole('heading', { name: input.title })).toHaveCount(0);
      await expect(returningReader.getByText(/^Argue against v\d+$/)).toBeVisible();
      await returningReader.goto(`${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: saved.id })}`);
      await expect(returningReader.getByText('Arguments are unavailable.')).toBeVisible();
      await expect(returningReader.getByRole('link', { name: /^candidate v\d+$/ })).toHaveCount(0);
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
