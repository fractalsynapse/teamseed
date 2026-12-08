import { createPool } from '../packages/runtime/src/postgres.ts';
import { prepareDatabase } from '../packages/runtime/src/migrations.ts';
import { seedSupplierBooks, supplierFixture } from '../packages/knowledge/src/fixtures.ts';
import { seedMemberships } from '../packages/access/src/membership/fixtures.ts';
import { seedIdentityConnection } from '../packages/access/src/identity-connections.ts';
import { readLocalConfig } from '../packages/runtime/src/local-config.ts';
import { prepareInstallation } from '../packages/runtime/src/installation.ts';
import { preserveFractalSynapseEditions } from '../packages/publication/src/fractal-synapse-editions.ts';

const config = readLocalConfig();
const pool = createPool();
try {
  await prepareDatabase(pool, process.env.TEAMSEED_MIGRATIONS_DIRECTORY, async (transaction) => {
    const workspace = await prepareInstallation(transaction, config);
    await preserveFractalSynapseEditions(transaction, workspace.id);
    if (config.fixtureProfile !== 'fractal_synapse') return;
    const fixture = supplierFixture();
    if (fixture.workspace !== workspace.id) throw new Error('The fixture does not match the installed workspace.');
    await transaction.query('SELECT initialize_legacy_chambers($1)', [workspace.id]);
    await transaction.query(`INSERT INTO local_fixture_manifests (workspace_id, manifest) VALUES ($1, $2)
      ON CONFLICT (workspace_id) DO UPDATE SET manifest = EXCLUDED.manifest
      WHERE local_fixture_manifests.manifest IS DISTINCT FROM EXCLUDED.manifest`, [fixture.workspace, fixture]);
    await seedSupplierBooks(transaction, fixture);
    await transaction.query(`INSERT INTO cooperative_voting_policies (workspace_id, document_id)
      VALUES ($1, $2) ON CONFLICT (workspace_id) DO NOTHING`, [fixture.workspace, fixture.documents.votingPolicy.id]);
    await seedMemberships(transaction, fixture.workspace);
    await seedIdentityConnection(transaction, config, fixture.workspace);
  });
  console.log('Teamseed schema and installation workspace are ready.');
} finally {
  await pool.end();
}
