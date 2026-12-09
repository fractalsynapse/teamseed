import { issueSetupCredential } from '../packages/founding/src/proof.ts';
import { createPool } from '../packages/runtime/src/postgres.ts';

const pool = createPool();
try {
  process.stdout.write(`${await issueSetupCredential(pool)}\n`);
} finally {
  await pool.end();
}
