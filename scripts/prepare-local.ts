import { readFile } from 'node:fs/promises';
import { createPool } from '../packages/runtime/src/postgres.ts';
import { prepareDatabase } from '../packages/runtime/src/migrations.ts';

const fixture = JSON.parse(await readFile(new URL('../fixtures/supplier-onboarding.json', import.meta.url), 'utf8'));
const pool = createPool();
try {
  await prepareDatabase(pool, fixture, process.env.TEAMSEED_MIGRATIONS_DIRECTORY);
  console.log('Teamseed schema and local fixture manifest are ready.');
} finally {
  await pool.end();
}
