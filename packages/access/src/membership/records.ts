import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../principal.ts';
import { listCursor } from '../../../knowledge/src/cursors.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';

export type ChamberClass = 'employee' | 'customer' | 'supplier' | 'investor';
export type MembershipState = 'pending' | 'active' | 'declined' | 'revoked';
export type Executor = Pick<Pool, 'query'>;
export type PageInput = { cursor?: string; limit?: number };
export type Revision = { expectedRevision: number };
export type ReasonedRevision = Revision & { reason: string };

export function activeChamberClasses(memberships: readonly { class: ChamberClass; state: MembershipState }[]) {
  return [...new Set(memberships.filter(({ state }) => state === 'active').map(({ class: chamber }) => chamber))];
}

export const conflict = (message: string) => new OperationProblem(409, 'transition_conflict', message);
export const invalid = (message: string) => new OperationProblem(422, 'invalid_input', message);

export function checkRevision(actual: number, expected: number) {
  if (actual !== expected) throw conflict('This record changed. Reopen it and review the current state.');
}

export function requireReason(reason: string) {
  const value = reason.trim();
  if (!value) throw invalid('Enter a reason for the change.');
  return value;
}

export async function lockHolder(transaction: PoolClient, ...scope: (string | null)[]) {
  await transaction.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(['member-records', ...scope])]);
}

export async function namedOrganization(db: Executor, workspace: string, id: string | null) {
  if (!id) return null;
  const { rows: [organization] } = await db.query<{ name: string }>('SELECT name FROM membership_organizations WHERE id = $1 AND workspace_id = $2', [id, workspace]);
  if (!organization) throw unavailableRecord();
  return organization.name;
}

export async function membershipPage<T extends { id: string }>(db: Executor, actor: Principal, input: PageInput, scope: unknown[],
  read: (after: string, limit: number) => Promise<T[]>) {
  const { limit, cursor } = await scopedPageCursor<{ id: string }>(db, actor, input, scope);
  const after = input.cursor ? cursor.decode(input.cursor).id : '';
  const result = await read(after, limit + 1);
  const items = result.slice(0, limit);
  return { items, nextCursor: result.length > limit ? cursor.encode({ id: items[limit - 1].id }) : null };
}

export async function scopedPageCursor<T extends object>(db: Executor, actor: Principal, input: PageInput, scope: unknown[]) {
  const limit = input.limit ?? 30;
  const { rows: [row] } = await db.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id = $1', [actor.workspaceId]);
  if (!row) throw new OperationProblem(503, 'unavailable', 'The membership records are unavailable.');
  return { limit, cursor: listCursor<T>(row.signing_key, JSON.stringify([actor.workspaceId, actor.id, scope, limit])) };
}
