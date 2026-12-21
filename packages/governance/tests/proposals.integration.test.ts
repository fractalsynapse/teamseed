import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { createBook, createEdition } from '../../knowledge/tests/document-writes-fixture.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { listProposalCandidates, listProposals } from '../src/proposal-lists.ts';
import { getProposal } from '../src/proposal-records.ts';
import { createProposal, replaceCandidate, reviewProposal } from '../src/proposal-writes.ts';
import { listAuditEvents } from '../src/argument-audit.ts';
import { listArguments } from '../src/argument-records.ts';
import { moderateArgument, postArgument, reviseArgument } from '../src/argument-writes.ts';
import { listArgumentComments, moderateArgumentThread, postArgumentComment } from '../src/argument-comments.ts';
import { readDraftProposalHandoff } from '../src/draft-proposal-handoff.ts';

test('browser draft handoff serializes distinct keys and reopens historical candidates at their exact review', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspaceId = `ws_${randomUUID()}`;
  const sponsor: Principal = { id: 'sponsor', kind: 'human', workspaceId, teamIds: [], sessionDigest: 'test-session',
    capabilities: ['knowledge:draft', 'proposals:draft', 'proposals:submit', 'proposals:read'] };
  try {
    await pool.query("INSERT INTO workspaces (id, name) VALUES ($1, 'Draft handoff cooperative')", [workspaceId]);
    const { id: documentId } = await createBook(publishing, pool, sponsor, { title: 'Guide', type: 'guide' }, randomUUID());
    const makeEdition = async (bodyMarkdown: string) => await createEdition(publishing, pool, sponsor, documentId, {
      title: 'Guide', bodyMarkdown, baseVersionId: null, summary: 'Review guide.', links: [],
    }, randomUUID()) as { id: string };
    const candidate = await makeEdition('The exact agent draft.');
    await pool.query('UPDATE document_editions SET author_id=$2 WHERE id=$1', [candidate.id, 'scoped-agent']);
    await pool.query('INSERT INTO edition_evidence (version_id, sponsor_id) VALUES ($1, $2)', [candidate.id, sponsor.id]);
    const read = async (actor: Principal, id: string) => {
      const snapshot = await readBooks(publishing, pool, actor, new Date());
      const edition = snapshot.exact(documentId, id);
      return edition && readDraftProposalHandoff(pool, actor, snapshot, snapshot.book(documentId), edition);
    };
    assert.equal((await read(sponsor, candidate.id))?.mode, 'prepare');
    const input = { documentId, candidateVersionId: candidate.id, baseVersionId: null, title: 'Exact proposal',
      rationale: 'Give members the saved text.', reuseCandidateProposal: true };
    const noBrowser = { ...sponsor, sessionDigest: undefined };
    const noSubmit = { ...sponsor, capabilities: sponsor.capabilities.filter(capability => capability !== 'proposals:submit') };
    const otherReader = { ...sponsor, id: 'other' };
    for (const actor of [noBrowser, noSubmit, otherReader]) {
      assert.equal(await read(actor, candidate.id), undefined);
      await assert.rejects(createProposal(publishing, pool, actor, input, randomUUID()), { status: 404 });
    }
    const key = randomUUID();
    const [created, reused] = await Promise.all([
      createProposal(publishing, pool, sponsor, input, key),
      createProposal(publishing, pool, sponsor, input, randomUUID()),
    ]);
    assert.deepEqual(created, reused);
    const unrelatedInput = { ...input, title: 'Different title' };
    assert.deepEqual(await createProposal(publishing, pool, sponsor, unrelatedInput, randomUUID()), created);
    assert.equal((await pool.query('SELECT id FROM proposals WHERE document_id=$1', [documentId])).rowCount, 1);
    const replacement = await makeEdition('A replacement draft.');
    await replaceCandidate(publishing, pool, sponsor, created.id, {
      expectedCandidateVersionId: candidate.id, candidateVersionId: replacement.id, rationale: 'Update the text.',
    }, randomUUID());
    const historical = await createProposal(publishing, pool, sponsor, input, key);
    assert.equal(historical.candidateVersionId, replacement.id);
    assert.equal(historical.reviewPath, created.reviewPath);
    assert.deepEqual(await read(sponsor, candidate.id), { mode: 'resume', path: created.reviewPath });
    const unsent = await makeEdition('A separate draft saved before adoption.');
    await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,now())), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [documentId, replacement.id, 'decision_handoff_test']);
    assert.equal(await read(sponsor, unsent.id), undefined);
    await assert.rejects(createProposal(publishing, pool, sponsor, { ...input, candidateVersionId: unsent.id }, randomUUID()),
      { status: 409, code: 'version_conflict' });
  } finally {
    await pool.end();
  }
});

test('proposal privacy precedes paging, a competing revision loses, and a stale base blocks review', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspaceId = `ws_${randomUUID()}`;
  const author: Principal = { id: 'author', kind: 'human', workspaceId, teamIds: [], capabilities: ['knowledge:draft', 'proposals:draft', 'proposals:submit', 'proposals:read'] };
  const reviewer: Principal = { ...author, id: 'reviewer', capabilities: ['proposals:review', 'proposals:read'] };
  const member: Principal = { ...author, id: 'member', capabilities: ['proposals:read'] };
  const createVersion = async (documentId: string, bodyMarkdown: string) => {
    const result = await createEdition(publishing, pool, author, documentId, {
      baseVersionId: null, title: 'Guide', summary: 'Review guide.', links: [], bodyMarkdown,
    }, randomUUID());
    return (result as { id: string }).id;
  };
  try {
    await pool.query("INSERT INTO workspaces (id, name) VALUES ($1, 'Acceptance cooperative')", [workspaceId]);
    await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);
    const { id: documentId } = await createBook(publishing, pool, author, { title: 'Guide', type: 'guide' }, randomUUID());
    const version = await createVersion(documentId, 'First version');
    const request = { documentId, baseVersionId: null, candidateVersionId: version, title: 'Guide proposal', rationale: 'Offer support.' };
    const key = randomUUID();
    const proposal = await createProposal(publishing, pool, author, request, key);
    assert.deepEqual(await createProposal(publishing, pool, author, request, key), proposal);
    assert.deepEqual(await listProposals(publishing, pool, member, { limit: 1 }), { items: [], nextCursor: null });
    await assert.rejects(getProposal(publishing, pool, reviewer, proposal.id), { status: 404 });
    assert.equal((await readBooks(publishing, pool, member, new Date())).exact(documentId, version), undefined);
    const auditReader = { ...reviewer, capabilities: [...reviewer.capabilities, 'audit:read'] };
    const [redacted] = (await listAuditEvents(publishing, pool, auditReader, {})).items;
    assert.equal(redacted.target.id, proposal.id);
    assert.equal(redacted.targetLabel, undefined);
    assert.equal(redacted.actorLabel, undefined);
    const [named] = (await listAuditEvents(publishing, pool, { ...author, capabilities: [...author.capabilities, 'audit:read'] }, {})).items;
    assert.equal(named.targetLabel, 'Guide · v1');

    const alternatives = [await createVersion(documentId, 'Second candidate'), await createVersion(documentId, 'Third candidate')];
    const result = await Promise.allSettled(alternatives.map((candidateVersionId) => replaceCandidate(publishing, pool, author, proposal.id,
      { expectedCandidateVersionId: version, candidateVersionId, rationale: 'Compare the alternatives.' }, randomUUID())));
    assert.equal(result.filter(({ status }) => status === 'fulfilled').length, 1);
    for (const outcome of result) if (outcome.status === 'rejected') assert.equal(outcome.reason.status, 409);
    const active = (await getProposal(publishing, pool, author, proposal.id)).proposal;
    assert.notEqual(active.candidateVersionId, version);
    await assert.rejects(reviewProposal(publishing, pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId: version, expectedRevision: proposal.revision } }, randomUUID()), { status: 409 });

    const second = await createProposal(publishing, pool, author, { ...request, title: 'Another proposal' }, randomUUID());
    const firstPage = await listProposals(publishing, pool, author, { state: 'draft', limit: 1 });
    assert.ok(firstPage.nextCursor);
    const next = await listProposals(publishing, pool, author, { state: 'draft', limit: 1, cursor: firstPage.nextCursor });
    assert.deepEqual([...firstPage.items, ...next.items].map(({ id }) => id).sort(), [proposal.id, second.id].sort());
    assert.equal(next.nextCursor, null);
    await assert.rejects(listProposals(publishing, pool, member, { state: 'draft', limit: 1, cursor: firstPage.nextCursor }), { status: 400 });

    const enteredReview = await reviewProposal(publishing, pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId: active.candidateVersionId, expectedRevision: active.revision } }, randomUUID());
    const returned = await reviewProposal(publishing, pool, reviewer, proposal.id, { operation: 'requestProposalChanges',
      input: { candidateVersionId: active.candidateVersionId, expectedRevision: enteredReview.revision, notes: 'Clarify the applicant follow-up.' } }, randomUUID());
    await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,now())), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING',
      [documentId, version, `decision_${randomUUID()}`]);
    await assert.rejects(reviewProposal(publishing, pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId: active.candidateVersionId, expectedRevision: returned.revision } }, randomUUID()), { status: 409, code: 'version_conflict' });
    const latest = await createEdition(publishing, pool, author, documentId, {
      baseVersionId: version, title: 'Guide', summary: 'Use the new governing version.', links: [], bodyMarkdown: 'Offer applicants a direct contact.',
    }, randomUUID()) as { id: string };
    const replacement = { expectedCandidateVersionId: active.candidateVersionId, candidateVersionId: latest.id, rationale: 'Update the governing base and clarify who can help.' };
    await assert.rejects(replaceCandidate(publishing, pool, author, proposal.id, replacement, randomUUID()), { status: 409, code: 'version_conflict' });
    const rebase = { ...replacement, baseVersionId: version };
    const rebaseKey = randomUUID();
    const updated = await replaceCandidate(publishing, pool, author, proposal.id, rebase, rebaseKey);
    assert.equal(updated.baseVersionId, version);
    assert.equal(updated.candidateVersionId, latest.id);
    assert.deepEqual(await replaceCandidate(publishing, pool, author, proposal.id, rebase, rebaseKey), updated);
    const activeDetail = await getProposal(publishing, pool, author, proposal.id);
    assert.equal(activeDetail.comparison.baseVersion?.id, version);
    assert.equal(activeDetail.returnedComparison?.baseVersion?.id, active.candidateVersionId);
    const historical = await getProposal(publishing, pool, author, proposal.id, active.candidateVersionId);
    assert.equal(historical.proposal.candidateVersionId, latest.id);
    assert.equal(historical.comparison.baseVersion, null);
    assert.equal(historical.comparison.candidateVersion.id, active.candidateVersionId);
    assert.deepEqual(historical.actions, []);
    const page = await listProposalCandidates(publishing, pool, author, proposal.id, { limit: 1 });
    assert.equal(page.items[0].versionId, latest.id);
    assert.ok(page.nextCursor);
    const preceding = await listProposalCandidates(publishing, pool, author, proposal.id, { limit: 1, cursor: page.nextCursor });
    assert.equal(preceding.items[0].versionId, active.candidateVersionId);
    assert.equal(preceding.items[0].baseVersionId, null);
    await assert.rejects(getProposal(publishing, pool, author, proposal.id, alternatives.find((id) => id !== active.candidateVersionId)!), { status: 404 });
  } finally {
    await pool.end();
  }
});

test('moderation preserves the immutable argument and earlier candidates keep their discussion', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const author: Principal = { id: 'employee-author', kind: 'human', workspaceId: 'ws_fractal_synapse', teamIds: [],
    capabilities: ['knowledge:draft', 'knowledge:read', 'proposals:draft', 'proposals:submit', 'proposals:read', 'arguments:post', 'arguments:read'] };
  const operator: Principal = { ...author, id: 'governance-operator', capabilities: ['proposals:review', 'proposals:read', 'arguments:read', 'arguments:moderate', 'audit:read'] };
  const participant = await pool.query(`INSERT INTO workspace_participants (id, workspace_id, display_name)
    VALUES ($1,$2,'Morgan Author') ON CONFLICT (id) DO NOTHING`, [author.id, author.workspaceId]);
  try {
    const title = `Supplier support ${randomUUID()}`;
    const { id: documentId } = await createBook(publishing, pool, author, { title, type: 'guide' }, randomUUID());
    const edition = async (bodyMarkdown: string) => (await createEdition(publishing, pool, author, documentId, {
      title, baseVersionId: null, summary: 'Introduce the guide.', links: [], bodyMarkdown,
    }, randomUUID()) as { id: string }).id;
    const candidateVersionId = await edition('Contact the onboarding team.');
    const proposal = await createProposal(publishing, pool, author, { documentId, baseVersionId: null, candidateVersionId, title, rationale: 'Explain the process.' }, randomUUID());
    const awaiting = await reviewProposal(publishing, pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId, expectedRevision: proposal.revision } }, randomUUID());
    await reviewProposal(publishing, pool, operator, proposal.id, { operation: 'openDeliberation',
      input: { candidateVersionId, expectedRevision: awaiting.revision } }, randomUUID());
    const input = { candidateVersionId, position: 'support' as const, title: 'Introduce a guide', bodyMarkdown: 'Useful for applicants.', evidence: [] };
    const key = randomUUID();
    const argument = await postArgument(publishing, pool, author, proposal.id, input, key);
    const restrict = { reason: 'Review the wording.', visibility: 'restricted' as const };
    const restriction = await moderateArgument(publishing, pool, operator, proposal.id, argument.id, restrict, randomUUID());
    assert.equal(restriction.visibility, 'restricted');
    await assert.rejects(postArgument(publishing, pool, author, proposal.id, input, key), { status: 404 });
    const hidden = await listArguments(publishing, pool, author, proposal.id, { candidateVersionId });
    assert.deepEqual(hidden.items, []);
    assert.deepEqual(hidden.positionCounts, { support: 0, oppose: 0 });
    const { authorLabel, authorChamberName, ...withoutAuthorLabel } = argument;
    assert.equal(authorLabel, 'Morgan Author');
    assert.equal(authorChamberName, 'Employee chamber');
    const moderated = await listArguments(publishing, pool, operator, proposal.id, { candidateVersionId });
    assert.deepEqual(moderated.items, [withoutAuthorLabel]);
    const audit = await listAuditEvents(publishing, pool, operator, { limit: 100 });
    const event = audit.items.find(({ target }) => target.id === argument.id);
    assert.ok(event?.target.versionId);
    assert.equal(event.chamberName, 'Employee chamber');
    const { rows: [persisted] } = await pool.query('SELECT reason FROM proposal_argument_moderation WHERE id = $1', [event.id]);
    assert.equal(persisted.reason, restrict.reason);
    await moderateArgument(publishing, pool, operator, proposal.id, argument.id, { reason: 'Wording checked.', visibility: 'visible' }, randomUUID());
    assert.deepEqual(await postArgument(publishing, pool, author, proposal.id, input, key), argument);
    const replacement = await edition('Contact the onboarding team by email.');
    await replaceCandidate(publishing, pool, author, proposal.id, { expectedCandidateVersionId: candidateVersionId, candidateVersionId: replacement,
      rationale: 'Specify the available channel.' }, randomUUID());
    assert.deepEqual((await listArguments(publishing, pool, author, proposal.id, {})).items, []);
    assert.deepEqual((await listArguments(publishing, pool, author, proposal.id, { candidateVersionId })).items, [argument]);
    await assert.rejects(postArgument(publishing, pool, author, proposal.id, input, randomUUID()), { status: 409 });
  } finally {
    if (participant.rowCount) {
      await pool.query('DELETE FROM workspace_participants WHERE id=$1 AND workspace_id=$2', [author.id, author.workspaceId]);
    }
    await pool.end();
  }
});

test('thread moderation hides every descendant and exact argument revisions retain original comments', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const author: Principal = { id: 'employee-author', kind: 'human', workspaceId: 'ws_fractal_synapse', teamIds: [],
    capabilities: ['knowledge:draft', 'knowledge:read', 'proposals:draft', 'proposals:submit', 'proposals:read', 'arguments:post', 'arguments:read'] };
  const operator: Principal = { ...author, id: 'governance-operator',
    capabilities: ['proposals:review', 'proposals:read', 'arguments:read', 'arguments:moderate', 'audit:read'] };
  try {
    const title = `Guide ${randomUUID()}`;
    const { id: documentId } = await createBook(publishing, pool, author, { title, type: 'guide' }, randomUUID());
    const { id: candidateVersionId } = await createEdition(publishing, pool, author, documentId, { title, baseVersionId: null,
      summary: 'A guide for working applications.', links: [], bodyMarkdown: '# Guide\n\nA direct path.' }, randomUUID()) as { id: string };
    const proposal = await createProposal(publishing, pool, author, { documentId, baseVersionId: null, candidateVersionId, title, rationale: 'Explain the direct path.' }, randomUUID());
    const awaiting = await reviewProposal(publishing, pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId, expectedRevision: proposal.revision } }, randomUUID());
    await reviewProposal(publishing, pool, operator, proposal.id, { operation: 'openDeliberation',
      input: { candidateVersionId, expectedRevision: awaiting.revision } }, randomUUID());
    const bookAnchor = { sourceType: 'document' as const, sourceId: documentId, versionId: candidateVersionId, sectionId: 'guide', start: 8, end: 14, quote: 'direct' };
    const draft = { candidateVersionId, position: 'support' as const, title: 'Test the direct path', evidence: [], anchor: bookAnchor,
      bodyMarkdown: 'Try 😀 the **direct** path.' };
    await assert.rejects(postArgument(publishing, pool, author, proposal.id, { ...draft, anchor: { ...bookAnchor, quote: 'forged' } }, randomUUID()), { status: 422 });
    const argument = await postArgument(publishing, pool, author, proposal.id, draft, randomUUID());
    assert.deepEqual(argument.anchor, bookAnchor);
    assert.equal((await listArguments(publishing, pool, author, proposal.id, { sectionId: 'guide' })).items.length, 1);
    const argumentRevisionId = argument.argumentRevisionId;
    const post = (bodyMarkdown: string, parentId?: string) => postArgumentComment(publishing, pool, author, proposal.id, argument.id,
      { argumentRevisionId, bodyMarkdown, ...(parentId ? { parentId } : {}) }, randomUUID());
    const anchor = { sourceType: 'argument' as const, sourceId: argument.id, versionId: argumentRevisionId, sectionId: 'start', start: 4, end: 5, quote: '😀' };
    const rootInput = { argumentRevisionId, bodyMarkdown: 'Review this selection.', anchor };
    const first = await postArgumentComment(publishing, pool, author, proposal.id, argument.id, rootInput, randomUUID());
    assert.deepEqual(first.anchor, anchor);
    const reply = await post('Immediate reply', first.id);
    await post('Nested reply', reply.id);
    const independentlyVisible = await post('Another thread');
    const moderation = { argumentRevisionId, reason: 'Restrict this thread only.', visibility: 'restricted' as const, expectedVisibility: 'visible' as const };
    const key = randomUUID();
    const restricted = await moderateArgumentThread(publishing, pool, operator, proposal.id, argument.id, first.id, moderation, key);
    assert.deepEqual(await moderateArgumentThread(publishing, pool, operator, proposal.id, argument.id, first.id, moderation, key), restricted);
    await assert.rejects(moderateArgumentThread(publishing, pool, operator, proposal.id, argument.id, first.id, moderation, randomUUID()), { status: 409 });
    assert.deepEqual((await listArgumentComments(publishing, pool, author, proposal.id, argument.id, { argumentRevisionId, limit: 1 })).items.map(({ id }) => id), [independentlyVisible.id]);
    await assert.rejects(listArgumentComments(publishing, pool, author, proposal.id, argument.id, { argumentRevisionId, parentId: reply.id }), { status: 404 });
    await assert.rejects(post('Cannot reply to a restricted descendant.', reply.id), { status: 404 });
    const audit = (await listAuditEvents(publishing, pool, operator, { limit: 100 })).items.filter(({ target }) => target.id === first.id);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].reason, moderation.reason);
    await moderateArgumentThread(publishing, pool, operator, proposal.id, argument.id, first.id,
      { ...moderation, visibility: 'visible', expectedVisibility: 'restricted' }, randomUUID());
    const replacement = await reviseArgument(publishing, pool, author, proposal.id, argument.id, { expectedArgumentRevisionId: argumentRevisionId,
      title: argument.title, bodyMarkdown: 'Use both paths.', evidence: [] }, randomUUID());
    assert.deepEqual(replacement.anchor, bookAnchor);
    assert.deepEqual((await listArgumentComments(publishing, pool, author, proposal.id, argument.id, { argumentRevisionId: replacement.argumentRevisionId })).items, []);
    assert.equal((await listArgumentComments(publishing, pool, author, proposal.id, argument.id, { argumentRevisionId, parentId: reply.id })).items[0].bodyMarkdown, 'Nested reply');
    await assert.rejects(post('The selected version is historical.'), { status: 409 });
  } finally {
    await pool.end();
  }
});
