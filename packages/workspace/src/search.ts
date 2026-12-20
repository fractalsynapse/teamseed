import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { searchWorkspaceSources, workspaceSearchMatcher, type WorkspaceSearchSelection } from '@fractalsynapse/treeseed/knowledge/workspace-search';
import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { ballotState, type BallotRow } from '../../governance/src/ballot-records.ts';
import { canReadProposal, projectProposal, selectProposals, type ProposalRow } from '../../governance/src/proposal-records.ts';
import { readBooks, type BookSnapshot, type DocumentType } from '../../knowledge/src/books.ts';
import { matchingBookHits, libraryPageErrors, libraryFilters, type BookQuery } from '../../knowledge/src/library.ts';
import type { MeasureRow } from '../../progress/src/records.ts';
import { teamDirectory } from './teams.ts';

export type SearchKind = 'document' | 'proposal' | 'decision' | 'measure';
export type SearchQuery = BookQuery & { kind?: SearchKind };
export type SearchHit = {
  title: string;
  target: { type: SearchKind; id: string; versionId?: string };
  path: string;
  stateLabel: string;
  documentType?: DocumentType;
  editionNumber?: number;
  candidateNumber?: number;
  effectiveAt?: string;
  teamLabel?: string;
  contextLabel?: string;
  relatedStrategyTitle?: string;
  targetEditionNumber?: number;
};

const proposalStates = { draft: 'Draft', in_review: 'In review', deliberation: 'In deliberation', voting: 'Voting', decided: 'Decided' };
const decisionStates = { adopted: 'Adopted', rejected: 'Rejected', no_quorum: 'No quorum' };

export async function prepareWorkspaceSearch(
  publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, pool: Pool, actor: Principal, query: SearchQuery, now = new Date(),
): Promise<WorkspaceSearchSelection<SearchHit>> {
  const directory = teamDirectory(publishing, pool);
  if (query.teamId) await directory.get(actor, query.teamId);
  const books = await readBooks(publishing, pool, actor, now);
  const scope = [...books.books.values()].filter((book) => !query.teamId || book.team_id === query.teamId);
  const allowedDocuments = (capability: string) => scope.filter((book) => scopedCapability(actor, capability, book.team_id)).map(({ id }) => id);
  const matches = workspaceSearchMatcher(query.q);
  const teams = new Map((await directory.list(actor)).map(({ id, name }) => [id, name]));
  return { kind: query.kind, errors: libraryPageErrors, filters: libraryFilters(query), sources: {
    document: () => matchingBookHits(books, actor, query).map(({ target, ...hit }) => {
      const teamId = books.books.get(target.id)?.team_id;
      const teamLabel = teamId ? teams.get(teamId) : undefined;
      return { ...hit, target, ...(teamLabel ? { teamLabel } : {}) };
    }),
    proposal: () => matchingProposals(pool, actor, books, allowedDocuments('proposals:read'), matches, teams, now),
    decision: () => matchingDecisions(pool, books, allowedDocuments('decisions:read'), matches),
    measure: () => matchingMeasures(pool, books, allowedDocuments('progress:read'), matches),
  } };
}

export async function searchWorkspace(
  publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, pool: Pool, actor: Principal, query: SearchQuery, now = new Date(),
) {
  const { kind, sources, errors, filters } = await prepareWorkspaceSearch(publishing, pool, actor, query, now);
  return searchWorkspaceSources(pool, actor, query, kind, sources, errors, filters);
}

type Match = (...text: string[]) => boolean;

async function matchingProposals(pool: Pool, actor: Principal, books: BookSnapshot, ids: string[], matches: Match, teams: ReadonlyMap<string, string>, now: Date): Promise<SearchHit[]> {
  const { rows } = await pool.query<ProposalRow & Pick<BallotRow, 'terminal_state'> & { opens_at: Date | null; closes_at: Date | null }>(`
    SELECT proposal.*, b.opens_at, b.closes_at, b.terminal_state
    FROM (${selectProposals} WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])) AS proposal
    LEFT JOIN ballots b ON b.id = proposal.ballot_id AND b.candidate_version_id = proposal.candidate_version_id`, [actor.workspaceId, ids]);
  return rows.flatMap((row) => {
    const book = books.book(row.document_id);
    const candidate = books.exact(row.document_id, row.candidate_version_id);
    if (!canReadProposal(actor, book, row) || !candidate || !matches(row.title, row.rationale)) return [];
    const proposal = projectProposal(row);
    const teamLabel = book.team_id ? teams.get(book.team_id) : undefined;
    const { opens_at, closes_at, terminal_state } = row;
    const votingOpen = opens_at && closes_at && scopedCapability(actor, 'ballots:read', book.team_id)
      && ballotState({ opens_at, closes_at, terminal_state }, now) === 'open';
    return [{ title: proposal.title, target: { type: 'proposal', id: proposal.id },
      documentType: book.document_type, candidateNumber: candidate.number, ...(teamLabel ? { teamLabel } : {}),
      stateLabel: votingOpen ? 'Voting open' : proposalStates[row.state],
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
  return rows.flatMap((measure) => {
    const strategy = books.effective(measure.document_id);
    if (!matches(measure.title, measure.unit, strategy?.content.title ?? '')) return [];
    const hasTarget = strategy?.content.measureTargets.some(({ measureId }) => measureId === measure.id);
    return [{ title: measure.title, target: { type: 'measure', id: measure.id }, path: sitePath('measure', { measureId: measure.id }),
      stateLabel: hasTarget ? 'Target in force' : 'Target pending',
      ...(strategy ? { relatedStrategyTitle: strategy.content.title, ...(hasTarget ? { targetEditionNumber: strategy.number } : {}) } : {}) }];

  });
}
