import { visibleGroups } from '@fractalsynapse/treeseed/workspace/directory';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { Pool } from 'pg';
import { listCursor } from '../../knowledge/src/cursors.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

const teams = [
  { id: 'team_operations', name: 'Operations', description: 'Supplier onboarding and day-to-day processes.' },
  { id: 'team_supplier_operations', name: 'Supplier Operations', description: 'Supplier participation and coordination.' },
];

export function availableTeams(principal: Principal) {
  return visibleGroups(teams, principal.teamIds).map((team) => ({ ...team, path: sitePath('team', { teamId: team.id }) }));
}

export function getTeam(principal: Principal, teamId: string) {
  const team = availableTeams(principal).find(({ id }) => id === teamId);
  if (!team) throw unavailableRecord();
  return team;
}

export async function pageTeams(pool: Pool, principal: Principal, query: { cursor?: string; limit?: number }) {
  const limit = query.limit ?? 30;
  const items = availableTeams(principal);
  if (!query.cursor && items.length <= limit) return { items, nextCursor: null };
  const { rows: [row] } = await pool.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id = $1', [principal.workspaceId]);
  if (!row) throw new OperationProblem(503, 'unavailable', 'Teams are unavailable.');
  const cursor = listCursor<{ id: string }>(row.signing_key, JSON.stringify(['teams', principal.id, principal.workspaceId, items, limit]));
  const after = query.cursor ? cursor.decode(query.cursor) : undefined;
  const start = after ? items.findIndex(({ id }) => id === after.id) + 1 : 0;
  const page = items.slice(start, start + limit);
  return { items: page, nextCursor: start + limit < items.length ? cursor.encode({ id: page.at(-1)!.id }) : null };
}
