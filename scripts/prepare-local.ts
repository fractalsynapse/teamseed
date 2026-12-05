import { createPool } from '../packages/runtime/src/postgres.ts';
import { prepareDatabase } from '../packages/runtime/src/migrations.ts';
import { seedSupplierBooks, supplierFixture } from '../packages/knowledge/src/fixtures.ts';
import { seedMemberships } from '../packages/access/src/membership/fixtures.ts';
import { seedIdentityConnection } from '../packages/access/src/identity-connections.ts';
import { readLocalConfig } from '../packages/runtime/src/local-config.ts';

const fixture = supplierFixture();
const pool = createPool();
try {
  await prepareDatabase(pool, fixture, process.env.TEAMSEED_MIGRATIONS_DIRECTORY, async (transaction) => {
    await seedSupplierBooks(transaction, fixture);
    await transaction.query(`INSERT INTO cooperative_voting_policies (workspace_id, document_id)
      VALUES ($1, $2) ON CONFLICT (workspace_id) DO NOTHING`, [fixture.workspace, fixture.documents.votingPolicy.id]);
    await seedMemberships(transaction, fixture.workspace);
    await seedIdentityConnection(transaction, readLocalConfig(), fixture.workspace);
  });
  console.log('Teamseed schema and local fixture manifest are ready.');
} finally {
  await pool.end();
}
