import { workspaceAdministration, type WorkspaceAdministrationPolicy, type WorkspaceSettingsInput } from '@fractalsynapse/treeseed/workspace/administration';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { projectOrganization } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { readPresentation } from '../../runtime/src/presentation.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

type Settings = ReturnType<typeof projectOrganization>;
type Data = Pick<PublishingDataAccess, 'workspaces' | 'commitIntent'>;

function administrationPolicy(data: Pick<Data, 'workspaces'>, config: LocalConfig):
WorkspaceAdministrationPolicy<Principal, Settings, Settings['profile']> {
  const project: WorkspaceAdministrationPolicy<Principal, Settings, Settings['profile']>['project'] =
    async (db, workspace) => projectOrganization(workspace, config, await readPresentation(data, db, workspace.id, config));
  return {
    externalReaderOrigin: config.externalReaderOrigin,
    authorize(actor, workspaceId) {
      if (actor.kind !== 'human' || actor.workspaceId !== workspaceId || !scopedCapability(actor, 'authority:admin', null)) {
        throw new OperationProblem(403, 'not_authorized', 'Organization settings require workspace authority.');
      }
    },
    project,
    async publicProfile(db, workspace) { return (await project(db, workspace)).profile; },
    async settingsSaved(db, actor, saved) {
      await db.query(`INSERT INTO organization_settings_events (workspace_id, revision, actor_id, name, public_reader_mode)
        VALUES ($1, $2, $3, $4, $5)`, [saved.id, saved.revision, actor.id, saved.name, saved.public_reader_mode]);
    },
    async brandChanged(db, actor, saved, asset, digest) {
      await db.query(`INSERT INTO organization_presentation_events (workspace_id, actor_id, section, revision, asset, digest)
        VALUES ($1,$2,'branding',$3,$4,$5)`, [saved.id, actor.id, saved.revision, asset, digest]);
    },
    invalid: message => new OperationProblem(422, 'invalid_input', message),
    conflict: (message, revision) => new OperationProblem(409, 'version_conflict', message,
      revision === undefined ? undefined : { currentRevision: revision }),
    unavailable: unavailableRecord,
    missingInstallation: () => new OperationProblem(503, 'unavailable', 'The installation workspace is unavailable.'),
    idempotencyConflict: message => new IdempotencyConflict(message),
  };
}

export function readOrganizationSettings(data: Data, pool: Pool, config: LocalConfig, actor: Principal) {
  return workspaceAdministration(data, pool, administrationPolicy(data, config)).read(actor);
}

export function saveOrganizationSettings(data: Data, pool: Pool, config: LocalConfig, actor: Principal, input: WorkspaceSettingsInput, key: string) {
  return workspaceAdministration(data, pool, administrationPolicy(data, config)).save(actor, input, key);
}

export default definePlugin({
  provides: ['workspaceAdministrationPolicy'],
  inject: ['teamseedConfig', 'publishingDataAccess'],
  apply(ctx) { ctx.provide('workspaceAdministrationPolicy', administrationPolicy(ctx.publishingDataAccess, ctx.teamseedConfig)); },
});
