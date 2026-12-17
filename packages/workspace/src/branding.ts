import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import sharp from 'sharp';
import type { Principal } from '../../access/src/principal.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { projectOrganization, requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { readPresentation, type BrandSlot } from '../../runtime/src/presentation.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { requireOrganizationAuthority } from './organization.ts';

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

async function normalizePng(bytes: Buffer) {
  try {
    const image = sharp(bytes, { limitInputPixels: 2048 ** 2, failOn: 'warning' });
    const { format, width, height } = await image.metadata();
    if (format === 'png' && width && height && width <= 2048 && height <= 2048) return await image.png().toBuffer();
  } catch {
    // The original saved image is left in place on invalid input.
  }
  throw new OperationProblem(422, 'invalid_input', 'Choose a readable PNG up to 2048 pixels per side.');
}

export async function readBrandImage(publishing: Pick<PublishingDataAccess, 'workspaces'>, pool: Pool, asset: BrandSlot, hash: string) {
  const workspace = await requireInstallationWorkspace(publishing, pool);
  const { rows: [saved] } = await pool.query<{ image: Buffer }>(
    'SELECT image FROM organization_brand_assets WHERE workspace_id = $1 AND asset = $2 AND digest = $3', [workspace.id, asset, hash]);
  if (!saved) throw unavailableRecord();
  return new Response(new Uint8Array(saved.image), { headers: { 'Content-Type': 'image/png', 'X-Content-Type-Options': 'nosniff' } });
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
      const { rowCount } = await transaction.query('SELECT 1 FROM organization_brand_assets WHERE workspace_id = $1 AND asset = $2 AND image IS NOT NULL',
        [workspace.id, asset]);
      if (!bytes && !rowCount) return projectOrganization(workspace, config, await readPresentation(transaction, workspace.id, config));
      const image = bytes ? await normalizePng(bytes) : null;
      const hash = image ? digest(image) : null;
      await transaction.query(`INSERT INTO organization_brand_assets (workspace_id, asset, digest, image) VALUES ($1,$2,$3,$4)
        ON CONFLICT (workspace_id, asset) DO UPDATE SET digest = EXCLUDED.digest, image = EXCLUDED.image, brightness = NULL, contrast = NULL`, [workspace.id, asset, hash, image]);
      const saved = await publishing.workspaces.advanceWorkspaceRevision(transaction, workspace.id);
      await transaction.query(`INSERT INTO organization_presentation_events (workspace_id, actor_id, section, revision, asset, digest)
        VALUES ($1,$2,'branding',$3,$4,$5)`, [workspace.id, actor.id, saved.revision, asset, hash]);
      return projectOrganization(saved, config, await readPresentation(transaction, workspace.id, config));
    },
  });
}
