import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { sitePath } from '../../../packages/ui/src/site/routes.ts';
import { sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { sessionCommands } from './session-commands.ts';
import { signIn } from './sign-in.ts';

const documentId = 'doc_fractal_synapse_bylaws';
const account = '/work/account';
const roles = ['employee', 'customer', 'supplier', 'investor'] as const;

test.use({ trace: 'off' });

test('a sponsored bylaws draft needs a proposal, eligible voters and a binding installation to take effect', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile || !process.env.TEAMSEED_ACCEPTANCE_PROJECT?.startsWith('teamseed-audit-'),
    'This writes one simulated bylaws decision with disposable accounts.');
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const operator = page;
  const voters: Page[] = [];
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  let revokeGrant: (() => Promise<unknown>) | undefined;
  try {
    await signIn(operator, account, 'operator');
    for (const role of roles) {
      const voter = await browser.newPage({ baseURL });
      voters.push(voter);
      await signIn(voter, account, role);
    }
    const commands = await sessionCommands(operator);
    const { effectiveVersion: before } = await commands.read('getDocument', { documentId });
    const grant = await commands.write('createAgentGrant', { agentId: 'sponsored-drafter', targetIds: [documentId],
      scopes: ['knowledge:read', 'knowledge:draft', 'proposals:draft'], expiresAt: new Date(Date.now() + 600_000).toISOString() }, {}, 201);
    revokeGrant = () => commands.write('revokeAgentGrant', {
      expectedRevision: grant.revision, reason: 'Complete the disposable bylaws lifecycle audit.',
    }, { grantId: grant.id });
    await client.connect(transport);
    const titled = 'Fractal Synapse bylaws';
    const edition = await client.callTool({ name: 'teamseed_draft_version', arguments: {
      documentId, baseVersionId: before.id, title: titled, bodyMarkdown: before.bodyMarkdown + '\n\n## Meeting record\n\nKeep a dated record of member decisions.',
      summary: 'Add an explicit meeting record requirement.', links: [], idempotencyKey: randomUUID(),
    } });
    expect(edition.isError, JSON.stringify(edition.structuredContent)).not.toBe(true);
    const { result: saved } = edition.structuredContent as { result: { id: string; number: number; path: string; citationUri: string } };
    const agentRead = await client.callTool({ name: 'teamseed_get_document_version', arguments: { documentId, versionId: saved.id } });
    expect(agentRead.structuredContent).toMatchObject({ ok: true, result: { id: saved.id } });
    expect(agentRead.structuredContent).not.toHaveProperty('result.draftProposalHandoff');
    const exactResource = (await client.readResource({ uri: saved.citationUri })).contents[0];
    expect('text' in exactResource && JSON.parse(exactResource.text as string)).not.toHaveProperty('draftProposalHandoff');
    expect((await operator.goto(saved.path))?.status()).toBe(200);
    await expect(operator.getByRole('heading', { name: titled, level: 1, exact: true })).toBeVisible();
    await expect(operator.getByRole('link', { name: 'Prepare ballot' })).toHaveCount(0);
    await operator.goto(before.path);
    const editionHelp = operator.getByRole('button', { name: 'Help: Document editions' });
    await editionHelp.press('Enter');
    await expect(operator.getByRole('dialog', { name: 'Document editions' })).toBeVisible();
    await operator.keyboard.press('Escape');
    await expect(editionHelp).toBeFocused();
    await operator.goto(saved.path);
    const handoff = operator.getByRole('link', { name: 'Propose this draft' });
    const handoffPath = (await handoff.getAttribute('href'))!;
    expect((await voters[0].request.get(saved.path)).status()).toBe(404);
    expect((await voters[0].request.get(handoffPath)).status()).toBe(404);
    await handoff.click();
    await expect(operator.getByRole('link', { name: `Read draft v${saved.number}` })).toHaveAttribute('href', saved.path);
    const proposalInput = { documentId, baseVersionId: before.id, candidateVersionId: saved.id, title: 'Meeting records amendment',
      rationale: 'Give all members a record of past decisions.', reuseCandidateProposal: true };
    await operator.getByRole('textbox', { name: 'Proposal title' }).fill(proposalInput.title);
    await operator.getByRole('textbox', { name: 'Why are you proposing this?' }).fill(proposalInput.rationale);
    await operator.getByRole('button', { name: 'Send for review' }).click();
    await expect(operator.getByText('In review', { exact: true })).toBeVisible();
    const help = operator.getByRole('button', { name: 'Help: From proposal to decision' });
    await help.click();
    const dialog = operator.getByRole('dialog', { name: 'From proposal to decision' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(help).toBeFocused();
    const [proposal, sameProposal] = await Promise.all([
      commands.write('createProposal', proposalInput, {}, 201),
      commands.write('createProposal', { ...proposalInput, rationale: 'Try to overwrite the saved rationale.' }, {}, 201),
    ]);
    expect(sameProposal).toEqual(proposal);
    expect(proposal).toMatchObject({ state: 'in_review', candidateVersionId: saved.id, rationale: proposalInput.rationale });
    await operator.goto(saved.path);
    await expect(operator.getByRole('link', { name: 'Open proposal' })).toHaveAttribute('href', proposal.reviewPath);
    await operator.goto(handoffPath);
    await expect(operator).toHaveURL(new RegExp(`candidateVersionId=${saved.id}$`));
    await operator.getByRole('button', { name: 'Open deliberation' }).click();
    await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
    await operator.goto(proposal.reviewPath);
    await operator.getByRole('link', { name: 'Prepare ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Prepare ballot' })).toBeVisible();
    const proposalParams = { proposalId: proposal.id };
    const preview = await commands.read('previewBallot', proposalParams, new URLSearchParams({ candidateVersionId: saved.id }));
    expect(preview).toMatchObject({ mode: 'sandbox', candidateVersionId: saved.id });
    const opensAt = new Date();
    const closesAt = new Date(opensAt.getTime() + 18_000);
    const pins = { candidateVersionId: saved.id, policyVersionId: preview.policy.id };
    const ballot = await commands.write('openBallot', { ...pins, opensAt: opensAt.toISOString(),
      closesAt: closesAt.toISOString(), effectiveAtIfAdopted: closesAt.toISOString() }, proposalParams, 201);
    const ballotParams = { ballotId: ballot.id };
    await operator.goto(ballot.path);
    await expect(operator.getByRole('heading', { name: 'Manage ballot' })).toBeVisible();
    await expect(operator.getByRole('button', { name: 'Cast vote' })).toHaveCount(0);

    for (const voter of voters) {
      await voter.goto(ballot.path);
      await voter.getByRole('radio', { name: `Approve v${saved.number}` }).check();
      if (voter === voters[0]) {
        await voter.setViewportSize({ width: 320, height: 740 });
        const button = voter.getByRole('button', { name: 'Help: Voting and eligibility' });
        await button.click();
        const sheet = voter.getByRole('dialog', { name: 'Voting and eligibility' });
        await expect(sheet).toBeVisible();
        expect(await sheet.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);
        await sheet.getByRole('button', { name: 'Close' }).click();
        await expect(voter.getByRole('radio', { name: `Approve v${saved.number}` })).toBeChecked();
      }
      await voter.getByRole('button', { name: 'Cast vote' }).click();
      await expect(voter.getByRole('status')).toContainText('Vote received');
    }
    await expect.poll(async () => (await commands.read('getBallot', ballotParams)).ballot.state, { timeout: 24_000 }).toBe('closed');
    await operator.reload();
    await operator.getByRole('button', { name: 'Finalize ballot' }).click();
    await expect(operator.getByText('This is a sandbox decision.', { exact: true })).toBeVisible();
    await operator.getByRole('button', { name: 'Help: What the decision means' }).click();
    await expect(operator.getByRole('dialog', { name: 'What the decision means' })).toContainText('sandbox decision');
    await operator.keyboard.press('Escape');
    const decisionId = new URL(operator.url()).pathname.split('/').at(-1)!;
    expect(await commands.read('getDecision', { decisionId })).toMatchObject({
      candidateVersionId: saved.id, mode: 'sandbox', outcome: 'adopted', adoptedVersionId: null,
    });
    expect((await commands.read('getDocument', { documentId })).effectiveVersion.id).toBe(before.id);
    await voters[0].goto(sitePath('document', { documentId }));
    await expect(voters[0].getByText(new RegExp(`Version ${before.number} in force`))).toBeVisible();
  } finally {
    try {
      await revokeGrant?.();
    } finally {
      await client.close();
      await Promise.allSettled(voters.map((voter) => voter.close()));
    }
  }
});
