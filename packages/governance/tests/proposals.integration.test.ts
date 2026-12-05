import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { createBook, createEdition } from '../../knowledge/src/drafting.ts';
import { createPool } from '../../runtime/src/postgres.ts';
import { listProposals } from '../src/proposal-lists.ts';
import { getProposal } from '../src/proposal-records.ts';
import { createProposal, replaceCandidate, reviewProposal } from '../src/proposal-writes.ts';

test('proposal privacy precedes paging, a competing revision loses, and a stale base blocks review', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = createPool();
  const workspaceId = `ws_${randomUUID()}`;
  const author: Principal = { id: 'author', kind: 'human', workspaceId, teamIds: [], capabilities: ['knowledge:draft', 'proposals:draft', 'proposals:submit', 'proposals:read'] };
  const reviewer: Principal = { ...author, id: 'reviewer', capabilities: ['proposals:review', 'proposals:read'] };
  const member: Principal = { ...author, id: 'member', capabilities: ['proposals:read'] };
  const createVersion = async (documentId: string, bodyMarkdown: string) => {
    const result = await createEdition(pool, author, documentId, {
      baseVersionId: null, title: 'Guide', summary: 'Review guide.', links: [], bodyMarkdown,
    }, randomUUID());
    return (result as { id: string }).id;
  };
  try {
    await pool.query("INSERT INTO local_fixture_manifests (workspace_id, manifest) VALUES ($1, '{}'::jsonb)", [workspaceId]);
    await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);
    const { id: documentId } = await createBook(pool, author, { title: 'Guide', type: 'guide' }, randomUUID());
    const version = await createVersion(documentId, 'First version');
    const request = { documentId, baseVersionId: null, candidateVersionId: version, title: 'Guide proposal', rationale: 'Offer support.' };
    const key = randomUUID();
    const proposal = await createProposal(pool, author, request, key);
    assert.deepEqual(await createProposal(pool, author, request, key), proposal);
    assert.deepEqual(await listProposals(pool, member, { limit: 1 }), { items: [], nextCursor: null });
    await assert.rejects(getProposal(pool, reviewer, proposal.id), { status: 404 });
    assert.equal((await readBooks(pool, member, new Date())).exact(documentId, version), undefined);

    const alternatives = [await createVersion(documentId, 'Second candidate'), await createVersion(documentId, 'Third candidate')];
    const result = await Promise.allSettled(alternatives.map((candidateVersionId) => replaceCandidate(pool, author, proposal.id,
      { expectedCandidateVersionId: version, candidateVersionId, rationale: 'Compare the alternatives.' }, randomUUID())));
    assert.equal(result.filter(({ status }) => status === 'fulfilled').length, 1);
    for (const outcome of result) if (outcome.status === 'rejected') assert.equal(outcome.reason.status, 409);
    const active = (await getProposal(pool, author, proposal.id)).proposal;
    assert.notEqual(active.candidateVersionId, version);
    await assert.rejects(reviewProposal(pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId: version, expectedRevision: proposal.revision } }, randomUUID()), { status: 409 });

    const second = await createProposal(pool, author, { ...request, title: 'Another proposal' }, randomUUID());
    const firstPage = await listProposals(pool, author, { state: 'draft', limit: 1 });
    assert.ok(firstPage.nextCursor);
    const next = await listProposals(pool, author, { state: 'draft', limit: 1, cursor: firstPage.nextCursor });
    assert.deepEqual([...firstPage.items, ...next.items].map(({ id }) => id).sort(), [proposal.id, second.id].sort());
    assert.equal(next.nextCursor, null);
    await assert.rejects(listProposals(pool, member, { state: 'draft', limit: 1, cursor: firstPage.nextCursor }), { status: 400 });

    await pool.query('INSERT INTO governance_adoptions (document_id, version_id, decision_id, effective_at) VALUES ($1,$2,$3,now())',
      [documentId, version, `decision_${randomUUID()}`]);
    await assert.rejects(reviewProposal(pool, author, proposal.id, { operation: 'sendProposalForReview',
      input: { candidateVersionId: active.candidateVersionId, expectedRevision: active.revision } }, randomUUID()), { status: 409, code: 'version_conflict' });
    assert.equal((await getProposal(pool, author, proposal.id)).proposal.state, 'draft');
  } finally {
    await pool.end();
  }
});
