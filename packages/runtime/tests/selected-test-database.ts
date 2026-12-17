import { fileURLToPath } from 'node:url';
import { mountProfile } from '@fractalsynapse/treeseed/runtime';
import { resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { createPool } from '@fractalsynapse/treeseed/postgres';
import type {} from '@fractalsynapse/treeseed/publishing/data-access';
import type {} from '@fractalsynapse/treeseed/identity/browser-sessions';

const plan = await resolveLockedProfile(fileURLToPath(new URL('../../../profiles/cooperative/cordis.yml', import.meta.url)));
const mounted = await mountProfile(plan, 'command', ['publishingDataAccess', 'browserSessionStorage']);
export const { publishingDataAccess: publishing, browserSessionStorage: sessionStorage } = mounted;
await mounted.fiber.dispose();

export async function createTestPool() {
  return createPool();
}
