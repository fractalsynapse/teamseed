import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { firstMembershipPath } from '../../access/src/membership/founding-admission.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { listProposals, listSponsoredDrafts } from '../../governance/src/proposal-lists.ts';
import { ballotPriorities } from '../../governance/src/ballot-priorities.ts';
import { agentDraftAttribution, type AgentDraftAttribution } from './agent-draft.ts';

type HomeTask = {
  kind: string;
  title: string;
  targetId: string;
  versionId: string;
  dueAt: string | null;
  path: string;
  candidateNumber?: number;
  agentDraft?: AgentDraftAttribution;
};

export async function workHome(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, pool: Pool, principal: Principal) {
  const canDraft = principal.capabilities.includes('knowledge:draft');
  const canReview = principal.capabilities.includes('proposals:review');
  const [snapshot, review, ballots, firstAdmissionPath] = await Promise.all([
    canDraft || canReview ? readBooks(publishing, pool, principal, new Date()) : undefined,
    canReview ? listProposals(publishing, pool, principal, { state: 'in_review', limit: 8 }) : undefined,
    ballotPriorities(publishing, pool, principal),
    firstMembershipPath(pool, principal, visualReferenceTime() ?? new Date()),
  ]);
  const drafts = Array.from(canDraft ? snapshot?.books.values() ?? [] : []).flatMap((book) => {
    const edition = snapshot?.history(book.id).find((version) => !version.effectiveAt && version.author_id === principal.id);
    return edition ? [{ book, edition }] : [];
  }).sort((left, right) => Date.parse(right.edition.created_at) - Date.parse(left.edition.created_at) || left.edition.id.localeCompare(right.edition.id));
  const draftTasks = drafts.slice(0, 20).map(({ book, edition }) => ({
    kind: 'draft', title: edition.content.title, targetId: book.id, versionId: edition.id, candidateNumber: edition.number, dueAt: null,
    path: sitePath('document-version', { documentId: book.id, versionId: edition.id }),
  }));
  const sponsored = snapshot && principal.capabilities.includes('proposals:draft') ? await listSponsoredDrafts(pool, principal, snapshot) : [];
  const reviewTasks = [...sponsored, ...(review?.items ?? [])].flatMap((proposal) => {
    const edition = snapshot?.exact(proposal.documentId, proposal.candidateVersionId);
    if (!edition) return [];
    const agentDraft = agentDraftAttribution(edition);
    return [{ kind: 'proposal_review', title: agentDraft ? edition.content.title : proposal.title, targetId: proposal.id,
      versionId: proposal.candidateVersionId, dueAt: null, path: proposal.reviewPath,
      candidateNumber: edition.number, ...(agentDraft && { agentDraft }) }];
  });
  const tasks: HomeTask[] = [...ballots, ...reviewTasks, ...draftTasks];
  return { tasks, resumePath: tasks[0]?.path ?? null, ...(firstAdmissionPath && { firstMembershipPath: firstAdmissionPath }) };
}
