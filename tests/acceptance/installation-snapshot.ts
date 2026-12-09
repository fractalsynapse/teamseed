import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const databases = ['teamseed', 'keycloak'] as const;
const exportDirectory = '/var/lib/teamseed/exports';

function snapshotCommand(project: string, image?: string) {
  const auditProject = process.env.TEAMSEED_AUDIT_PROJECT ?? '';
  assert.match(auditProject, /^teamseed-audit-\d+$/);
  assert.ok(project === auditProject || project === `${auditProject}-restored`, 'Snapshot commands require an audit project.');
  const env = image ? { ...process.env, TEAMSEED_IMAGE: image } : process.env;
  const options = { timeout: 160_000, maxBuffer: 32 * 1024 * 1024, env };
  const command = (args: string[]) => ['compose', '-p', project, ...args];
  return {
    control: (args: string[]) => run('docker', command(args), options),
    transfer: (args: string[], input?: Buffer) => execFileSync('docker', command(args), {
      ...options, input, stdio: ['pipe', 'pipe', 'pipe'],
    }),
  };
}

export async function captureInstallationSnapshot(project: string, image?: string) {
  const { control, transfer } = snapshotCommand(project, image);
  await control(['stop', 'app', 'identity']);
  const archives = databases.map(database => ({ database,
    bytes: transfer(['exec', '-T', 'postgres', 'pg_dump', '-U', 'postgres', '-Fc', database]),
  }));
  const exports = transfer(['run', '--rm', '--no-deps', '-T', '--entrypoint', 'tar', 'app', '-C', exportDirectory, '-cf', '-', '.']);
  return { archives, exports };
}

export async function restoreInstallationSnapshot(project: string, snapshot: Awaited<ReturnType<typeof captureInstallationSnapshot>>, image?: string) {
  const { control, transfer } = snapshotCommand(project, image);
  await control(['up', '--wait', '--wait-timeout', '120', 'postgres']);
  for (const { database, bytes } of snapshot.archives) {
    transfer(['exec', '-T', 'postgres', 'pg_restore', '--exit-on-error', '-U', 'postgres', '-d', database], bytes);
  }
  transfer(['run', '--rm', '--no-deps', '-T', '--entrypoint', 'tar', 'app', '-C', exportDirectory, '-xf', '-'], snapshot.exports);
}
