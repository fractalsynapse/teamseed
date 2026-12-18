import { proposalDiscussionPath, sitePath } from './routes.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { effectiveEditionSuccessors, type compareEditions, type readHistory } from '../../../knowledge/src/history.ts';
import type { getBallot } from '../../../governance/src/ballot-detail.ts';
import type { listProposals } from '../../../governance/src/proposal-lists.ts';
import { fetchOperation } from './api-client.ts';

export type Detail = {
  document: { type: string; title: string; visibility: 'team' | 'organization' };
  effectiveVersion: BookEdition | null;
  selectedVersion: BookEdition | null;
  ogsm?: BookEdition['ogsm'];
};

export async function loadEditionComparison(request: Request, edition: Pick<BookEdition, 'documentId' | 'id'>, baseVersionId?: string) {
  const query = baseVersionId ? new URLSearchParams({ baseVersionId }) : undefined;
  const response = await fetchOperation(request, 'compareDocumentVersions', { documentId: edition.documentId, versionId: edition.id }, query);
  if (response.ok) return await response.json() as Awaited<ReturnType<typeof compareEditions>>;
}

export async function loadEditionReplacement(request: Request, edition: Pick<BookEdition, 'documentId' | 'id'>) {
  const query = new URLSearchParams({ limit: '100' });
  const items: Awaited<ReturnType<typeof readHistory>>['items'] = [];
  for (;;) {
    const response = await fetchOperation(request, 'listDocumentVersions', { documentId: edition.documentId }, query);
    if (!response.ok) return undefined;
    const page: Awaited<ReturnType<typeof readHistory>> = await response.json();
    items.push(...page.items);
    if (!page.nextCursor) return effectiveEditionSuccessors(items).get(edition.id);
    query.set('cursor', page.nextCursor);
  }
}

export async function loadEdition(request: Request, documentId: string, versionId?: string): Promise<{
  signIn?: string; unavailable?: boolean; type?: string; visibility?: Detail['document']['visibility'];
  edition?: BookEdition & { draftProposalHandoff?: import('../../../knowledge/src/draft-handoff.ts').DraftProposalHandoff };
  current?: BookEdition | null;
}> {
  const exact = Boolean(versionId);
  const response = await fetchOperation(request, exact ? 'getDocumentVersion' : 'getDocument', {
    documentId, ...(versionId ? { versionId } : {}),
  });

  if (response.status === 401) {
    const url = new URL(request.url);
    const resume = `${url.pathname}${url.search}`;
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: resume })}` };
  }
  if (!response.ok) return { unavailable: true };

  if (exact) {
    const edition: BookEdition & { draftProposalHandoff?: import('../../../knowledge/src/draft-handoff.ts').DraftProposalHandoff } = await response.json();
    const detail = await fetchOperation(request, 'getDocument', { documentId });
    const current: Detail | undefined = detail.ok ? await detail.json() : undefined;
    return { edition, ...(current ? { type: current.document.type, current: current.effectiveVersion, visibility: current.document.visibility } : {}) };
  }

  const detail: Detail = await response.json();
  if (!detail.selectedVersion) return { unavailable: true };
  return {
    type: detail.document.type, edition: { ...detail.selectedVersion, ogsm: detail.ogsm ?? detail.selectedVersion.ogsm },
    current: detail.effectiveVersion, visibility: detail.document.visibility,
  };
}

export async function listEditionDiscussions(request: Request, edition: BookEdition, capabilities?: string[]) {
  if (!capabilities?.includes('arguments:post')) return [];
  const query = new URLSearchParams({ documentId: edition.documentId, state: 'deliberation', limit: '100' });
  const targets = [];
  for (;;) {
    const response = await fetchOperation(request, 'listProposals', {}, query);
    if (!response.ok) return targets;
    const page: Awaited<ReturnType<typeof listProposals>> = await response.json();
    for (const proposal of page.items) {
      if (proposal.baseVersionId === edition.id || proposal.candidateVersionId === edition.id)
        targets.push({ title: proposal.title, path: proposalDiscussionPath(proposal.id, proposal.candidateVersionId) });
    }
    if (!page.nextCursor) return targets;
    query.set('cursor', page.nextCursor);
  }
}

export async function loadOpenBookBallot(request: Request, documentId: string) {
  const query = new URLSearchParams({ documentId, state: 'voting', limit: '30' });
  for (;;) {
    const response = await fetchOperation(request, 'listProposals', {}, query);
    if (!response.ok) return undefined;
    const page: Awaited<ReturnType<typeof listProposals>> = await response.json();
    for (const proposal of page.items) {
      if (!proposal.ballotId) continue;
      const detail = await fetchOperation(request, 'getBallot', { ballotId: proposal.ballotId });
      if (!detail.ok) continue;
      const { ballot, candidate }: Awaited<ReturnType<typeof getBallot>> = await detail.json();
      if (ballot.state === 'open' && candidate.documentId === documentId && candidate.id === proposal.candidateVersionId) {
        return { path: ballot.path, proposalPath: proposal.path, candidateId: candidate.id };
      }
    }
    if (!page.nextCursor) return undefined;
    query.set('cursor', page.nextCursor);
  }
}
