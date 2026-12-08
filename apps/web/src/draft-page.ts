import { csrfForRequest } from '../../../packages/access/src/browser-sessions.ts';
import { proposalDiscussionPath, sitePath } from '../../../packages/contracts/src/site.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import type { Detail } from './knowledge-client.ts';
import { fetchOperation, apiEndpoint } from './api-client.ts';
import type { BookEdition } from '../../../packages/knowledge/src/projection.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { Measure } from '../../../packages/progress/src/measures.ts';
import { loadExactObservation, loadStrategyMeasures } from './progress-client.ts';
import { observationCitation } from '../../../packages/contracts/src/observation-links.ts';
import type { getProposal } from '../../../packages/governance/src/proposal-records.ts';
import { proposalReviewPath } from '../../../packages/governance/src/proposal-records.ts';
import type { listChambers } from '../../../packages/governance/src/chambers.ts';
import type { ChamberLabel } from '../../../packages/access/src/membership/chamber-labels.ts';

type Replacement = {
  proposalId: string; candidate: BookEdition; rationale: string; base: BookEdition | null; deliberationPath?: string;
  reviewNote?: { text: string; author: string; date: string }; saved?: BookEdition;
};

export async function loadDraftPage(request: Request, documentId?: string, replacement?: Replacement) {
  const session = await workspaceEntry(request, new URL(request.url));
  const csrf = csrfForRequest(request);
  if (session.redirect || !csrf) {
    const resume = documentId ? sitePath('document-revision', { documentId }) + new URL(request.url).search : sitePath('document-new');
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: resume })}` };
  }
  if (!session.account?.capabilities.includes('knowledge:draft')) return { unavailable: true };
  const parents = new URLSearchParams({ limit: '100' });
  parents.append('types', 'objective');
  parents.append('types', 'goal');
  const [parentResponse, documentResponse] = await Promise.all([
    fetchOperation(request, 'listDocuments', {}, parents),
    documentId ? fetchOperation(request, 'getDocument', { documentId }) : null,
  ]);
  if (!parentResponse.ok || (documentResponse && !documentResponse.ok)) return { unavailable: true };
  const detail: Detail | undefined = documentResponse ? await documentResponse.json() : undefined;
  const parentPage: LibraryPage = await parentResponse.json();
  const governing = detail?.effectiveVersion ?? null;
  const url = new URL(request.url);
  const draftVersionId = url.searchParams.get('draftVersionId');
  const proposalId = url.searchParams.get('proposalId');
  let saved: BookEdition | undefined;
  let savedBase: BookEdition | undefined;
  let receipt: { reviewPath: string; reviewLink: string; candidate: BookEdition } | undefined;
  let measures: Measure[] = [];
  let initialRationale: string | undefined;
  if (!replacement && documentId && (draftVersionId !== null || proposalId !== null)) {
    if (!draftVersionId || proposalId === '') return { unavailable: true };
    const read = await fetchOperation(request, 'getDocumentVersion', { documentId, versionId: draftVersionId });
    if (!read.ok) return { unavailable: true };
    saved = await read.json() as BookEdition;
    if (saved.documentId !== documentId || saved.id !== draftVersionId || saved.authorId !== session.account?.participantId) return { unavailable: true };
    if (proposalId) {
      const proposalRead = await fetchOperation(request, 'getProposal', { proposalId }, new URLSearchParams({ candidateVersionId: draftVersionId }));
      if (!proposalRead.ok) return { unavailable: true };
      const { proposal, comparison }: Awaited<ReturnType<typeof getProposal>> = await proposalRead.json();
      if (proposal.id !== proposalId || proposal.documentId !== documentId || comparison.candidateVersion.id !== draftVersionId
        || (saved.status === 'draft' && (proposal.candidateVersionId !== draftVersionId || proposal.state === 'draft'))) return { unavailable: true };
      const reviewPath = proposalReviewPath(proposalId, draftVersionId);
      receipt = { reviewPath, reviewLink: new URL(reviewPath, url.origin).href, candidate: saved };
      if (proposal.candidateVersionId === draftVersionId) initialRationale = proposal.rationale;
    } else if (saved.status !== 'draft') return { unavailable: true };
    if (saved.parentVersionId) {
      const readBase = await fetchOperation(request, 'getDocumentVersion', { documentId, versionId: saved.parentVersionId });
      if (!readBase.ok) return { unavailable: true };
      savedBase = await readBase.json() as BookEdition;
    }
  }
  if (documentId && detail?.document.type === 'strategy') {
    const page = await loadStrategyMeasures(request, documentId);
    if (page.status !== 200 && page.status !== 403) return { unavailable: true };
    measures = page.items;
    const search = url.searchParams;
    const selectedMeasure = search.get('measureId');
    const selectedObservation = search.get('observationId');
    if (!replacement && !saved && selectedMeasure && selectedObservation) {
      const measure = measures.find(({ id }) => id === selectedMeasure);
      const observation = measure ? await loadExactObservation(request, selectedMeasure, selectedObservation) : undefined;
      if (!measure || !observation) return { unavailable: true };
      initialRationale = `Evidence from ${measure.title}: ${observationCitation(measure.id, observation.id)}`;
    }
  }

  const availableChambers: ChamberLabel[] = [];
  if (detail?.document.type === 'policy' && !replacement && session.account.capabilities.includes('chambers:read')) {
    let cursor: string | null = null;
    do {
      const query = new URLSearchParams({ limit: '100', ...(cursor && { cursor }) });
      const response = await fetchOperation(request, 'listChambers', {}, query);
      if (!response.ok) return { unavailable: true };
      const page: Awaited<ReturnType<typeof listChambers>> = await response.json();
      availableChambers.push(...page.items.map(({ class: key, name }) => ({ class: key, name })));
      cursor = page.nextCursor;
    } while (cursor);
  }

  return { account: session.account, editor: {
    current: replacement ? replacement.base ?? undefined : saved ? savedBase : governing ?? undefined,
    candidate: replacement?.candidate ?? saved, type: detail?.document.type, parentOptions: parentPage.items,
    initialReceipt: receipt,
    savedRebase: saved && !receipt && (governing?.id ?? null) !== saved.parentVersionId ? { governing } : undefined,
    measures,
    csrf, createPath: apiEndpoint('createDocument'), versionPath: apiEndpoint('createDocumentVersion'), documentPath: apiEndpoint('getDocument'),
    relatedRecordsPath: apiEndpoint('listDocuments'), exactDocumentPath: decodeURI(sitePath('document-version', {
      documentId: '{documentId}', versionId: '{versionId}',
    })),
    policySandbox: session.account?.capabilities.includes('policies:evaluate') ? apiEndpoint('evaluateVotingPolicy') : undefined,
    availableChambers,
    proposal: session.account?.capabilities.includes('proposals:draft') ? {
      createPath: apiEndpoint('createProposal'), initialRationale,
      submitPath: (!replacement || (replacement.reviewNote && !replacement.deliberationPath)) && session.account.capabilities.includes('proposals:submit')
        ? apiEndpoint('sendProposalForReview') : undefined,
      replacement: replacement && {
        proposalId: replacement.proposalId, path: apiEndpoint('replaceProposalCandidate'), rationale: replacement.rationale, saved: replacement.saved,
        deliberationPath: replacement.deliberationPath,
        discussionPath: replacement.deliberationPath && proposalDiscussionPath(replacement.proposalId, replacement.candidate.id),
        reviewNote: replacement.reviewNote && {
          ...replacement.reviewNote, path: `${proposalReviewPath(replacement.proposalId, replacement.candidate.id)}#review-notes`,
        },
        ...(governing?.id !== replacement.base?.id ? { rebase: { governing } } : {}),
      },
    } : undefined,
  } };
}
