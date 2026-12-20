import { workspaceReaderOrigin } from '@fractalsynapse/treeseed/workspace/settings';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { LocalConfig } from './local-config.ts';
import { readPresentation, type PublicPresentation } from './presentation.ts';
import type { PublicReaderMode, WorkspaceRecord } from '@fractalsynapse/treeseed/publishing/data-access';
import { OperationProblem } from './problem.ts';

export type { PublicReaderMode };
export type InstallationWorkspace = WorkspaceRecord;
export type Installation = { workspaceId: string; retainedWorkspaceLayout: boolean; setupRequired: () => Promise<boolean> };
type Executor = Pick<Pool, 'query'>;

export async function readFoundingState(db: Executor, workspaceId: string) {
  const { rows: [row] } = await db.query<{ state: 'legacy' | 'unclaimed' | 'claimed' | 'completed' }>(
    'SELECT state FROM installation_founding WHERE workspace_id = $1', [workspaceId]);
  return row?.state;
}

export { normalizeOrganizationName } from '@fractalsynapse/treeseed/workspace/settings';

export async function readInstallationWorkspace(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor): Promise<InstallationWorkspace | undefined> {
  return publishing.workspaces.installedWorkspace(db);
}

export async function requireInstallationWorkspace(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor) {
  const workspace = await readInstallationWorkspace(publishing, db);
  if (!workspace) throw new OperationProblem(503, 'unavailable', 'The installation workspace is unavailable.');
  return workspace;
}

export function projectOrganization(workspace: InstallationWorkspace, config: LocalConfig, presentation: PublicPresentation = {}) {
  const appOrigin = config.origin.origin;
  const externalReaderOrigin = config.externalReaderOrigin?.origin ?? null;
  const publicRecordOrigin = workspaceReaderOrigin(workspace.public_reader_mode, config.origin, config.externalReaderOrigin);
  if (!publicRecordOrigin) throw new OperationProblem(503, 'unavailable', 'The saved public reader is unavailable.');
  return {
    profile: { name: workspace.name, appOrigin, publicReaderMode: workspace.public_reader_mode, publicRecordOrigin, ...presentation,
      ...(workspace.public_reader_mode === 'external' && Object.keys(config.websiteLinks).length ? { websiteLinks: config.websiteLinks } : {}) },
    revision: workspace.revision,
    externalReaderOrigin,
  };
}

export type OrganizationSettings = ReturnType<typeof projectOrganization>;
export type PublicWorkspaceProfile = OrganizationSettings['profile'];

export async function readPublicProfile(publishing: Pick<PublishingDataAccess, 'workspaces' | 'identityConnections'>, db: Executor, config: LocalConfig): Promise<PublicWorkspaceProfile> {
  const workspace = await requireInstallationWorkspace(publishing, db);
  return projectOrganization(workspace, config, await readPresentation(publishing, db, workspace.id, config)).profile;
}

export async function prepareInstallation(publishing: Pick<PublishingDataAccess, 'workspaces'>, client: PoolClient, config: LocalConfig, initial?: { id: string; name: string; demo?: boolean }) {
  return publishing.workspaces.prepareInstalledWorkspace(client, {
    name: config.initialOrganizationName,
    initial,
    async onCreated({ id }) {
      await client.query('INSERT INTO installation_founding (workspace_id, state) VALUES ($1, $2)',
        [id, initial?.demo || config.preparedSandbox ? 'legacy' : 'unclaimed']);
    },
  });
}

export async function loadInstallation(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, config: LocalConfig): Promise<Installation> {
  const workspace = await requireInstallationWorkspace(publishing, db);
  if (workspace.public_reader_mode === 'external' && !config.externalReaderOrigin) {
    throw new Error('The saved reader mode requires a distinct external public reader origin.');
  }
  const isReady = async () => {
    const state = await readFoundingState(db, workspace.id);
    return state === 'legacy' || state === 'completed';
  };
  let ready = await isReady();
  return {
    workspaceId: workspace.id,
    retainedWorkspaceLayout: config.retainedWorkspaceLayout,
    async setupRequired() {
      if (!ready) ready = await isReady();
      return !ready;
    },
  };
}
