import { spawn, spawnSync } from 'node:child_process';
import { closeSync, createReadStream, openSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { artifacts, visualEnvironment } from './session.mts';

export async function openDatabaseSnapshots() {
  const { project, root } = visualEnvironment();
  const service = ['compose', '-p', project, 'exec', '-T', 'postgres'];
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(artifacts('database-snapshots-').pathname);
  const file = name => join(directory, name + '.sql');

  return {
    capture(name) {
      const output = openSync(file(name), 'wx', 0o600);
      try {
        const dump = spawnSync('docker', [...service, 'pg_dump', '-U', 'postgres', '-d', 'teamseed',
          '--data-only', '--schema=public', '--no-owner', '--no-privileges', '--lock-wait-timeout=5s'],
          { stdio: ['ignore', output, 'pipe'], encoding: 'utf8', timeout: 20_000 });
        if (dump.status !== 0) throw dump.error ?? new Error(`Could not snapshot the disposable audit records. ${dump.stderr.trim()}`);
      } finally {
        closeSync(output);
      }
    },
    async restore(name) {
      const restore = spawn('docker', [...service, 'psql', '-X', '-U', 'postgres', '-d', 'teamseed',
        '--quiet', '--single-transaction', '--set=ON_ERROR_STOP=1', '--file=-'], { stdio: ['pipe', 'ignore', 'inherit'] });
      const completed = once(restore, 'exit');
      // The dump includes sequence values. Restore them with the rows so tests also restart edition numbering.
      const preparation = String.raw`SET LOCAL lock_timeout = '5s';
SET LOCAL session_replication_role = replica;
SELECT 'TRUNCATE ' || string_agg(format('%I.%I', schemaname, tablename), ',')
FROM pg_tables WHERE schemaname = 'public'
\gexec
`;
      const content = Readable.from((async function* () {
        yield preparation;
        yield* createReadStream(file(name));
      })());
      const [, [status]] = await Promise.all([pipeline(content, restore.stdin), completed]);
      if (status !== 0) throw new Error('Could not restore the disposable database after the browser proof.');
    },
    close() {
      return rm(directory, { recursive: true, force: true });
    },
  };
}
