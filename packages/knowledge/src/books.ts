import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import type { VotingRules } from '../../contracts/src/voting-rules.ts';

export type DocumentType = 'purpose' | 'objective' | 'goal' | 'bylaw' | 'strategy' | 'policy' | 'guide' | 'report';
export type MeasureTarget = { measureId: string; target: string };
export type DocumentLink = {
  relation: string;
  target: { type: string; id: string; versionId?: string };
  title?: string;
  path?: string;
};
export type EditionContent = {
  title: string;
  summary: string;
  bodyMarkdown: string;
  links: DocumentLink[];
  measureTargets: MeasureTarget[];
  successCriterion?: string;
  votingRules?: VotingRules;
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
  effectiveAt: Date | null;
  decisionId: string | null;
};

type BookRow = { book: Book; edition: Omit<Edition, 'effectiveAt' | 'decisionId'> | null; effective_at: Date | null; decision_id: string | null };

export async function readBooks(pool: Pick<Pool, 'query'>, principal: Principal, at: Date) {
  const { rows } = await pool.query<BookRow>(`
    SELECT to_jsonb(b) AS book, to_jsonb(e) AS edition, a.effective_at, a.decision_id
    FROM governance_books b
    LEFT JOIN governance_editions e ON e.document_id = b.id
    LEFT JOIN governance_adoptions a ON a.version_id = e.id
    WHERE b.workspace_id = $1 AND (b.visibility = 'organization' OR b.team_id = ANY($2::text[]))
    ORDER BY b.id, e.number DESC
  `, [principal.workspaceId, principal.teamIds]);

  const books = new Map<string, Book>();
  const editions = new Map<string, Edition[]>();
  for (const row of rows) {
    const { book } = row;
    const capability = principal.operationCapability ?? 'knowledge:read';
    if (principal.grants && !selectRecordAuthority(principal, capability, book.id, book.team_id, book.visibility)) continue;
    books.set(book.id, book);
    if (!row.edition) continue;
    const edition = row.edition;
    const owner = principal.kind === 'human' ? [edition.author_id, edition.sponsor_id].includes(principal.id)
      : (edition.author_id === principal.id || edition.author_id === principal.legacyAuthorId)
        && (!principal.grants || Boolean(selectRecordAuthority(principal, capability, book.id, book.team_id, book.visibility, edition.sponsor_id)));
    const reviewer = principal.kind === 'human' && edition.review_visible && scopedCapability(principal, 'proposals:review', book.team_id);
    if (!row.effective_at && !edition.participant_visible && !owner && !reviewer) continue;
    const history = editions.get(book.id) ?? [];
    history.push({ ...row.edition, effectiveAt: row.effective_at, decisionId: row.decision_id });
    editions.set(book.id, history);
  }

  function book(id: string) {
    const result = books.get(id);
    if (!result) throw unavailableRecord();
    return result;
  }

  const history = (id: string) => editions.get(id) ?? [];
  const exact = (id: string, versionId: string) => history(id).find((item) => item.id === versionId);
  const effective = (id: string) => history(id).reduce<Edition | undefined>((current, edition) => {
    if (!edition.effectiveAt || edition.effectiveAt > at) return current;
    return !current?.effectiveAt || edition.effectiveAt > current.effectiveAt ? edition : current;
  }, undefined);

  return { at, books, book, history, exact, effective };
}

export type BookSnapshot = Awaited<ReturnType<typeof readBooks>>;

export async function shareEditionForGovernance(db: Pick<Pool, 'query'>, documentId: string, versionId: string, members: boolean) {
  await db.query(`UPDATE governance_editions SET review_visible = true, participant_visible = participant_visible OR $3
    WHERE document_id = $1 AND id = $2`, [documentId, versionId, members]);
}
