import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readProfile, resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { loadContracts } from '../packages/runtime/src/product-catalog.ts';

const root = new URL('../', import.meta.url);
const filename = fileURLToPath(new URL('profiles/cooperative/cordis.yml', root));
const profile = readProfile(filename);
const plan = await resolveLockedProfile(filename);
if (profile.bundles?.length !== 1 || profile.bundles[0] !== '@fractalsynapse/treeseed/profiles/publication' ||
    Object.keys(profile.replace ?? {}).length) {
  throw new Error('TeamSeed must extend the TreeSeed publication profile.');
}
for (const [service, id] of Object.entries({
  treeseedApplication: 'application-runtime',
  treeseedWebGateway: 'web-gateway',
  treeseedApiGateway: 'api-gateway',
  treeseedMcpGateway: 'mcp-gateway',
})) {
  const provider = plan.plugins.find(({ manifest }) => manifest.provides?.includes(service));
  if (provider?.manifest.id !== id || provider.boundary === plan.root) {
    throw new Error(`TreeSeed must provide ${service} through ${id}.`);
  }
}

for (const plugin of plan.plugins.filter(({ boundary }) => boundary === plan.root)) {
  if (!plugin.entry.startsWith(join(plan.root, 'packages') + '/')) {
    throw new Error(`TeamSeed plugin ${plugin.manifest.id} must belong to a feature package.`);
  }
  if (plugin.manifest.requires?.includes('teamseedOperations')) {
    throw new Error(`TeamSeed plugin ${plugin.manifest.id} must contribute operations through its Cordis definition.`);
  }
}
const approved = loadContracts().operations;
const declared = new Set(plan.operations.map(({ id }) => id));
const missing = [...approved.keys()].filter(id => !declared.has(id));
const unknown = [...declared].filter(id => !approved.has(id));
if (missing.length || unknown.length) {
  throw new Error(`TeamSeed operation contributions differ from the approved catalog. Missing: ${missing.join(', ') || 'none'}. Unknown: ${unknown.join(', ') || 'none'}.`);
}
if (plan.plugins.find(({ manifest }) => manifest.provides?.includes('publishingDocumentVersions'))?.manifest.id !== 'publishing-document-versions') {
  throw new Error('TreeSeed must provide shared document versions.');
}
const dataAccess = plan.plugins.find(({ manifest }) => manifest.provides?.includes('publishingDataAccess'));
if (dataAccess?.manifest.id !== 'publishing-data-access' || dataAccess.boundary === plan.root) {
  throw new Error('TreeSeed must provide shared data access.');
}

for (const service of ['identityAccounts', 'publishingWorkingGroups', 'publishingCollections', 'publishingExportStorage', 'browserSessionStorage']) {
  const plugin = plan.plugins.find(({ manifest }) => manifest.provides?.includes(service));
  if (!plugin || plugin.boundary === plan.root) throw new Error(`TreeSeed must provide ${service}.`);
}

const retired = ['apps', 'plugins', 'treeseed.json', 'treeseed.lock.json', 'packages/contracts', 'astro.config.ts', 'scripts/start.ts', 'scripts/prepare-local.ts', 'scripts/setup-credential.ts',
  'scripts/teamseed-extension.ts', 'packages/runtime/src/postgres.ts', 'apps/api/src/gateway.ts', 'apps/mcp/src/gateway.ts'];
for (const path of retired) {
  if (existsSync(new URL(path, root))) throw new Error(`The TeamSeed extension owns retired application infrastructure at ${path}.`);
}

const sharedTables = new Set<string>();
function tables(file: string) {
  return [...readFileSync(file, 'utf8').matchAll(/\bCREATE TABLE\s+(?:IF NOT EXISTS\s+)?(?:public\.)?([a-z0-9_]+)/gi)]
    .map(([, table]) => table.toLowerCase());
}
for (const migration of plan.migrations.filter(({ id }) => id.startsWith('publishing-'))) {
  for (const table of tables(migration.filename)) sharedTables.add(table);
}
if (!sharedTables.has('publications') || !sharedTables.has('document_editions')) throw new Error('The shared publishing schema is missing.');
const directAccess = new RegExp(`\\b(?:FROM|JOIN|UPDATE|INTO|TRUNCATE(?:\\s+TABLE)?|LOCK\\s+TABLE)\\s+(?:ONLY\\s+)?(?:["']?public["']?\\s*\\.\\s*)?["']?(${[...sharedTables].join('|')})\\b`, 'i');
for (const directory of ['packages']) {
  const location = join(plan.root, directory);
  for (const entry of readdirSync(location, { recursive: true, withFileTypes: true })) {
    const filename = join(entry.parentPath, entry.name);
    if (!entry.isFile() || !/\.(?:[cm]?tsx?|astro)$/.test(filename) || /[\\/](?:tests|fixtures)[\\/]/.test(filename)) continue;
    const source = readFileSync(filename, 'utf8');
    const gateway = /(?:new\s+Hono\s*\(|['"](?:node:http|@hono\/node-server|@astrojs\/node|@modelcontextprotocol\/server)['"])/;
    if (gateway.test(source)) throw new Error(`${filename} creates or imports an application gateway. Contribute through TreeSeed.`);
    const retiredAssembly = /\b(?:coreData|treeseedProduct|defineProduct|configureOperations)\s*[(=:]/;
    if (retiredAssembly.test(source)) throw new Error(`${filename} uses the retired application or data assembly.`);
    if (/\b(?:db|pool|client|transaction|executor)\.publishing\b/.test(source)) {
      throw new Error(`${filename} attaches publishing services to a database executor.`);
    }
    const match = source.match(directAccess);
    if (match) throw new Error(`${filename} queries the TreeSeed table ${match[1]} directly. Use an installed TreeSeed data contract.`);
  }
}
for (const { id, filename } of plan.migrations.filter(({ id }) => !id.startsWith('publishing-'))) {
  const duplicate = tables(filename).find(table => sharedTables.has(table));
  const altered = [...readFileSync(filename, 'utf8').matchAll(/\b(?:ALTER|DROP)\s+TABLE\s+(?:IF EXISTS\s+)?(?:ONLY\s+)?(?:public\.)?["']?([a-z0-9_]+)/gi)]
    .map(([, table]) => table.toLowerCase()).find(table => sharedTables.has(table));
  if (altered) throw new Error(`TeamSeed migration ${id} changes the TreeSeed table ${altered}.`);
  if (duplicate) throw new Error(`TeamSeed migration ${id} redefines the TreeSeed table ${duplicate}.`);
}
