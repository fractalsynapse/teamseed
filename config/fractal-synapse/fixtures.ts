import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PoolClient } from 'pg';
import type { LocalConfig } from '../../packages/runtime/src/local-config.ts';
import { prepareInstallation } from '../../packages/runtime/src/installation.ts';
import { provisionIdentityConnections } from '../../packages/access/src/identity-connections.ts';
import { seedSupplierBooks, supplierFixture } from './supplier-books.ts';
import { seedMemberships } from './memberships.ts';
import { preserveFractalSynapseEditions } from './published-editions.ts';
import { fractalSynapseWorkspaceId, signInHeading, signInOptions } from './profile.ts';

export async function prepareFractalSynapse(publishing: Pick<PublishingDataAccess, 'importPublicRelease' | 'readProjection' | 'versions' | 'workspaces'>, transaction: PoolClient, config: LocalConfig) {
    const workspace = await prepareInstallation(publishing, transaction, config, {
      id: fractalSynapseWorkspaceId, name: 'Fractal Synapse', demo: true,
    });
    await provisionIdentityConnections(transaction, config, workspace.id);
    await preserveFractalSynapseEditions(publishing, transaction, workspace.id);

    const wordmark = await readFile('/app/deployment-assets/wordmark.png');
    const hash = createHash('sha256').update(wordmark).digest('hex');
    await transaction.query(`INSERT INTO organization_brand_assets (workspace_id, asset, digest, image, brightness, contrast)
      VALUES ($1,'wordmark',$2,$3,0.74,3.7)
      ON CONFLICT DO NOTHING`, [workspace.id, hash, wordmark]);
    await transaction.query(`INSERT INTO organization_sign_in (workspace_id, heading, choices) VALUES ($1,$2,$3)
      ON CONFLICT DO NOTHING`, [workspace.id, signInHeading, JSON.stringify(signInOptions)]);
    const fixture = supplierFixture();
    if (fixture.workspace !== workspace.id) throw new Error('The demo manifest does not match the installed workspace.');
    const state = await transaction.query('SELECT 1 FROM local_fixture_manifests WHERE workspace_id = $1', [workspace.id]);
    if (state.rowCount) {
      // Old demo data already has a locally verified broker. Preserve any intentional disable or failed test.
      await transaction.query(`UPDATE identity_connections SET state = 'verified'
        WHERE workspace_id = $1 AND provider = 'platfolio' AND state = 'configured' AND enabled`, [workspace.id]);
      return;
    }
    await transaction.query('SELECT seed_example_chambers($1)', [workspace.id]);
    await transaction.query('INSERT INTO local_fixture_manifests (workspace_id, manifest) VALUES ($1,$2)', [workspace.id, fixture]);
    await seedSupplierBooks(publishing, transaction, fixture);
    await transaction.query(`INSERT INTO cooperative_voting_policies (workspace_id, document_id)
      VALUES ($1,$2) ON CONFLICT DO NOTHING`, [workspace.id, fixture.documents.votingPolicy.id]);
    await seedMemberships(transaction, workspace.id);
    await transaction.query(`UPDATE identity_connections SET state = 'verified', enabled = TRUE
      WHERE workspace_id = $1 AND provider = 'platfolio' AND state = 'unconfigured'`, [workspace.id]);
}
