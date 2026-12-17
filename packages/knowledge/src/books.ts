import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { type DocumentVersions } from '@fractalsynapse/treeseed/documents';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { canReadProposalReview } from '../../access/src/authority.ts';
import type { VotingRules } from '../../governance/src/voting-rules.ts';
import type { ChamberLabel } from '../../access/src/membership/chamber-labels.ts';

export type DocumentType = 'purpose' | 'objective' | 'goal' | 'bylaw' | 'strategy' | 'policy' | 'guide' | 'report';
export type { MeasureTarget } from '../../progress/src/measure-target.ts';
import type { MeasureTarget } from '../../progress/src/measure-target.ts';
export type DocumentLink = {
  relation: string;
  target: { type: string; id: string; versionId?: string };
  title?: string;
  path?: string;
};
export type DraftReviewContext = { proposalId: string; candidateVersionId: string };
export type EditionContent = {
  title: string;
  summary: string;
  bodyMarkdown: string;
  links: DocumentLink[];
  measureTargets: MeasureTarget[];
  successCriterion?: string;
  votingRules?: VotingRules;
  draftReviewContext?: DraftReviewContext;
};
export type Book = {
  id: string;
  document_type: DocumentType;
  title: string;
  team_id: string | null;
  visibility: 'team' | 'organization';
};
export type Edition = {
  id: string;
  document_id: string;
  number: number;
  parent_version_id: string | null;
  author_id: string | null;
  sponsor_id: string | null;
  review_visible: boolean;
  participant_visible: boolean;
  created_at: string;
  content: EditionContent;
  chamber_labels?: ChamberLabel[] | null;
  effectiveAt: Date | null;
  decisionId: string | null;
};

export async function readBooks(publishing: Pick<PublishingDataAccess, 'versions'>,
  pool: Pick<Pool, 'query'>, principal: Principal, at: Date, cutoff: Date | string = at,
  versions: DocumentVersions = publishing.versions,
) {
  const scope = { workspaceId: principal.workspaceId, teams: principal.teamIds };
  const rows = await versions.readEditionRows<Book, Omit<Edition, 'effectiveAt' | 'decisionId'>>(pool, scope, cutoff);
  const editionIds = rows.flatMap(({ edition }) => edition ? [edition.id] : []);
  const evidence = new Map(editionIds.length ? (await pool.query<{
    version_id: string; sponsor_id: string | null; chamber_labels: ChamberLabel[] | null; decision_id: string | null;
  }>(`SELECT selected.version_id, detail.sponsor_id, detail.chamber_labels, decision.id AS decision_id
    FROM unnest($1::text[]) selected(version_id)
    LEFT JOIN edition_evidence detail ON detail.version_id=selected.version_id
    LEFT JOIN edition_effective_evidence effective ON effective.version_id=selected.version_id
    LEFT JOIN governance_decisions decision ON decision.id=effective.decision_id AND decision.adopted_version_id=selected.version_id`,
  [editionIds])).rows.map(row => [row.version_id, row]) : []);
  const capability = principal.operationCapability ?? 'knowledge:read';
  const { books, history, exact, effective, effectiveHistory } = versions.indexDocumentVersions(rows, {
    allowBook: book => !principal.grants || Boolean(selectRecordAuthority(principal, capability, book.id, book.team_id, book.visibility)),
    projectEdition({ book, edition, effective_at }) {
      const detail = evidence.get(edition.id);
      edition = { ...edition, sponsor_id: detail?.sponsor_id ?? null, chamber_labels: detail?.chamber_labels };
      const owner = principal.kind === 'human' ? [edition.author_id, edition.sponsor_id].includes(principal.id)
        : (edition.author_id === principal.id || edition.author_id === principal.legacyAuthorId)
          && (!principal.grants || Boolean(selectRecordAuthority(principal, capability, book.id, book.team_id, book.visibility, edition.sponsor_id)));
      const reviewer = edition.review_visible && canReadProposalReview(principal, book.team_id);
      if (!effective_at && !edition.participant_visible && !owner && !reviewer) return;
      const decisionId = detail?.decision_id ?? null;
      return { ...edition, effectiveAt: effective_at, decisionId };
    },
  });

  function book(id: string) {
    const result = books.get(id);
    if (!result) throw unavailableRecord();
    return result;
  }

  return { at, books, book, history, exact, effective, effectiveHistory };
}

export const bookTitle = (snapshot: BookSnapshot, book: Book) => snapshot.effective(book.id)?.content.title ?? book.title;

export type BookSnapshot = Awaited<ReturnType<typeof readBooks>>;

export async function shareEditionForGovernance(publishing: Pick<PublishingDataAccess, 'versions'>, db: Pick<Pool, 'query'>, documentId: string, versionId: string, members: boolean) {
  await publishing.versions.shareEditionForReview(db, documentId, versionId, members);
}
