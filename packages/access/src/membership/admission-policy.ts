import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { readBooks } from '../../../knowledge/src/books.ts';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import { invalid, type Executor } from './records.ts';

export type BylawSelection = { documentId: string; versionId: string; sectionId: string };
export type BylawCitation = BylawSelection & { path: string; sectionTitle: string; editionNumber?: number };
type HumanReview = { authorityLabel: string; reviewerIds: string[]; requiresDecision: boolean };
export type AdmissionConfiguration = null | (HumanReview & { kind: 'human_review'; bylaw: BylawSelection; firstAdmissionBylaw?: BylawSelection })
  | { kind: 'connected_system'; bylaw: BylawSelection; connectionId: string };
export type RecordedAdmission = { state: 'unconfigured' }
  | (HumanReview & { state: 'human_review'; bylaw: BylawCitation; firstAdmissionBylaw?: BylawCitation })
  | { state: 'connection_required'; bylaw: BylawCitation; sourceLabel: string }
  | { state: 'connected_system'; bylaw: BylawCitation; connectionId: string };

export function citeBylaw(selection: BylawSelection, markdown: string) {
  const sectionTitle = renderBookMarkdown(markdown).headings.find(section => section.id === selection.sectionId)?.title;
  if (!sectionTitle) throw invalid('Choose a section in the reviewed bylaws.');
  return { ...selection, sectionTitle, path: sitePath('document-version', selection) + '#' + encodeURIComponent(selection.sectionId) };
}

export async function visibleAdmissionBylaw(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, bylaw: BylawCitation | undefined, at: Date) {
  if (!bylaw || !actor.capabilities.includes('knowledge:read')) return undefined;
  const snapshot = await readBooks(publishing, db, actor, at);
  const edition = snapshot.exact(bylaw.documentId, bylaw.versionId);
  if (edition) return { ...bylaw, editionNumber: edition.number };
}

export async function resolveAdmissionBylaw(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, selection: BylawSelection, at: Date) {
  if (!actor.capabilities.includes('knowledge:read')) throw unavailableRecord();
  const snapshot = await readBooks(publishing, db, actor, at);
  const book = snapshot.book(selection.documentId);
  const edition = snapshot.effective(selection.documentId);
  if (book.document_type !== 'bylaw' || edition?.id !== selection.versionId) {
    throw invalid('Choose a readable bylaw edition currently in force.');
  }
  return { ...citeBylaw(selection, edition.content.bodyMarkdown), editionNumber: edition.number };
}

export async function requireAssignedReviewer(db: Executor, actor: Principal, chamber: string) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Membership review requires membership administration authority.');
  }
  const { rows: [row] } = await db.query<{ admission: RecordedAdmission | null }>(
    'SELECT admission FROM workspace_chambers WHERE workspace_id=$1 AND class=$2', [actor.workspaceId, chamber]);
  const admission = row?.admission;
  if (admission && (admission.state !== 'human_review' || !admission.reviewerIds.includes(actor.id))) {
    throw new OperationProblem(403, 'not_authorized', 'This chamber has assigned different membership review authority.');
  }
}
