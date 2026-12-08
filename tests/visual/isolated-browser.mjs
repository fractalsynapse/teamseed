import { spawnSync } from 'node:child_process';
import { openDatabaseSnapshots } from './database-snapshots.mjs';

const [command, ...args] = process.argv.slice(2);
if (!command) throw new Error('A browser proof command is required.');
const snapshots = await openDatabaseSnapshots();

try {
  snapshots.capture('fixture');
  try {
    const result = spawnSync(command, args, { stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    await snapshots.restore('fixture');
    console.log('Restored the disposable database after the browser proof.');
  }
} finally {
  await snapshots.close();
}
