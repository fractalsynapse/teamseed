import type { APIContext } from 'astro';
import { proposalDiscussionPath, sitePath } from '../../../packages/contracts/src/site.ts';
import type { getProposal } from '../../../packages/governance/src/proposal-records.ts';
import type { listProposalCandidates, listReviewNotes } from '../../../packages/governance/src/proposal-lists.ts';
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
  const tab = url.searchParams.get('tab');
  const displaced = review && Boolean(expected && expected !== detail.proposal.candidateVersionId);
  const path = review ? detail.proposal.reviewPath : detail.proposal.path;
  const historyView = tab === 'history';
  const historyPath = `${path}${review ? '&' : '?'}tab=history`;
  const argumentsView = !review && tab === 'arguments';
  const showDiscussion = !review && !historyView && ['deliberation', 'voting', 'decided'].includes(detail.proposal.state);
  const activeCandidateId = detail.proposal.candidateVersionId;
  const discussionCandidateId = (argumentsView && expected) || activeCandidateId;
  const earlierDiscussion = discussionCandidateId !== activeCandidateId;
  const argumentQuery = new URLSearchParams({ candidateVersionId: discussionCandidateId, limit: argumentsView ? '18' : '60' });
  const cursor = argumentsView || historyView ? url.searchParams.get('cursor') : null;
  if (argumentsView && cursor) argumentQuery.set('cursor', cursor);
  const [notes, argumentResponse, historyResponse, earlierResponse] = await Promise.all([
    review && !historyView && !displaced && entry.account.capabilities.includes('proposals:read_review') ? fetchOperation(request, 'listProposalReviewNotes', { proposalId }) : null,
    showDiscussion ? fetchOperation(request, 'listArguments', { proposalId }, argumentQuery) : null,
    historyView ? fetchOperation(request, 'listProposalCandidates', { proposalId }, new URLSearchParams(cursor ? { cursor } : {})) : null,
    displaced && expected ? fetchOperation(request, 'getProposal', { proposalId }, new URLSearchParams({ candidateVersionId: expected })) : null,
  ]);
  const notesPage: Awaited<ReturnType<typeof listReviewNotes>> | null = notes?.ok ? await notes.json() : null;
  const argumentPage: Awaited<ReturnType<typeof listArguments>> | undefined = argumentResponse?.ok ? await argumentResponse.json() : undefined;
  const history: Awaited<ReturnType<typeof listProposalCandidates>> | undefined = historyResponse?.ok ? await historyResponse.json() : undefined;
  const earlier: Awaited<ReturnType<typeof getProposal>> | undefined = earlierResponse?.ok ? await earlierResponse.json() : undefined;
  return { ...entry, detail, notes: notesPage?.items ?? [], path, review, displaced,
    workPath: sitePath('proposals'), full: tab === 'full', governingBaseView: tab === 'base', argumentsView, argumentPage, showDiscussion, cursor,
    earlierDiscussion, discussionCandidateId, discussionPath: proposalDiscussionPath(proposalId, discussionCandidateId),
    currentDiscussionPath: proposalDiscussionPath(proposalId, activeCandidateId), historyView, historyPath, history, earlierCandidate: earlier?.comparison.candidateVersion };
}
