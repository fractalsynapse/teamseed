import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';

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
  votingRules?: object;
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
    if (principal.grants && !selectRecordAuthority(principal, principal.operationCapability ?? 'knowledge:read', row.book.id, row.book.team_id, row.book.visibility)) continue;
    books.set(row.book.id, row.book);
    if (!row.edition) continue;
    const history = editions.get(row.book.id) ?? [];
    history.push({ ...row.edition, effectiveAt: row.effective_at, decisionId: row.decision_id });
    editions.set(row.book.id, history);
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
