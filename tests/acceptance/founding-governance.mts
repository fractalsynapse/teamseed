import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { apiEndpoint } from '../../packages/ui/src/site/api-client.ts';
import { csrfForRequest } from '../../packages/access/src/browser-sessions.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sitePath } from '../../packages/ui/src/site/routes.ts';
import { sandboxMcpClient } from './live-clients.ts';
import { provisionNeutralMcpToken } from './neutral-fixture.ts';
import { sql } from '../visual/db.mts';
import { foundingCaptures } from '../visual/founding-captures.mts';
import { electorate } from './founding-setup-fixture.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;

export async function browserOperation(context, id, { path = {}, query, data, expected, method = 'POST' } = {}) {
  const url = new URL(expandPath(apiEndpoint(id), path), origin);
  if (query) url.search = new URLSearchParams(query).toString();
  if (expected === undefined) return context.request.get(url.href);
  const cookie = (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join('; ');
  const token = csrfForRequest(new Request(url, { headers: { Cookie: cookie } }));
  assert.ok(token, 'ordinary browser context has CSRF proof');
  const response = await context.request.fetch(url.href, { method, data, headers: {
    Origin: origin, 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': token,
  } });
  assert.equal(response.status(), expected, `${id}: ${response.ok() ? '' : await response.text()}`);
  return response;
}

export async function read(context, id, params) {
  const result = await browserOperation(context, id, params);
  assert.equal(result.status(), 200, `${id}: ${result.ok() ? '' : await result.text()}`);
  return result.json();
}

export async function write(context, id, data, expected, path) {
  return (await browserOperation(context, id, { data, expected, path })).json();
}

export async function enroll(browser, operator, chamber, nickname, { addUser, signIntoProvider }, organization) {
  const provider = await addUser('teamseed', { nickname });
  const initial = await write(operator, 'createInvitation', { email: provider.email, class: chamber,
    ...(organization && { organizationId: organization.id, affiliationEvidence: 'Checked against the verified founding organization roster.' }),
  }, 201);
  await expect.poll(async () => {
    const list = await read(operator, 'listManagedInvitations');
    return list.items.find(({ id }) => id === initial.id)?.accountSetup;
  }, { timeout: 15000 }).toBe('existing_account');
  const member = await browser.newContext();
  const page = await member.newPage();
  const destination = sitePath('invitation', { invitationId: initial.id });
  await page.goto(new URL(destination, origin).href);
  await page.getByRole('link', { name: 'Use your cooperative account', exact: true }).click();
  await signIntoProvider(page, provider);
  await expect(page.getByRole('heading', { name: 'Review invitation' })).toBeVisible();
  const invitation = await read(member, 'getInvitation', { path: { invitationId: initial.id } });
  const pending = await write(member, 'acceptInvitation', { expectedRevision: invitation.revision }, 200, { invitationId: initial.id });
  assert.equal(pending.state, 'pending');
  if (chamber === 'supporters' || organization) return { member, pending, chamber };
  const admitted = await write(operator, 'decideMembership', { expectedRevision: pending.revision, decision: 'admit',
    reason: 'Recorded administrator admission for the founding pilot.' }, 200, { membershipId: pending.id });
  assert.equal(admitted.state, 'active');
  return { member, chamber };
}

export async function prepare(operator, current, version) {
  const candidate = await write(operator, 'createDocumentVersion', {
    baseVersionId: current.versionId, title: current.title, summary: version.summary, bodyMarkdown: version.bodyMarkdown, links: [],
    ...(version.rules && { votingRules: version.rules }),
  }, 201, { documentId: current.documentId });
  assert.equal(candidate.number, 2);
  const created = await write(operator, 'createProposal', { documentId: current.documentId, baseVersionId: current.versionId,
    candidateVersionId: candidate.id, title: current.title, rationale: 'Apply the adopted founding workflow to the first regular revision.' }, 201);
  const path = { proposalId: created.id };
  const reviewed = await write(operator, 'sendProposalForReview', { candidateVersionId: candidate.id, expectedRevision: created.revision }, 200, path);
  await write(operator, 'openDeliberation', { candidateVersionId: candidate.id, expectedRevision: reviewed.revision }, 200, path);
  const preview = await read(operator, 'previewBallot', { path, query: { candidateVersionId: candidate.id } });
  assert.equal(preview.mode, 'binding');
  return { preview, candidate, path };
}

export async function firstDecision(operator, prepared, voters, expected, choiceFor = chamber => chamber === 'growers' ? 'approve' : 'reject') {
  const { preview, candidate, path } = prepared;
  const closesAt = new Date(Date.now() + 8000).toISOString();
  const pinned = { candidateVersionId: candidate.id, policyVersionId: preview.policy.id };
  const ballot = await write(operator, 'openBallot', { ...pinned, opensAt: new Date().toISOString(), closesAt,
    effectiveAtIfAdopted: closesAt }, 201, path);
  assert.equal(ballot.mode, 'binding');
  const ballotPath = { ballotId: ballot.id };
  assert.deepEqual((await read(operator, 'getBallot', { path: ballotPath })).slots, [], 'founder grant gives no voting seat');
  const receipts = [];
  for (const { member, chamber } of voters) {
    const { slots, policyEditionNumber } = await read(member, 'getBallot', { path: ballotPath });
    assert.equal(policyEditionNumber, 1);
    assert.equal(slots.length, 1);
    const receipt = await write(member, 'castVote', { candidateVersionId: pinned.candidateVersionId,
      participationId: slots[0].id, choice: choiceFor(chamber) }, 200, ballotPath);
    receipts.push({ member, receipt });
  }
  await expect.poll(async () => (await read(operator, 'getBallot', { path: ballotPath })).ballot.state, { timeout: 20000 })
    .toBe('closed');
  const decision = await write(operator, 'finalizeBallot', pinned, 200, ballotPath);
  assert.equal(decision.outcome, expected);
  assert.equal(decision.policyVersionId, pinned.policyVersionId);
  assert.equal(decision.adoptedVersionId, expected === 'adopted' ? candidate.id : null);
  const { member, receipt } = receipts[0];
  assert.equal((await read(member, 'getVoteReceipt', { path: { ...ballotPath, receiptId: receipt.id } })).id, receipt.id);
  return { decision, vote: { member, receipt } };
}

async function verifyOrganizationAdmission(browser, operator, provider) {
  const organization = await write(operator, 'createMembershipOrganization', { name: 'Riverbend Seed Exchange' }, 201);
  const { member, pending } = await enroll(browser, operator, 'local-shops', 'organization-representative', provider, organization);
  const before = await read(member, 'getSession');
  assert.ok(before.memberships.some(item => item.id === pending.id && item.organizationId === organization.id));
  await write(operator, 'decideMembership', { expectedRevision: pending.revision, decision: 'admit',
    reason: 'Verified this organization’s submitted credentials.' }, 200, { membershipId: pending.id });
  const admitted = await read(member, 'getSession');
  assert.ok(!admitted.membershipParticipation.some(item => item.membershipId === pending.id));
  const options = await read(operator, 'listRepresentativeOptions', { path: { membershipId: pending.id } });
  assert.deepEqual(options.items.map(({ id }) => id), [before.participantId]);
  await write(operator, 'createRepresentation', { membershipId: pending.id, participantId: before.participantId,
    reason: 'The organization verified independent authority to represent this holding.' }, 201);
  const represented = await read(member, 'getSession');
  assert.ok(represented.membershipParticipation.some(item => item.membershipId === pending.id && item.capacity === 'authorized_representative'));
  await member.close();
}

async function verifyFoundedPublicReader(browser, operator, source, candidate, adoptedDecision) {
  const preview = await write(operator, 'createPublicationPreview', { slug: 'riverbend-bylaws', source: {
    kind: 'document', documentId: source.documentId, versionId: candidate,
  } }, 201);
  assert.equal(preview.canPublish, true);
  await write(operator, 'publishEdition', { digest: preview.digest }, 201, { previewId: preview.id });
  const visitor = await browser.newPage({ baseURL: origin });
  try {
    const path = apiEndpoint('getPublicWorkspaceProfile');
    const profile = await (await visitor.request.get(path)).json();
    assert.equal(profile.publicReaderMode, 'built_in');
    const exact = `/record/riverbend-bylaws/versions/${candidate}`;
    assert.equal((await visitor.goto(exact))?.status(), 200);
    await expect(visitor.getByRole('heading', { name: source.title, level: 1 })).toBeVisible();
    const download = await visitor.request.get(`${apiEndpoint('downloadPublicKnowledgeExport')}?shelves=bylaws`);
    assert.equal(download.status(), 200);
    const content = await download.text();
    assert.match(content, /^# Riverbend Cooperative public knowledge pack/m);
    assert.ok(content.includes(`Citation: <${origin}${exact}>`));
    if (adoptedDecision) {
      const decision = await write(operator, 'createPublicationPreview', { slug: 'riverbend-bylaws-adoption',
        source: { kind: 'decision', decisionId: adoptedDecision.id } }, 201);
      assert.equal(decision.canPublish, true);
      await write(operator, 'publishEdition', { digest: decision.digest }, 201, { previewId: decision.id });
      assert.equal((await visitor.goto('/record/riverbend-bylaws-adoption'))?.status(), 200);
      await expect(visitor.getByText(/^Riverbend Cooperative adopted/)).toBeVisible();
    }
  } finally { await visitor.close(); }
}

async function verifyRenamedChamber(operator, vote) {
  const directory = await read(operator, 'listManagedChambers');
  const chamber = directory.items.find(({ class: id }) => id === vote.receipt.class);
  assert.ok(chamber);
  const result = await browserOperation(operator, 'updateChamber', { path: { chamberId: chamber.id }, method: 'PATCH',
    data: { expectedRevision: chamber.revision, name: 'River growers' }, expected: 200 });
  assert.equal((await result.json()).name, 'River growers');
  const { ballotId, id: receiptId } = vote.receipt;
  const reopened = await read(vote.member, 'getVoteReceipt', { path: { ballotId, receiptId } });
  assert.deepEqual(reopened, vote.receipt);
  assert.equal(reopened.chamberName, 'Growers');
}

async function captureBindingPreview(owner, receipt) {
  if (!process.env.TEAMSEED_FOUNDING_VISUAL) return;
  const visuals = await foundingCaptures('proposal-review');
  const documentId = 'doc_workshop_booking';
  const versionId = 'ver_workshop_booking_1';
  let passed = false;
  try {
    sql(`INSERT INTO documents (id, workspace_id, document_type, title, visibility)
      SELECT '${documentId}', workspace_id, 'guide', 'Workshop booking rules', 'organization' FROM installation_workspace;
      INSERT INTO document_editions (id, document_id, number, author_id, created_at, content)
      SELECT '${versionId}', '${documentId}', 1, '${receipt.recordedById}', clock_timestamp(),
        '{"title":"Workshop booking rules","summary":"Rules for shared workshop reservations.","bodyMarkdown":"## Reservations\\nReserve workshop times in advance.","links":[],"measureTargets":[]}'::jsonb;
      WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${documentId}', '${versionId}', 'audit_binding_preview_guide', clock_timestamp())), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;`);
    const { path, preview, candidate } = await prepare(owner, { documentId, versionId, title: 'Workshop booking rules' }, {
      summary: 'Support courtesy releases of unused reservations.',
      bodyMarkdown: '## Reservations\nReserve workshop times in advance. Release a reservation when it is no longer needed.',
    });
    assert.equal(preview.policy.id, receipt.policy.versionId);
    assert.deepEqual(preview.electorate.classes.map(row => row.eligibleSlots), [3, 2]);
    for (const notice of (await read(owner, 'listNotices')).items.filter(item => !item.readAt)) {
      await write(owner, 'markNoticeRead', undefined, 200, { noticeId: notice.id });
    }
    const route = sitePath('proposal-review', path) + '?' + new URLSearchParams({ candidateVersionId: candidate.id, tab: 'ballot' });
    const page = await owner.newPage();
    await page.goto(new URL(route, origin).href);
    await expect(page.getByRole('heading', { name: 'Prepare ballot' })).toBeVisible();
    await expect(page.getByText('Binding ballot', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Riverbend voting policy · v1' })).toHaveAttribute('href', receipt.policy.path);
    await page.getByLabel('Voting opens').fill('2026-12-10T10:00');
    await page.getByLabel('Voting closes').fill('2026-12-12T17:00');
    await page.getByLabel('Effective if adopted').fill('2026-12-15T09:00');
    await page.getByRole('heading', { level: 1 }).click();
    await visuals.capture(page, 'binding-ballot', 'founding administrator',
      'Review the pinned candidate, binding mode, policy edition and eligible seats after entering the voting window',
      { path: new URL(route, origin).pathname });
    await page.getByRole('radio', { name: 'Open now' }).check();
    await page.getByRole('radio', { name: 'Schedule for later' }).check();
    await expect(page.getByLabel('Voting opens')).toHaveValue('2026-12-10T10:00');
    passed = true;
    await page.close();
  } finally {
    await visuals.finish(passed);
  }
}

export async function exerciseFoundingGovernance(browser, owner, receipt, draft, provider) {
  assert.deepEqual((await read(owner, 'listDecisions')).items, []);
  assert.deepEqual((await read(owner, 'listMemberships')).items, []);
  const setupBooks = (await read(owner, 'listDocuments')).items;
  assert.equal(setupBooks.length, 2);
  const voters = [];
  for (const [chamber, people] of Object.entries(electorate)) {
    for (const nickname of people) voters.push(await enroll(browser, owner, chamber, nickname, provider));
  }
  const { pending } = await enroll(browser, owner, 'supporters', 'decision-applicant', provider);
  await write(owner, 'decideMembership', { expectedRevision: pending.revision, decision: 'admit',
    reason: 'This chamber requires an adopted decision.' }, 409, { membershipId: pending.id });

  const bylaws = await prepare(owner, receipt.bylaws, { summary: 'Confirm separate admission evidence.',
    bodyMarkdown: draft.bylaws.bodyMarkdown + '\n\nThe recorded pilot authorizes admitting the founding Supporters applicant.' });
  assert.equal(bylaws.preview.policy.id, receipt.policy.versionId);
  const model = draft.policy.rules.aggregation.method;
  const weighted = model === 'weighted_class_share';
  const { decision, vote } = await firstDecision(owner, bylaws, voters, weighted ? 'adopted' : 'rejected');
  if (weighted) {
    const path = { membershipId: pending.id };
    const evidence = await write(owner, 'recordMembershipAdmissionEvidence', { decisionId: decision.id, expectedRevision: pending.revision,
      authorizedOutcome: 'admit', verificationStatement: 'The effective edition names the founding Supporters applicant.' }, 200, path);
    await write(owner, 'decideMembership', { expectedRevision: evidence.revision, decision: 'admit',
      reason: 'Verified recorded governing decision.' }, 200, path);
  }
  const amendment = await prepare(owner, receipt.policy, { summary: 'Clarify how quorum applies.',
    bodyMarkdown: draft.policy.document.bodyMarkdown + '\n\nRequired chambers independently meet their recorded quorum.', rules: draft.policy.rules });
  assert.equal(amendment.preview.policy.id, receipt.policy.versionId);
  const { decision: noQuorum } = await firstDecision(owner, amendment, voters.filter(({ chamber }) => chamber === 'growers'), 'no_quorum');
  assert.equal(noQuorum.policyVersionId, receipt.policy.versionId);
  const pack = await write(owner, 'createKnowledgeExport', {}, 201);
  const snapshot = await read(owner, 'getKnowledgeExport', { path: { exportId: pack.exportId } });
  assert.deepEqual(snapshot.receipt, pack);
  assert.deepEqual(new Set(snapshot.editions.map(edition => edition.versionId)),
    new Set([receipt.policy.versionId, weighted ? bylaws.candidate.id : receipt.bylaws.versionId]));
  const download = await browserOperation(owner, 'downloadKnowledgeExport', { path: { exportId: pack.exportId } });
  assert.equal(download.status(), 200);
  assert.equal(createHash('sha256').update(await download.body()).digest('hex'), pack.sha256);

  await write(owner, 'createAgentGrant', { agentId: 'sponsored-drafter', scopes: ['decisions:read', 'knowledge:read', 'knowledge:export'],
    targetIds: [receipt.bylaws.documentId, receipt.policy.documentId], expiresAt: new Date(Date.now() + 600000).toISOString() }, 201);
  const { client, transport } = sandboxMcpClient(await provisionNeutralMcpToken());
  try {
    await client.connect(transport);
    assert.ok((await client.listTools()).tools.every(tool => !/setup|claim|complete/i.test(tool.name)));
    const reply = await client.callTool({ name: 'teamseed_get_decision', arguments: { decisionId: decision.id } });
    assert.equal(reply.isError ?? false, false);
    const { classTallies, ...agentDecision } = decision;
    assert.ok(classTallies?.length, 'the operator can read the frozen class tally');
    assert.deepEqual(reply.structuredContent, { ok: true, result: agentDecision });
    const resource = await client.readResource({ uri: pack.resourceUri });
    assert.deepEqual(JSON.parse(resource.contents[0].text), snapshot);
    const exactDecision = await client.readResource({ uri: decision.citationUri });
    assert.deepEqual(JSON.parse(exactDecision.contents[0].text), agentDecision);
  } finally {
    await client.close();
  }
  await captureBindingPreview(owner, receipt);
  await verifyFoundedPublicReader(browser, owner, receipt.bylaws, weighted ? bylaws.candidate.id : receipt.bylaws.versionId,
    weighted ? decision : undefined);
  await verifyRenamedChamber(owner, vote);
  await verifyOrganizationAdmission(browser, owner, provider);
}
