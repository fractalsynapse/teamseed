import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { canReadProposal, projectProposal, selectProposals, type ProposalRow } from '../../governance/src/proposal-records.ts';
import { readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { matchingBookHits, pageResults, type BookQuery } from '../../knowledge/src/library.ts';
import type { MeasureRow } from '../../progress/src/records.ts';
import { getTeam } from './teams.ts';

export type SearchKind = 'document' | 'proposal' | 'decision' | 'measure';
export type SearchQuery = BookQuery & { kind?: SearchKind };
export type SearchHit = { title: string; target: { type: SearchKind; id: string; versionId?: string }; path: string; stateLabel: string };

const proposalStates = { draft: 'Draft', in_review: 'In review', deliberation: 'In deliberation', voting: 'Voting', decided: 'Decided' };
const decisionStates = { adopted: 'Adopted', rejected: 'Rejected', no_quorum: 'No quorum' };

export async function searchWorkspace(pool: Pool, actor: Principal, query: SearchQuery, now = new Date()) {
  if (query.teamId) getTeam(actor, query.teamId);
  const books = await readBooks(pool, actor, now);
  const scope = [...books.books.values()].filter((book) => !query.teamId || book.team_id === query.teamId);
  const allowedDocuments = (capability: string) => scope.filter((book) => scopedCapability(actor, capability, book.team_id)).map(({ id }) => id);
  const wants = (kind: SearchKind) => !query.kind || query.kind === kind;
  const queryText = query.q?.toLocaleLowerCase('en') ?? '';
  const matches = (...text: string[]) => text.join('\n').toLocaleLowerCase('en').includes(queryText);

  const [proposals, decisions, measures] = await Promise.all([
    wants('proposal') ? matchingProposals(pool, actor, books, allowedDocuments('proposals:read'), matches) : [],
    wants('decision') ? matchingDecisions(pool, books, allowedDocuments('decisions:read'), matches) : [],
    wants('measure') ? matchingMeasures(pool, books, allowedDocuments('progress:read'), matches) : [],
  ]);
  const documents = wants('document') ? matchingBookHits(books, actor, query) : [];
  const hits = [...documents, ...proposals, ...decisions, ...measures].map(({ title, target, path, stateLabel }) => ({
    id: `${target.type}:${target.id}`, title, target, path, stateLabel,
  }));
  const page = await pageResults(pool, actor, query, hits, `workspace-search:${query.kind ?? 'all'}`);
  return { items: page.items.map(({ title, target, path, stateLabel }) => ({ title, target, path, stateLabel })), nextCursor: page.nextCursor };
}

type Match = (...text: string[]) => boolean;

async function matchingProposals(pool: Pool, actor: Principal, books: BookSnapshot, ids: string[], matches: Match): Promise<SearchHit[]> {
  const { rows } = await pool.query<ProposalRow>(`${selectProposals} WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])`,
    [actor.workspaceId, ids]);
  return rows.flatMap((row) => {
    if (!canReadProposal(actor, books.book(row.document_id), row) || !books.exact(row.document_id, row.candidate_version_id)
      || !matches(row.title, row.rationale)) return [];
    const proposal = projectProposal(row);
    return [{ title: proposal.title, target: { type: 'proposal', id: proposal.id }, stateLabel: proposalStates[row.state],
      path: ['draft', 'in_review'].includes(row.state) ? proposal.reviewPath : proposal.path }];
  });
}

async function matchingDecisions(pool: Pool, books: BookSnapshot, ids: string[], matches: Match): Promise<SearchHit[]> {
  const { rows } = await pool.query<{ id: string; document_id: string; version_id: string; outcome: keyof typeof decisionStates }>(`
    SELECT d.id, d.outcome, b.document_id, b.candidate_version_id AS version_id FROM governance_decisions d
    JOIN ballots b ON b.id = d.ballot_id WHERE b.document_id = ANY($1::text[])`, [ids]);
  return rows.flatMap((row) => {
    const edition = books.exact(row.document_id, row.version_id);
    if (!edition || !matches(edition.content.title, edition.content.summary)) return [];
    return [{ title: edition.content.title, target: { type: 'decision', id: row.id }, stateLabel: decisionStates[row.outcome],
      path: sitePath('decision', { decisionId: row.id }) }];
  });
}

async function matchingMeasures(pool: Pool, books: BookSnapshot, ids: string[], matches: Match): Promise<SearchHit[]> {
  const { rows } = await pool.query<MeasureRow>('SELECT * FROM strategy_measures WHERE document_id = ANY($1::text[])', [ids]);
  return rows.filter((measure) => matches(measure.title, measure.unit)).map((measure) => ({
    title: measure.title, target: { type: 'measure', id: measure.id }, path: sitePath('measure', { measureId: measure.id }),
    stateLabel: books.effective(measure.document_id)?.content.measureTargets.some(({ measureId }) => measureId === measure.id)
      ? 'Target in force' : 'Target pending',
  }));
}
