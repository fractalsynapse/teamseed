import { readFile } from 'node:fs/promises';
import { createPool } from '../packages/runtime/src/postgres.ts';
import { prepareDatabase } from '../packages/runtime/src/migrations.ts';
import { seedSupplierBooks, type SupplierFixture } from '../packages/knowledge/src/fixtures.ts';

const fixture: SupplierFixture = JSON.parse(await readFile(new URL('../fixtures/supplier-onboarding.json', import.meta.url), 'utf8'));
const pool = createPool();
try {
  await prepareDatabase(pool, fixture, process.env.TEAMSEED_MIGRATIONS_DIRECTORY, (transaction) => seedSupplierBooks(transaction, fixture));
  console.log('Teamseed schema and local fixture manifest are ready.');
} finally {
  await pool.end();
}
