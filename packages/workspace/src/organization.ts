import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { normalizeOrganizationName, projectOrganization, requireInstallationWorkspace, type PublicReaderMode } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { readPresentation } from '../../runtime/src/presentation.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

type Executor = Pick<Pool, 'query'>;
export type OrganizationSettingsInput = { name: string; publicReaderMode: PublicReaderMode; expectedRevision: number };

export function requireOrganizationAuthority(actor: Principal, workspaceId: string) {
  if (actor.kind !== 'human' || actor.workspaceId !== workspaceId || !scopedCapability(actor, 'authority:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Organization settings require workspace authority.');
  }
}

export async function readOrganizationSettings(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, config: LocalConfig, actor: Principal) {
  const workspace = await requireInstallationWorkspace(publishing, db);
  requireOrganizationAuthority(actor, workspace.id);
  return projectOrganization(workspace, config, await readPresentation(db, workspace.id, config));
}

export function saveOrganizationSettings(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces'>, pool: Pool, config: LocalConfig, actor: Principal, input: OrganizationSettingsInput, key: string) {
  const name = normalizeOrganizationName(input.name);
  const { publicReaderMode, expectedRevision } = input;
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'saveOrganizationSettings', targetId: actor.workspaceId,
    idempotencyKey: key, normalizedInput: { name, publicReaderMode, expectedRevision },
  }, {
    async authorize(transaction) {
      requireOrganizationAuthority(actor, (await requireInstallationWorkspace(publishing, transaction)).id);
    },
    async execute(transaction) {
      if (!name) {
        throw new OperationProblem(422, 'invalid_input', 'Enter one line for the organization name.');
      }
      if (publicReaderMode === 'external' && !config.externalReaderOrigin) {
        throw new OperationProblem(422, 'invalid_input', 'Configure a distinct external reader origin before selecting it.');
      }
      const saved = await publishing.workspaces.updateWorkspace(transaction, actor.workspaceId, name, publicReaderMode, expectedRevision);
      if (!saved) throw new OperationProblem(409, 'version_conflict', 'Organization settings changed. Review the current settings and try again.');
      await transaction.query(`INSERT INTO organization_settings_events (workspace_id, revision, actor_id, name, public_reader_mode)
        VALUES ($1, $2, $3, $4, $5)`, [saved.id, saved.revision, actor.id, saved.name, saved.public_reader_mode]);
      return projectOrganization(saved, config, await readPresentation(transaction, saved.id, config));
    },
  });
}
