import type { Context } from 'cordis';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { supplierFixture } from '../../knowledge/src/fixtures.ts';
import { searchBooks } from '../../knowledge/src/library.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { projectPendingNotices } from '../../runtime/src/work-events.ts';
import { listProposals, listSponsoredDrafts } from '../../governance/src/proposal-lists.ts';
import { ballotPriorities } from '../../governance/src/ballot-priorities.ts';
import { getTeam, pageTeams } from './teams.ts';
import { getNoticePreferences, listNotices, markNoticeRead, saveNoticePreferences, type NoticePreferences } from './notices.ts';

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
  const sponsored = snapshot && principal.capabilities.includes('proposals:draft') ? await listSponsoredDrafts(pool, principal, snapshot) : [];
  const reviewTasks = [...sponsored, ...(review?.items ?? [])].map((proposal) => ({ kind: 'proposal_review', title: proposal.title,
    targetId: proposal.id, versionId: proposal.candidateVersionId, dueAt: null, path: proposal.reviewPath }));
  const tasks = [...ballots, ...reviewTasks, ...draftTasks];
  return { tasks, resumePath: tasks[0]?.path ?? null };
}

export const workspacePlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context) {
    const pool = ctx.teamseedPool;
    function register(id: string, handle: (input: OperationInput, principal: Principal, key: string) => unknown) {
      ctx.effect(() => ctx.teamseedOperations.register(id, (input, principal) => {
        if (!principal) throw unavailableRecord();
        return handle(input, principal, String(input.header['Idempotency-Key'] ?? ''));
      }));
    }
    register('getWorkHome', (_input, principal) => workHome(pool, principal));
    register('listTeams', ({ query }, principal) => pageTeams(pool, principal, query));
    register('getTeam', ({ path }, principal) => getTeam(principal, String(path.teamId)));
    register('search', ({ query }, principal) => {
      const input = query as SearchQuery;
      if (input.teamId) getTeam(principal, input.teamId);
      return searchBooks(pool, principal, input, new Date());
    });
    register('getNoticePreferences', (_input, principal) => getNoticePreferences(pool, principal));
    register('saveNoticePreferences', ({ body }, principal, key) => saveNoticePreferences(pool, principal, body as NoticePreferences, key));
    register('listNotices', ({ query }, principal) => listNotices(pool, principal, query));
    register('markNoticeRead', ({ path }, principal, key) => markNoticeRead(pool, principal, String(path.noticeId), key));
    const workspaceId = supplierFixture().workspace;
    if (process.env.TEAMSEED_NOTICE_DELIVERY !== '0') ctx.effect(() => pollTask(() => projectPendingNotices(pool, workspaceId),
      () => console.error('The local notice queue could not be read.')));
  },
};
