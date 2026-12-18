import { visibleGroups } from '@fractalsynapse/treeseed/workspace/directory';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { Pool } from 'pg';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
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

export async function pageTeams(publishing: Pick<PublishingDataAccess, 'workspaces'>, pool: Pool, principal: Principal, query: { cursor?: string; limit?: number }) {
  const items = availableTeams(principal);
  return publishing.workspaces.pageOrderedWorkspaceItems(pool, principal.workspaceId, query, items,
    limit => JSON.stringify(['teams', principal.id, principal.workspaceId, items, limit]),
    { ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'Teams are unavailable.') });
}
