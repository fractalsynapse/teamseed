import type { ReadingPages } from '@fractalsynapse/treeseed/web/document-pages';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { EditionHistoryPage } from '../../../knowledge/src/history.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { membershipDate } from '../work/membership-labels.ts';
import { fetchOperation } from './api-client.ts';
import { loadDraftPage } from './draft-page.ts';
import { listEditionDiscussions, loadEdition, loadEditionComparison, loadEditionReplacement, loadOpenBookBallot } from './knowledge-client.ts';
import { loadProgressReports, loadStrategyMeasures } from './progress-client.ts';
import { publicationStart } from './publication-client.ts';
import { sitePath } from './routes.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { AuthoringPages } from '@fractalsynapse/treeseed/web/document-pages';
import { draftFrame } from './draft-presentation.ts';

const documentPath = (documentId: string) => sitePath('document', { documentId });
const progressLink = (documentId: string) => ({ path: sitePath('strategy-progress', { documentId }), label: 'Progress' });
const decisionLink = (decisionId: string) => ({ path: sitePath('decision', { decisionId }), label: 'View adoption decision' });
type Edition = NonNullable<Awaited<ReturnType<typeof loadEdition>>['edition']>;
type Result = Awaited<ReturnType<typeof loadEdition>>;

async function versions(request: Request, documentId: string, cursor?: string | null, compare?: boolean) {
  const query = new URLSearchParams({ ...(compare && { limit: '100' }), ...(cursor && { cursor }) });
  const response = await fetchOperation(request, 'listDocumentVersions', { documentId }, query);
  return response.ok ? response.json() as Promise<EditionHistoryPage> : undefined;
}

export function cooperativeDocumentReading(): ReadingPages {
  return {
    documentParameter: 'documentId', editionParameter: 'versionId', documentPath, library: sitePath('knowledge'), date: membershipDate,
    async read(request, documentId, editionId) {
      const result = await loadEdition(request, documentId, editionId);
      return { signIn: result.signIn, edition: result.edition, documentType: result.type, data: result };
    },
    async history(request, documentId, result, cursor) {
      const page = await versions(request, documentId, cursor);
      if (!page) return;
      const { account } = await workspaceEntry(request, new URL(request.url));
      const candidate = !cursor && page.items.find(item => item.status === 'proposed' && item.number > (result.edition?.number ?? Infinity));
      const canReadBallot = account?.capabilities.includes('proposals:read') && account.capabilities.includes('ballots:read');
      const ballot = canReadBallot ? await loadOpenBookBallot(request, documentId) : undefined;
      return { nextCursor: page.nextCursor,
        items: page.items.map(item => ({ ...item, evidence: item.decisionId && account?.capabilities.includes('decisions:read') ? { path: decisionLink(item.decisionId).path, label: 'View adoption decision' } : undefined })),
        progress: result.documentType === 'strategy' && account?.capabilities.includes('progress:read') ? progressLink(documentId) : undefined,
        pending: candidate && { candidate, effectiveNumber: result.edition!.number, openProposal: ballot?.candidateId === candidate.id ? ballot.proposalPath : undefined },
      };
    },
    async compare(request, documentId, edition, documentType, baseId, cursor) {
      const result = await loadEditionComparison(request, { documentId, id: edition.id }, baseId);
      if (!result) return;
      const { candidateVersion: candidate, baseVersion: base } = result;
      const { account } = await workspaceEntry(request, new URL(request.url));
      const history = await versions(request, documentId, cursor, true);
      const measures = (candidate.measureTargets.length > 0 || base?.measureTargets.length) && account?.capabilities.includes('progress:read')
        ? (await loadStrategyMeasures(request, documentId)).items : undefined;
      const adopted = candidate.status === 'in_force' || candidate.status === 'historical';
      return { base, candidate, history,
        data: { base, candidate, measures, historical: adopted },
        progress: documentType === 'strategy' && account?.capabilities.includes('progress:read') ? progressLink(documentId) : undefined,
        evidence: candidate.decisionId && account?.capabilities.includes('decisions:read') ? [decisionLink(candidate.decisionId)] : undefined,
      };
    },
    async present(request, url, input, exact) {
      const { account } = await workspaceEntry(request, url);
      const result = input.data as Result;
      const edition = result.edition as Edition;
      const tab = url.searchParams.get('tab');
      const documentId = edition.documentId;
      const versionsPage = !exact && result.type === 'strategy' ? await versions(request, documentId, url.searchParams.get('cursor')) : undefined;
      const proposed = versionsPage?.items.find(item => item.status === 'proposed' && item.number > edition.number);
      const openBallot = !exact && account?.capabilities.includes('proposals:read') && account.capabilities.includes('ballots:read')
        ? await loadOpenBookBallot(request, documentId) : undefined;
      const type = result.type ?? (exact && edition.successCriterion ? 'goal' : undefined);
      const progress = account?.capabilities.includes('progress:read');
      const showUpdates = tab === 'updates' && progress && (type === 'goal' || (exact && type === 'strategy'));
      const reports = ((exact && showUpdates) || (!exact && type === 'goal' && progress))
        ? await loadProgressReports(request, url, { documentId, ...(exact || !showUpdates ? { versionId: edition.id } : {}) }) : undefined;
      const measures = progress && edition.measureTargets.length > 0 && (!exact || !showUpdates)
        ? (await loadStrategyMeasures(request, documentId)).items : undefined;
      const publicationPath = account?.capabilities.includes('publication:manage') && result.visibility === 'organization' && edition.effectiveAt
        ? publicationStart({ kind: 'document', documentId, versionId: edition.id }) : undefined;
      const replacedAt = exact && edition.status === 'historical' ? await loadEditionReplacement(request, edition) : undefined;
      const passageTargets = exact ? await listEditionDiscussions(request, edition, account?.capabilities) : undefined;
      const resumeDraftPath = exact && edition.status === 'draft' && account?.participantId === edition.authorId && account?.capabilities.includes('knowledge:draft')
        ? `${sitePath('document-revision', { documentId })}?${new URLSearchParams({ draftVersionId: edition.id })}` : undefined;
      const handoff = exact && 'draftProposalHandoff' in edition ? edition.draftProposalHandoff : undefined;
      const sponsored = handoff && edition.authorId && edition.authorId !== account?.participantId && !showUpdates;
      return {
        sponsored: sponsored ? { edition, current: result.current, type: result.type, handoff, measures,
          displayName: account?.displayName, capabilities: account?.capabilities } : undefined,
        book: { edition, current: result.current, documentType: type, displayName: account?.displayName, capabilities: account?.capabilities,
          exact, publicationPath, showUpdates, reports, measures, proposed, openBallot, replacedAt, passageTargets,
          resumeDraftPath, draftProposalHandoff: handoff },
      };
    },
  };
}

export function cooperativeDocumentAuthoring(profileLayout: boolean): AuthoringPages {
  return {
    documentParameter: 'documentId',
    async read(request, url, documentId) {
      if (documentId && url.searchParams.get('review') === '1') {
        const { account, redirect } = await workspaceEntry(request, url);
        if (redirect) return { redirect };
        const versionId = url.searchParams.get('draftVersionId');
        const exact = versionId ? await loadEdition(request, documentId, versionId) : undefined;
        const candidate = exact?.edition && 'draftProposalHandoff' in exact.edition ? exact.edition : undefined;
        const handoff = candidate?.draftProposalHandoff;
        const csrf = csrfForRequest(request);
        if (!candidate || !handoff || !account || !csrf) return {};
        if (handoff.mode === 'resume') return { redirect: handoff.path };
        const parentVersionId = candidate.parentVersionId;
        const parent = parentVersionId && exact?.current?.id !== parentVersionId
          ? await fetchOperation(request, 'getDocumentVersion', { documentId: candidate.documentId, versionId: parentVersionId }) : undefined;
        if (parent && !parent.ok) return {};
        const base: BookEdition | null = parent ? await parent.json() : parentVersionId ? exact?.current ?? null : null;
        return { handoff: { candidate, base, csrf, displayName: account.displayName, capabilities: account.capabilities } };
      }
      const result = await loadDraftPage(request, documentId);
      if (result.signIn) return { redirect: result.signIn };
      if (!result.editor || (documentId && !result.editor.current && !result.editor.candidate)) return {};
      const { editor, account } = result;
      const votingRules = (editor.candidate ?? editor.current)?.votingRules;
      const title = !documentId ? 'New document' : votingRules ? 'Draft a voting policy amendment' : 'Propose revision';
      const back = votingRules && account?.capabilities.includes('policies:read') ? { path: sitePath('admin-policies'), label: 'Voting policy' } : undefined;
      const frame = draftFrame({ title, editor, account, back, profileLayout });
      return { frame, editor: { editor, account, frame } };
    },
  };
}
