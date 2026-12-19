import { workspaceDirectory } from '@fractalsynapse/treeseed/workspace/directory';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { Pool } from 'pg';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

const groups = [
  { id: 'team_operations', name: 'Operations', description: 'Supplier onboarding and day-to-day processes.' },
  { id: 'team_supplier_operations', name: 'Supplier Operations', description: 'Supplier participation and coordination.' },
];
const authority = {
  permitted: (actor: Principal) => actor.teamIds,
  project: (group: typeof groups[number]) => ({ ...group, path: sitePath('team', { teamId: group.id }) }),
  unavailable: unavailableRecord,
};
const directory = workspaceDirectory(groups, authority);
const errors = { ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'Teams are unavailable.') };

export const availableTeams = directory.list;
export const getTeam = directory.get;
export function pageTeams(pool: Pool, principal: Principal, query: { cursor?: string; limit?: number }) {
  return directory.page(principal, query, pool, errors);
}

export default definePlugin({
  provides: ['workspaceDirectoryPolicy'],
  apply(ctx) { ctx.provide('workspaceDirectoryPolicy', { groups, authority, errors }); },
});
