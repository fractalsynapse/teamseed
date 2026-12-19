import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { workspaceDirectory, type WorkspaceGroup } from '@fractalsynapse/treeseed/workspace/directory';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { Principal } from '../../access/src/principal.ts';
import type { Pool } from 'pg';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

const accountsFile = process.env.TEAMSEED_DEMO_ACCOUNTS_FILE;
const groupsFile = accountsFile && join(dirname(accountsFile), 'working-groups.json');
const groups: WorkspaceGroup[] = groupsFile && existsSync(groupsFile) ? JSON.parse(readFileSync(groupsFile, 'utf8')) : [];
const authority = {
  permitted: (actor: Principal) => actor.teamIds,
  project: (group: WorkspaceGroup) => ({ ...group, path: sitePath('team', { teamId: group.id }) }),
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
