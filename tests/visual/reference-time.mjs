import { readFile, rename, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { visualEnvironment } from './session.mjs';

export async function withReferenceTime(instant, run) {
  visualEnvironment();
  const folder = resolve(process.env.TEAMSEED_AUDIT_PROFILE_DIR ?? '.');
  if (dirname(folder) !== resolve('.teamseed') || !/^audit-fixtures\.[A-Za-z0-9]+$/.test(basename(folder))) {
    throw new Error('A visual reference time requires the disposable audit fixture directory.');
  }
  const path = resolve(folder, 'reference-time.txt');
  const previous = await readFile(path, 'utf8');
  async function write(value) {
    const next = resolve(folder, 'reference-time.next');
    await writeFile(next, value, { mode: 0o644 });
    await rename(next, path);
  }
  await write(new Date(instant).toISOString());
  try { return await run(); }
  finally { await write(previous); }
}
