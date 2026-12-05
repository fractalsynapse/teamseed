import type { Context } from 'cordis';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { searchBooks } from '../../knowledge/src/library.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { listProposals } from '../../governance/src/proposal-lists.ts';
import { ballotPriorities } from '../../governance/src/ballot-priorities.ts';
import { getTeam, pageTeams } from './teams.ts';

type SearchQuery = Parameters<typeof searchBooks>[2];

export async function workHome(pool: Pool, principal: Principal) {
  const [snapshot, review, ballots] = await Promise.all([
    principal.capabilities.includes('knowledge:draft') ? readBooks(pool, principal, new Date()) : undefined,
    principal.capabilities.includes('proposals:review') ? listProposals(pool, principal, { state: 'in_review', limit: 8 }) : undefined,
    ballotPriorities(pool, principal),
  ]);
  const drafts = Array.from(snapshot?.books.values() ?? []).flatMap((book) => {
    const edition = snapshot?.history(book.id).find((version) => !version.effectiveAt && version.author_id === principal.id);
    return edition ? [{ book, edition }] : [];
  }).sort((left, right) => Date.parse(right.edition.created_at) - Date.parse(left.edition.created_at) || left.edition.id.localeCompare(right.edition.id));
  const draftTasks = drafts.slice(0, 20).map(({ book, edition }) => ({
    kind: 'draft', title: edition.content.title, targetId: book.id, versionId: edition.id, dueAt: null,
    path: sitePath('document-version', { documentId: book.id, versionId: edition.id }),
  }));
  const reviewTasks = review?.items.map((proposal) => ({ kind: 'proposal_review', title: proposal.title,
    targetId: proposal.id, versionId: proposal.candidateVersionId, dueAt: null, path: proposal.reviewPath })) ?? [];
  return { tasks: [...ballots, ...reviewTasks, ...draftTasks], resumePath: ballots[0]?.path ?? draftTasks[0]?.path ?? null };
}

export const workspacePlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context) {
    const pool = ctx.teamseedPool;
    ctx.effect(() => ctx.teamseedOperations.register('getWorkHome', (_input, principal) => {
      if (!principal) throw unavailableRecord();
      return workHome(pool, principal);
    }));
    ctx.effect(() => ctx.teamseedOperations.register('listTeams', ({ query }, principal) => {
      if (!principal) throw unavailableRecord();
      return pageTeams(pool, principal, query);
    }));
    ctx.effect(() => ctx.teamseedOperations.register('getTeam', ({ path }, principal) => {
      if (!principal) throw unavailableRecord();
      return getTeam(principal, String(path.teamId));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('search', ({ query }, principal) => {
      if (!principal) throw unavailableRecord();
      const input = query as SearchQuery;
      if (input.teamId) getTeam(principal, input.teamId);
      return searchBooks(pool, principal, input, new Date());
    }));
  },
};
