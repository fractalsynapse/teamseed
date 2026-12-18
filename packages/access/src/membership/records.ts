import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../principal.ts';
import { pageWorkspaceRecords, scopedWorkspaceCursor } from '@fractalsynapse/treeseed/workspace/paging';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';

export type ChamberClass = string;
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

export const membershipPageErrors = {
  unavailable: () => new OperationProblem(503, 'unavailable', 'The membership records are unavailable.'),
  invalidCursor: () => new OperationProblem(400, 'invalid_request', 'This page link does not match the current filters.'),
};

export function membershipPage<T extends { id: string }>(db: Executor, actor: Principal, input: PageInput, scope: unknown[],
  read: (after: string, limit: number) => Promise<T[]>) {
  return pageWorkspaceRecords(db, actor, input, scope, membershipPageErrors, read);
}

export function scopedPageCursor<T extends object>(db: Executor, actor: Principal, input: PageInput, scope: unknown[]) {
  return scopedWorkspaceCursor<T>(db, actor, input, scope, membershipPageErrors);
}
