import { resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { serveProfile } from '@fractalsynapse/treeseed/runtime';
import { fileURLToPath } from 'node:url';

const filename = fileURLToPath(new URL('../treeseed.json', import.meta.url));
await serveProfile(resolveLockedProfile(filename));
