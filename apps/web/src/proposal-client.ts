import type { APIContext } from 'astro';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { getProposal } from '../../../packages/governance/src/proposal-records.ts';
import type { listReviewNotes } from '../../../packages/governance/src/proposal-lists.ts';
import type { listArguments } from '../../../packages/governance/src/argument-records.ts';
import { fetchOperation } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';

export async function proposalEntry({ request, url, params, response }: Pick<APIContext, 'request' | 'url' | 'params'> & { response: { headers: Headers } }, review: boolean) {
  response.headers.set('Cache-Control', 'private, no-store');
  const entry = await workspaceEntry(request, url);
  if (!entry.account) return entry;
  const proposalId = params.proposalId ?? '';
  const data = await fetchOperation(request, 'getProposal', { proposalId });
  if (!data.ok) return { unavailable: true as const };
  const detail: Awaited<ReturnType<typeof getProposal>> = await data.json();
  const expected = url.searchParams.get('candidateVersionId');
  const displaced = review && Boolean(expected && expected !== detail.proposal.candidateVersionId);
  const path = review ? detail.proposal.reviewPath : detail.proposal.path;
  const argumentsView = !review && url.searchParams.get('tab') === 'arguments';
  const showDiscussion = !review && ['deliberation', 'voting', 'decided'].includes(detail.proposal.state);
  const activeCandidateId = detail.proposal.candidateVersionId;
  const discussionCandidateId = (argumentsView && expected) || activeCandidateId;
  const earlierDiscussion = discussionCandidateId !== activeCandidateId;
  const discussionLink = (candidateVersionId: string) => `${detail.proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId })}`;
  const argumentQuery = new URLSearchParams({ candidateVersionId: discussionCandidateId, limit: argumentsView ? '18' : '60' });
  const cursor = argumentsView ? url.searchParams.get('cursor') : null;
  if (cursor) argumentQuery.set('cursor', cursor);
  const [notes, argumentResponse] = await Promise.all([
    review && entry.account.capabilities.includes('proposals:read_review') ? fetchOperation(request, 'listProposalReviewNotes', { proposalId }) : null,
    showDiscussion ? fetchOperation(request, 'listArguments', { proposalId }, argumentQuery) : null,
  ]);
  const notesPage: Awaited<ReturnType<typeof listReviewNotes>> | null = notes?.ok ? await notes.json() : null;
  const argumentPage: Awaited<ReturnType<typeof listArguments>> | undefined = argumentResponse?.ok ? await argumentResponse.json() : undefined;
  return { ...entry, detail, notes: notesPage?.items ?? [], path, review, displaced,
    workPath: sitePath('proposals'), full: url.searchParams.get('tab') === 'full', argumentsView, argumentPage, showDiscussion, cursor,
    earlierDiscussion, discussionCandidateId, discussionPath: discussionLink(discussionCandidateId), currentDiscussionPath: discussionLink(activeCandidateId) };
}
