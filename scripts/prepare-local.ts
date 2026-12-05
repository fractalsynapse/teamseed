import { createPool } from '../packages/runtime/src/postgres.ts';
import { prepareDatabase } from '../packages/runtime/src/migrations.ts';
import { seedSupplierBooks, supplierFixture } from '../packages/knowledge/src/fixtures.ts';

const fixture = supplierFixture();
const pool = createPool();
try {
  await prepareDatabase(pool, fixture, process.env.TEAMSEED_MIGRATIONS_DIRECTORY, (transaction) => seedSupplierBooks(transaction, fixture));
  console.log('Teamseed schema and local fixture manifest are ready.');
} finally {
  await pool.end();
}
