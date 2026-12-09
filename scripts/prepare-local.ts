import { createPool } from '../packages/runtime/src/postgres.ts';
import { prepareDatabase } from '../packages/runtime/src/migrations.ts';
import { provisionIdentityConnections } from '../packages/access/src/identity-connections.ts';
import { readLocalConfig } from '../packages/runtime/src/local-config.ts';
import { prepareInstallation } from '../packages/runtime/src/installation.ts';

const config = readLocalConfig();
const pool = createPool();
try {
  await prepareDatabase(pool, process.env.TEAMSEED_MIGRATIONS_DIRECTORY, async (transaction) => {
    const workspace = await prepareInstallation(transaction, config);
    await provisionIdentityConnections(transaction, config, workspace.id);
  });
  console.log('Teamseed schema and installation workspace are ready.');
} finally {
  await pool.end();
}
