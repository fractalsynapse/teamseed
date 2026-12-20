import type { WorkspaceGroup } from '@fractalsynapse/treeseed/workspace/directory';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { Principal } from '../../access/src/principal.ts';
import { membershipPageErrors, type Executor } from '../../access/src/membership/records.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

const authority = {
  permitted: (actor: Principal) => actor.teamIds,
  project: (group: WorkspaceGroup) => ({ ...group, path: sitePath('team', { teamId: group.id }) }),
  unavailable: unavailableRecord,
};
const errors = { ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'Teams are unavailable.') };

export type TeamSummary = ReturnType<typeof authority.project>;
export type TeamPage = { items: TeamSummary[]; nextCursor: string | null };

export function teamDirectory(data: Pick<PublishingDataAccess, 'workspaces'>, db: Executor) {
  return data.workspaces.persistedWorkspaceDirectory(db, authority);
}

export default definePlugin({
  provides: ['workspaceDirectoryPolicy'],
  apply(ctx) { ctx.provide('workspaceDirectoryPolicy', { authority, errors }); },
});
