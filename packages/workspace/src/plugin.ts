import type { Context } from 'cordis';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { searchBooks } from '../../knowledge/src/library.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { getTeam, pageTeams } from './teams.ts';

type SearchQuery = Parameters<typeof searchBooks>[2];

export async function workHome(pool: Pool, principal: Principal) {
  if (!principal.capabilities.includes('knowledge:draft')) return { tasks: [], resumePath: null };
  const snapshot = await readBooks(pool, principal, new Date());
  const drafts = Array.from(snapshot.books.values()).flatMap((book) => {
    const edition = snapshot.history(book.id).find((version) => !version.effectiveAt && version.author_id === principal.id);
    return edition ? [{ book, edition }] : [];
  }).sort((left, right) => Date.parse(right.edition.created_at) - Date.parse(left.edition.created_at) || left.edition.id.localeCompare(right.edition.id));
  const tasks = drafts.slice(0, 20).map(({ book, edition }) => ({
    kind: 'draft', title: edition.content.title, targetId: book.id, versionId: edition.id, dueAt: null,
    path: sitePath('document-version', { documentId: book.id, versionId: edition.id }),
  }));
  return { tasks, resumePath: tasks[0]?.path ?? null };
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
