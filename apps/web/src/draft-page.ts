import { csrfForRequest } from '../../../packages/access/src/browser-sessions.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import type { Detail } from './knowledge-client.ts';
import { fetchOperation, apiEndpoint } from './api-client.ts';
import type { BookEdition } from '../../../packages/knowledge/src/projection.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { Measure } from '../../../packages/progress/src/measures.ts';
import { loadExactObservation, loadStrategyMeasures } from './progress-client.ts';
import { observationCitation } from '../../../packages/contracts/src/observation-links.ts';

type Replacement = { proposalId: string; candidate: BookEdition; rationale: string; base: BookEdition | null };

export async function loadDraftPage(request: Request, documentId?: string, replacement?: Replacement) {
  const response = documentId
    ? await fetchOperation(request, 'getDocument', { documentId })
    : await fetchOperation(request, 'listDocuments', {}, new URLSearchParams({ limit: '1' }));
  const csrf = csrfForRequest(request);
  if (response.status === 401 || !csrf) {
    const resume = documentId ? sitePath('document-revision', { documentId }) + new URL(request.url).search : sitePath('document-new');
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: resume })}` };
  }
  if (!response.ok) return { unavailable: true };
  const detail: Detail | undefined = documentId ? await response.json() : undefined;
  const parents = new URLSearchParams({ limit: '100' });
  parents.append('types', 'objective');
  parents.append('types', 'goal');
  const [parentResponse, session] = await Promise.all([
    fetchOperation(request, 'listDocuments', {}, parents), workspaceEntry(request, new URL(request.url)),
  ]);
  if (!parentResponse.ok) return { unavailable: true };
  const parentPage: LibraryPage = await parentResponse.json();
  const governing = detail?.effectiveVersion ?? null;
  let measures: Measure[] = [];
  let initialRationale: string | undefined;
  if (documentId && detail?.document.type === 'strategy') {
    const page = await loadStrategyMeasures(request, documentId);
    if (page.status !== 200 && page.status !== 403) return { unavailable: true };
    measures = page.items;
    const search = new URL(request.url).searchParams;
    const selectedMeasure = search.get('measureId');
    const selectedObservation = search.get('observationId');
    if (!replacement && selectedMeasure && selectedObservation) {
      const measure = measures.find(({ id }) => id === selectedMeasure);
      const observation = measure ? await loadExactObservation(request, selectedMeasure, selectedObservation) : undefined;
      if (!measure || !observation) return { unavailable: true };
      initialRationale = `Evidence from ${measure.title}: ${observationCitation(measure.id, observation.id)}`;
    }
  }

  return { account: session.account, editor: {
    current: replacement ? replacement.base ?? undefined : detail?.effectiveVersion ?? undefined,
    candidate: replacement?.candidate, type: detail?.document.type, parentOptions: parentPage.items,
    measures,
    csrf, createPath: apiEndpoint('createDocument'), versionPath: apiEndpoint('createDocumentVersion'), documentPath: apiEndpoint('getDocument'),
    relatedRecordsPath: replacement ? undefined : apiEndpoint('listDocuments'), exactDocumentPath: decodeURI(sitePath('document-version', {
      documentId: '{documentId}', versionId: '{versionId}',
    })),
    policySandbox: session.account?.capabilities.includes('policies:evaluate') ? apiEndpoint('evaluateVotingPolicy') : undefined,
    proposal: session.account?.capabilities.includes('proposals:draft') ? {
      createPath: apiEndpoint('createProposal'), initialRationale,
      submitPath: !documentId && session.account.capabilities.includes('proposals:submit') ? apiEndpoint('sendProposalForReview') : undefined,
      replacement: replacement && {
        proposalId: replacement.proposalId, path: apiEndpoint('replaceProposalCandidate'), rationale: replacement.rationale,
        ...(governing?.id !== replacement.base?.id ? { rebase: { governing } } : {}),
      },
    } : undefined,
  } };
}
