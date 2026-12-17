import { fileURLToPath } from 'node:url';
import { mountProfile } from '@fractalsynapse/treeseed/runtime';
import { resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { createPool } from '@fractalsynapse/treeseed/postgres';
import type {} from '@fractalsynapse/treeseed/publishing/data-access';
import type {} from '@fractalsynapse/treeseed/identity/browser-sessions';

const plan = resolveLockedProfile(fileURLToPath(new URL('../../../treeseed.json', import.meta.url)));
const mounted = await mountProfile(plan, 'command', ['publishingDataAccess', 'browserSessionStorage']);
export const { publishingDataAccess: publishing, browserSessionStorage: sessionStorage } = mounted;
await mounted.fiber.dispose();

export async function createTestPool() {
  return createPool();
}
