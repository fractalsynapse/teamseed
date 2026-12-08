import type { APIContext } from 'astro';
import { proposalDiscussionPath, sitePath } from '../../../packages/contracts/src/site.ts';
import type { getProposal } from '../../../packages/governance/src/proposal-records.ts';
import type { listProposalCandidates, listReviewNotes } from '../../../packages/governance/src/proposal-lists.ts';
import type { getArgument, listArguments } from '../../../packages/governance/src/argument-records.ts';
import { fetchOperation } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';

async function loadArgumentPage(request: Request, proposalId: string, query: URLSearchParams, overview: boolean) {
  type Page = Awaited<ReturnType<typeof listArguments>>;
  const read = async (parameters: URLSearchParams): Promise<Page | undefined> => {
    const response = await fetchOperation(request, 'listArguments', { proposalId }, parameters);
    return response.ok ? response.json() : undefined;
  };
  if (!overview) return read(query);
  const [support, oppose] = await Promise.all(['support', 'oppose'].map((position) => new URLSearchParams({ ...Object.fromEntries(query), position }))
    .map(read));
  if (support && oppose) return { items: [...support.items, ...oppose.items], nextCursor: null, positionCounts: support.positionCounts };
}

export async function proposalEntry({ request, url, params, response }: Pick<APIContext, 'request' | 'url' | 'params'> & { response: { headers: Headers } }, review: boolean) {
  response.headers.set('Cache-Control', 'private, no-store');
  const entry = await workspaceEntry(request, url);
  if (!entry.account) return entry;
  const proposalId = params.proposalId ?? '';
  const data = await fetchOperation(request, 'getProposal', { proposalId });
  if (!data.ok) return { ...entry, unavailable: true as const };
  const detail: Awaited<ReturnType<typeof getProposal>> = await data.json();
  const expected = url.searchParams.get('candidateVersionId');
  const tab = url.searchParams.get('tab');
  const displaced = review && Boolean(expected && expected !== detail.proposal.candidateVersionId);
  const path = review ? detail.proposal.reviewPath : detail.proposal.path;
  const historyView = tab === 'history';
  const historyPath = `${path}${review ? '&' : '?'}tab=history`;
  const argumentsView = !review && tab === 'arguments';
  const full = tab === 'full';
  const hasDiscussion = !review && !historyView && ['deliberation', 'voting', 'decided'].includes(detail.proposal.state);
  const showDiscussion = hasDiscussion && !full;
  const activeCandidateId = detail.proposal.candidateVersionId;
  const comparePrevious = !review && tab === 'previous';
  const discussionCandidateId = (argumentsView && expected) || activeCandidateId;
  const earlierDiscussion = discussionCandidateId !== activeCandidateId;
  const argumentQuery = new URLSearchParams({ candidateVersionId: discussionCandidateId, limit: argumentsView ? '18' : '1' });
  const filters = new URLSearchParams();
  if (argumentsView) {
    const q = url.searchParams.get('q')?.trim();
    const position = url.searchParams.get('position');
    const sectionId = url.searchParams.get('sectionId');
    if (q) filters.set('q', q);
    if (position === 'support' || position === 'oppose') filters.set('position', position);
    if (sectionId) filters.set('sectionId', sectionId);
  }
  for (const [key, value] of filters) argumentQuery.set(key, value);
  const cursor = argumentsView || historyView ? url.searchParams.get('cursor') : null;
  const argumentId = argumentsView ? url.searchParams.get('argumentId') : null;
  const argumentRevisionId = url.searchParams.get('argumentRevisionId');
  if (argumentsView && cursor) argumentQuery.set('cursor', cursor);
  const [notes, argumentPage, historyResponse, earlierResponse, selectedResponse] = await Promise.all([
    review && !historyView && !displaced && entry.account.capabilities.includes('proposals:read_review') ? fetchOperation(request, 'listProposalReviewNotes', { proposalId }) : null,
    showDiscussion ? loadArgumentPage(request, proposalId, argumentQuery, !argumentsView) : undefined,
    historyView || (review && !displaced) || hasDiscussion ? fetchOperation(request, 'listProposalCandidates', { proposalId },
      new URLSearchParams(historyView ? (cursor ? { cursor } : {}) : { limit: review ? '1' : '2' })) : null,
    (displaced || earlierDiscussion) && expected ? fetchOperation(request, 'getProposal', { proposalId }, new URLSearchParams({ candidateVersionId: expected })) : null,
    showDiscussion && argumentId ? fetchOperation(request, 'getArgument', { proposalId, argumentId },
      new URLSearchParams(argumentRevisionId ? { argumentRevisionId } : {})) : null,
  ]);
  const notesPage: Awaited<ReturnType<typeof listReviewNotes>> | null = notes?.ok ? await notes.json() : null;
  const history: Awaited<ReturnType<typeof listProposalCandidates>> | undefined = historyResponse?.ok ? await historyResponse.json() : undefined;
  const earlier: Awaited<ReturnType<typeof getProposal>> | undefined = earlierResponse?.ok ? await earlierResponse.json() : undefined;
  const selected: Awaited<ReturnType<typeof getArgument>> | undefined = selectedResponse?.ok ? await selectedResponse.json() : undefined;
  const previousDiscussion = !review && !historyView ? history?.items.find(({ versionId, discussionOpened }) =>
    versionId !== activeCandidateId && discussionOpened) : undefined;
  const previousResponse = comparePrevious && previousDiscussion
    ? await fetchOperation(request, 'getProposal', { proposalId }, new URLSearchParams({ candidateVersionId: previousDiscussion.versionId })) : undefined;
  const previous: Awaited<ReturnType<typeof getProposal>> | undefined = previousResponse?.ok ? await previousResponse.json() : undefined;
  return { ...entry, detail, notes: notesPage?.items ?? [], path, review, displaced,
    workPath: sitePath('proposals'), full, governingBaseView: tab === 'base', argumentsView, argumentPage, hasDiscussion, showDiscussion, cursor,
    earlierDiscussion, discussionCandidateId, discussionPath: proposalDiscussionPath(proposalId, discussionCandidateId),
    currentDiscussionPath: proposalDiscussionPath(proposalId, activeCandidateId), historyView, historyPath, history,
    earlierCandidate: earlier?.comparison.candidateVersion, previousDiscussion, previousVersion: previous?.comparison.candidateVersion,
    argumentFilters: filters, argumentSource: earlier?.comparison ?? detail.comparison,
    selectedArgument: selected?.argument.candidateVersionId === discussionCandidateId ? selected : undefined, requestedArgument: Boolean(argumentId) };
}
