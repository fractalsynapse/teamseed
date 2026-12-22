import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, sep } from 'node:path';
import { readProfile, resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { coreSchemaReference } from './core-schema-references.ts';
import { inventory } from '../packages/knowledge/src/xml/historical-inventory.ts';
import { loadContracts } from '../packages/runtime/src/product-catalog.ts';

const root = new URL('../', import.meta.url);
const filename = fileURLToPath(new URL('profiles/cooperative/cordis.yml', root));
const profile = readProfile(filename);
const plan = await resolveLockedProfile(filename);
for (const kind of ['sitemap', 'openapi', 'mcp'] as const) {
  if (plan.catalogs?.[kind] !== realpathSync(new URL(`docs/${kind}.yaml`, root))) {
    throw new Error(`TeamSeed must select its own approved ${kind} catalog.`);
  }
}
if (profile.bundles?.length !== 1 || profile.bundles[0] !== '@fractalsynapse/treeseed/profiles/publication') {
  throw new Error('TeamSeed must extend the TreeSeed publication profile.');
}
const allowedSelections = new Map([['catalog:product', 'teamseed-product'], ['component:documentEditor', 'teamseed-knowledge-pages']]);
if (plan.transportOwner !== 'default-transport'
  || Object.entries(profile.replace ?? {}).some(([key, owner]) => allowedSelections.get(key) !== owner)
  || profile.patches?.some(patch => 'id' in patch && patch.disabled)) {
  throw new Error('TeamSeed must inherit TreeSeed transport, feature routes and service providers.');
}
for (const id of [
  'getSession', 'getWorkHome', 'listTeams', 'search', 'listNotices', 'listDocuments', 'compareDocumentVersions', 'getPublicRecord',
  'publishEdition', 'withdrawEdition', 'listProjects', 'getOrganizationSettings', 'listAuthorityGrants', 'listAgentGrants',
  'getAccountSignInDetails', 'getKnowledgeExport', 'downloadKnowledgeExport', 'listIdentityConnections',
  'startKnowledgeXmlBackup', 'getKnowledgeXmlBackup', 'listKnowledgeXmlSeries', 'getKnowledgeXmlSnapshot',
  'stageKnowledgeXmlImport', 'getKnowledgeXmlImport', 'commitKnowledgeXmlImport', 'getKnowledgeXmlImportReceipt',
]) {
  const operation = plan.operations.find(operation => operation.id === id);
  if (!operation || plan.plugins.find(plugin => plugin.manifest.id === operation.owner)?.boundary === plan.root) {
    throw new Error(`TreeSeed must supply the binding for ${id}.`);
  }
}
for (const [service, id] of Object.entries({
  treeseedApplication: 'application-runtime',
  treeseedWebGateway: 'web-gateway',
  treeseedApiGateway: 'api-gateway',
  treeseedMcpGateway: 'mcp-gateway',
  publishingWorkflows: 'publishing-workflows',
  historicalKnowledgeBackups: 'historical-knowledge',
  publishingDatabase: 'publishing-database',
  invitationAccountDelivery: 'invitation-account-delivery',
  browserSignIn: 'publishing-identity',
  workspaceIdentity: 'publishing-identity',
  installedWorkspaceIdentity: 'installed-workspace-identity',
  accountOperationScope: 'workspace-account-assembly',
  signInSettingsPolicy: 'workspace-account-assembly',
  identityLinkPolicy: 'workspace-account-assembly',
  workspaceRecovery: 'workspace-account-assembly',
  workspaceSignIn: 'workspace-sign-in',
  accountWorkflows: 'publishing-identity',
  identityRealmPresentation: 'identity-accounts',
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
  if (plugin.manifest.provides?.includes('cooperativeParticipantSource')) {
    throw new Error('The production profile must use the persisted participant directory.');
  }
  if (plugin.manifest.routes?.some(({ id }) => id === 'not-found')) {
    throw new Error('TeamSeed must inherit the fallback page from TreeSeed.');
  }
  if (plugin.manifest.provides?.includes('teamseedPool') || plugin.manifest.requires?.includes('teamseedPool')) {
    throw new Error('TeamSeed plugins must inject the TreeSeed database directly.');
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
  'scripts/teamseed-extension.ts', 'packages/runtime/src/postgres.ts', 'apps/api/src/gateway.ts', 'apps/mcp/src/gateway.ts', 'config/fractal-synapse'];
for (const path of retired) {
  if (existsSync(new URL(path, root))) throw new Error(`The TeamSeed extension owns retired application infrastructure at ${path}.`);
}

function tables(file: string) {
  return [...readFileSync(file, 'utf8').matchAll(/\bCREATE TABLE\s+(?:IF NOT EXISTS\s+)?(?:public\.)?([a-z0-9_]+)/gi)]
    .map(([, table]) => table.toLowerCase());
}
const sdkPath = dirname(fileURLToPath(import.meta.resolve('@fractalsynapse/treeseed/package.json'))) + sep;
// Inspect the installed artifact. The upstream package must also work in deployments
// where this extension, its environment, and its data model are absent.
const upstream = join(sdkPath, 'dist');
const cooperativeDependency = /team[._-]?seed|\b(?:cooperatives?|ogsm|chambers?|ballots?|bylaws?|governance)\b|success[ _-]?criterion|measure[ _-]?targets?|current strategy/i;
for (const entry of readdirSync(upstream, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(?:[cm]?js|[cm]?tsx?|astro|css|ya?ml|json|sql)$/.test(entry.name)) continue;
  const file = join(entry.parentPath, entry.name);
  const dependency = readFileSync(file, 'utf8').match(cooperativeDependency);
  if (dependency) throw new Error(`TreeSeed package contains an extension-specific reference (${dependency[0]}) in ${file}.`);
}

const cooperativePages = new Set([
  'founding-setup', 'invitation', 'membership-request', 'governance', 'proposals', 'proposal', 'proposal-review',
  'ballots', 'ballot', 'vote-receipt', 'decisions', 'decision', 'chambers', 'chamber', 'progress', 'measures', 'measure',
  'strategy-progress', 'admin-chambers', 'admin-chamber', 'admin-memberships', 'admin-member', 'admin-membership-subject',
  'admin-policies',
]);
const localPages = plan.routes.filter(({ entrypoint }) => !entrypoint.startsWith(sdkPath));
const unexpectedPages = localPages.filter(({ id }) => !cooperativePages.has(id)).map(({ id }) => id);
const missingPages = [...cooperativePages].filter(id => !localPages.some(route => route.id === id));
if (unexpectedPages.length || missingPages.length || new Set(localPages.map(({ entrypoint }) => entrypoint)).size !== cooperativePages.size) {
  throw new Error(`TeamSeed must contribute exactly its ${cooperativePages.size} cooperative Astro pages. Unexpected: ${unexpectedPages.join(', ') || 'none'}. Missing: ${missingPages.join(', ') || 'none'}.`);
}
const registeredPages = new Set(localPages.map(({ entrypoint }) => entrypoint));
for (const entry of readdirSync(join(plan.root, 'packages'), { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.astro')) continue;
  const file = join(entry.parentPath, entry.name);
  if (file.includes('/src/site/pages/') && !registeredPages.has(file)) {
    throw new Error(`Unused or duplicate TeamSeed Astro page: ${file}.`);
  }
}
const coreMigrations = plan.migrations.filter(({ filename }) => filename.startsWith(sdkPath));
const extensionMigrations = plan.migrations.filter(({ filename }) => !filename.startsWith(sdkPath));
const coreTables = new Set(coreMigrations.flatMap(({ filename }) => tables(filename)));
for (const table of ['publications', 'document_editions', 'invitation_account_deliveries']) {
  if (!coreTables.has(table)) throw new Error(`TreeSeed must supply the shared table ${table}.`);
}
for (const binding of inventory) {
  if (coreTables.has(binding.name) && !binding.resource) throw new Error(`Use a TreeSeed archive resource for ${binding.name}.`);
}

for (const directory of ['packages', 'scripts']) {
  const location = join(plan.root, directory);
  for (const entry of readdirSync(location, { recursive: true, withFileTypes: true })) {
    const filename = join(entry.parentPath, entry.name);
    if (!entry.isFile() || filename === fileURLToPath(import.meta.url) || !/\.(?:[cm]?tsx?|astro)$/.test(filename) || /[\\/](?:tests|fixtures)[\\/]/.test(filename)) continue;
    const source = readFileSync(filename, 'utf8');
    if (/\b(?:TEAMSEED_FRAC_AUDIT_FIXTURE|TEAMSEED_AUDIT_FIXTURE|ws_fractal_synapse)\b/.test(source)) {
      throw new Error(`${filename} embeds an acceptance fixture choice or a Fractal Synapse workspace ID.`);
    }
    if (directory === 'packages' && /\bTEAMSEED_(?:AUDIT_REFERENCE_TIME_FILE|DEMO_ACCOUNTS_FILE|PARTICIPANT_NAMES_FILE|SANDBOX_PROFILE_NAMES)\b/.test(source)) {
      throw new Error(`${filename} loads acceptance configuration in production code.`);
    }
    const gateway = /(?:new\s+Hono\s*\(|['"](?:node:http|@hono\/node-server|@astrojs\/node|@modelcontextprotocol\/server)['"])/;
    if (gateway.test(source)) throw new Error(`${filename} creates or imports an application gateway. Contribute through TreeSeed.`);
    const retiredAssembly = /\b(?:coreData|treeseedProduct|defineProduct|configureOperations)\s*[(=:]/;
    if (retiredAssembly.test(source)) throw new Error(`${filename} uses the retired application or data assembly.`);
    if (/\b(?:db|pool|client|transaction|executor)\.publishing\b/.test(source)) {
      throw new Error(`${filename} attaches publishing services to a database executor.`);
    }
    const unmountedStore = /import\s*\{[^}]*\b(?:capabilityGrantStore|identityConnections|agentGrantRecords|workspaceNotices)\b[^}]*\}\s*from\s*['"]@fractalsynapse\/treeseed\//;
    if (unmountedStore.test(source)) throw new Error(`${filename} imports a shared store directly. Inject its Cordis service.`);
    if (directory === 'packages' && /\.readProjection\s*\(/.test(source)) {
      throw new Error(`${filename} composes shared SQL. Use a scoped TreeSeed data service.`);
    }
    const match = coreSchemaReference(source, coreTables);
    if (match) throw new Error(`${filename} accesses the TreeSeed relation ${match} directly. Use an installed TreeSeed data contract.`);
  }
}
for (const { id, filename } of extensionMigrations) {
  const duplicate = tables(filename).find(table => coreTables.has(table));
  const source = readFileSync(filename, 'utf8');
  const altered = coreSchemaReference(source, coreTables);
  if (altered) throw new Error(`TeamSeed migration ${id} changes the TreeSeed table ${altered}.`);
  if (duplicate) throw new Error(`TeamSeed migration ${id} redefines the TreeSeed table ${duplicate}.`);
}
