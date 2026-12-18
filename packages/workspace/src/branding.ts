import { brandDigest as digest, workspaceBrandAssets } from '@fractalsynapse/treeseed/workspace/branding';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { projectOrganization, requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { readPresentation, type BrandSlot } from '../../runtime/src/presentation.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { requireOrganizationAuthority } from './organization.ts';

const assets = workspaceBrandAssets('organization_brand_assets');

export async function readBrandImage(publishing: Pick<PublishingDataAccess, 'workspaces'>, pool: Pool, asset: BrandSlot, hash: string) {
  const workspace = await requireInstallationWorkspace(publishing, pool);
  const assetResponse = await assets.read(pool, workspace.id, asset, hash);
  if (!assetResponse) throw unavailableRecord();
  return assetResponse;
}

export function changeBrandImage(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces'>, pool: Pool, config: LocalConfig, actor: Principal,
  asset: BrandSlot, revision: number, key: string, bytes?: Buffer) {
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: bytes ? 'saveOrganizationBrandAsset' : 'removeOrganizationBrandAsset',
    targetId: asset, idempotencyKey: key, normalizedInput: { revision, digest: bytes ? digest(bytes) : null },
  }, {
    async authorize(transaction) {
      requireOrganizationAuthority(actor, (await requireInstallationWorkspace(publishing, transaction)).id);
    },
    async execute(transaction) {
      const workspace = await publishing.workspaces.readWorkspace(transaction, actor.workspaceId, true);
      if (workspace.revision !== revision) throw new OperationProblem(409, 'version_conflict', 'Organization settings changed. Review the current settings.', { currentRevision: workspace.revision });
      const change = await assets.write(transaction, workspace.id, asset, bytes,
        () => new OperationProblem(422, 'invalid_input', 'Choose a readable PNG up to 2048 pixels per side.'));
      if (!change) return projectOrganization(workspace, config, await readPresentation(transaction, workspace.id, config));
      const { digest: hash } = change;
      const saved = await publishing.workspaces.advanceWorkspaceRevision(transaction, workspace.id);
      await transaction.query(`INSERT INTO organization_presentation_events (workspace_id, actor_id, section, revision, asset, digest)
        VALUES ($1,$2,'branding',$3,$4,$5)`, [workspace.id, actor.id, saved.revision, asset, hash]);
      return projectOrganization(saved, config, await readPresentation(transaction, workspace.id, config));
    },
  });
}
