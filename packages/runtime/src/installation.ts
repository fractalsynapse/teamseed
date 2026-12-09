import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { LocalConfig } from './local-config.ts';
import { OperationProblem } from './problem.ts';

export const fractalSynapseWorkspaceId = 'ws_fractal_synapse';
export type PublicReaderMode = 'built_in' | 'external';
export type InstallationWorkspace = { id: string; name: string; public_reader_mode: PublicReaderMode; revision: number };
export type Installation = { workspaceId: string; fractalSynapseCompatibility: boolean; setupRequired: () => Promise<boolean> };
type Executor = Pick<Pool, 'query'>;

export async function readFoundingState(db: Executor, workspaceId: string) {
  const { rows: [row] } = await db.query<{ state: 'legacy' | 'unclaimed' | 'claimed' | 'completed' }>(
    'SELECT state FROM installation_founding WHERE workspace_id = $1', [workspaceId]);
  return row?.state;
}

export function normalizeOrganizationName(value: string) {
  const name = value.normalize('NFC').trim();
  return name && [...name].length <= 240 && !/[\r\n]/.test(name) ? name : null;
}

export async function readInstallationWorkspace(db: Executor): Promise<InstallationWorkspace | undefined> {
  const { rows: [workspace] } = await db.query<InstallationWorkspace>(`SELECT w.* FROM installation_workspace i
    JOIN workspaces w ON w.id = i.workspace_id`);
  return workspace;
}

export async function requireInstallationWorkspace(db: Executor) {
  const workspace = await readInstallationWorkspace(db);
  if (!workspace) throw new OperationProblem(503, 'unavailable', 'The installation workspace is unavailable.');
  return workspace;
}

export function projectOrganization(workspace: InstallationWorkspace, config: LocalConfig) {
  const appOrigin = config.origin.origin;
  const externalReaderOrigin = config.externalReaderOrigin?.origin ?? null;
  const publicRecordOrigin = workspace.public_reader_mode === 'external' ? externalReaderOrigin : appOrigin;
  if (!publicRecordOrigin) throw new OperationProblem(503, 'unavailable', 'The saved public reader is unavailable.');
  return {
    profile: { name: workspace.name, appOrigin, publicReaderMode: workspace.public_reader_mode, publicRecordOrigin },
    revision: workspace.revision,
    externalReaderOrigin,
  };
}

export type OrganizationSettings = ReturnType<typeof projectOrganization>;
export type PublicWorkspaceProfile = OrganizationSettings['profile'];

export async function readPublicProfile(db: Executor, config: LocalConfig): Promise<PublicWorkspaceProfile> {
  return projectOrganization(await requireInstallationWorkspace(db), config).profile;
}

export async function prepareInstallation(client: PoolClient, config: LocalConfig) {
  let workspace = await readInstallationWorkspace(client);
  if (!workspace) {
    const id = config.fixtureProfile === 'fractal_synapse' ? fractalSynapseWorkspaceId : `ws_${randomUUID()}`;
    const name = config.fixtureProfile === 'fractal_synapse' ? 'Fractal Synapse' : config.initialOrganizationName;
    const { rows: [created] } = await client.query<InstallationWorkspace>(`INSERT INTO workspaces (id, name)
      VALUES ($1, $2) RETURNING *`, [id, name]);
    await client.query('INSERT INTO installation_workspace (workspace_id) VALUES ($1)', [id]);
    await client.query('INSERT INTO installation_founding (workspace_id, state) VALUES ($1, $2)',
      [id, config.fixtureProfile || config.preparedSandbox ? 'legacy' : 'unclaimed']);
    workspace = created;
  }
  if (config.fixtureProfile === 'fractal_synapse' && workspace.id !== fractalSynapseWorkspaceId) {
    throw new Error('The Fractal Synapse fixture requires its own installation database.');
  }
  await client.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1) ON CONFLICT (workspace_id) DO NOTHING', [workspace.id]);
  return workspace;
}

export async function loadInstallation(db: Executor, config: LocalConfig): Promise<Installation> {
  const workspace = await requireInstallationWorkspace(db);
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
    fractalSynapseCompatibility: workspace.id === fractalSynapseWorkspaceId && config.fractalSynapseCompatibility,
    async setupRequired() {
      if (!ready) ready = await isReady();
      return !ready;
    },
  };
}
