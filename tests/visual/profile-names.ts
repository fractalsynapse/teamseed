import { chmod, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type SandboxProfile = string | { displayName?: string; teamIds?: string[] };

export async function withProfileNames<Result>(names: Record<string, SandboxProfile>, useProfiles: () => Promise<Result>) {
  const folder = resolve(process.env.TEAMSEED_AUDIT_PROFILE_DIR ?? '.');
  const fixtureRoot = resolve(fileURLToPath(new URL('../../.teamseed/', import.meta.url)));
  if (dirname(folder) !== fixtureRoot || !/^audit-fixtures\.[A-Za-z0-9]+$/.test(basename(folder))) {
    throw new Error('Visual profile names require npm run audit -- visual.');
  }
  const file = join(folder, 'profile-names.json');
  const next = join(folder, 'profile-names.next');
  const previous = await readFile(file, 'utf8');
  async function replace(contents: string) {
    await writeFile(next, contents, { mode: 0o644 });
    await chmod(next, 0o644);
    await rename(next, file);
  }
  await replace(JSON.stringify({ ...JSON.parse(previous), ...names }));
  try { return await useProfiles(); }
  finally { await replace(previous); }
}
