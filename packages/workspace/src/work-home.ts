import type { WorkspaceDashboard } from '@fractalsynapse/treeseed/workspace/dashboard';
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

export type HomeTask = {
  kind: string;
  title: string;
  targetId: string;
  versionId: string;
  dueAt: string | null;
  path: string;
  candidateNumber?: number;
  agentDraft?: AgentDraftAttribution;
};

export async function workHomeSources(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, pool: Pool, principal: Principal): Promise<WorkspaceDashboard<HomeTask>> {
  const canDraft = principal.capabilities.includes('knowledge:draft');
  const canReview = principal.capabilities.includes('proposals:review');
  const [snapshot, review, ballots, firstAdmissionPath] = await Promise.all([
    canDraft || canReview ? readBooks(publishing, pool, principal, new Date()) : undefined,
    canReview ? listProposals(publishing, pool, principal, { state: 'in_review', limit: 8 }) : undefined,
    ballotPriorities(publishing, pool, principal),
    firstMembershipPath(publishing, pool, principal, visualReferenceTime() ?? new Date()),
  ]);
  const sponsored = snapshot && principal.capabilities.includes('proposals:draft') ? await listSponsoredDrafts(pool, principal, snapshot) : [];
  const reviewTasks = [...sponsored, ...(review?.items ?? [])].flatMap((proposal) => {
    const edition = snapshot?.exact(proposal.documentId, proposal.candidateVersionId);
    if (!edition) return [];
    const agentDraft = agentDraftAttribution(edition);
    return [{ kind: 'proposal_review', title: agentDraft ? edition.content.title : proposal.title, targetId: proposal.id,
      versionId: proposal.candidateVersionId, dueAt: null, path: proposal.reviewPath,
      candidateNumber: edition.number, ...(agentDraft && { agentDraft }) }];
  });
  return {
    beforeDrafts: [...ballots, ...reviewTasks],
    drafts: canDraft && snapshot ? [principal.id, snapshot.books.values(), snapshot.history,
      (documentId, versionId) => sitePath('document-version', { documentId, versionId })] : undefined,
    entry: firstAdmissionPath ? { path: firstAdmissionPath, field: 'firstMembershipPath' } : undefined,
  };
}
