import { readAdmissionConnections } from './admission-connections.ts';
import { readBrokers } from './broker-config.ts';
import { normalizeOrganizationName } from './installation.ts';

export function readLocalConfig(env: NodeJS.ProcessEnv = process.env) {
  const profile = env.TEAMSEED_DEPLOY_PROFILE ?? 'local';
  if (profile !== 'local' && profile !== 'hosted') throw new Error('Use the local or hosted Teamseed deployment profile.');
  const hosted = profile === 'hosted';
  const origin = new URL(env.TEAMSEED_ORIGIN ?? 'http://127.0.0.1:4321');
  const issuer = new URL(env.TEAMSEED_OIDC_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed');
  const identityOrigin = new URL(env.TEAMSEED_OIDC_INTERNAL_ORIGIN || issuer.origin);
  const externalReaderOrigin = env.TEAMSEED_PUBLIC_READER_ORIGIN ? new URL(env.TEAMSEED_PUBLIC_READER_ORIGIN) : undefined;
  const initialOrganizationName = normalizeOrganizationName(env.TEAMSEED_ORGANIZATION_NAME ?? 'Teamseed');
  const port = Number(env.PORT ?? '4321');

  const loopback = ['127.0.0.1', 'localhost', '[::1]'];
  if (hosted) {
    if (origin.protocol !== 'https:' || origin.href !== `${origin.origin}/` || loopback.includes(origin.hostname) ||
        issuer.protocol !== 'https:' || loopback.includes(issuer.hostname)) {
      throw new Error('The hosted Teamseed profile requires a public HTTPS application origin and identity issuer.');
    }
    if (env.TEAMSEED_DEMO_WORKSPACE_ID || env.TEAMSEED_PREPARED_SANDBOX === '1') {
      throw new Error('The hosted Teamseed profile cannot use sandbox accounts or demo workspace fixtures.');
    }
  } else if (!['http:', 'https:'].includes(origin.protocol) || !loopback.includes(origin.hostname) || origin.href !== `${origin.origin}/`) {
    throw new Error('The local Teamseed origin must be a loopback HTTP or HTTPS origin.');
  }
  if (!['http:', 'https:'].includes(identityOrigin.protocol) || identityOrigin.href !== `${identityOrigin.origin}/` ||
      !['http:', 'https:'].includes(issuer.protocol) || issuer.username || issuer.password || issuer.search || issuer.hash || issuer.pathname.endsWith('/')) {
    throw new Error('The OIDC configuration must name one provider origin and a canonical realm issuer.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('The app port is invalid.');
  if (externalReaderOrigin && (!(hosted ? ['https:'] : ['http:', 'https:']).includes(externalReaderOrigin.protocol) ||
    externalReaderOrigin.href !== `${externalReaderOrigin.origin}/` || externalReaderOrigin.origin === origin.origin ||
    externalReaderOrigin.origin.length > 255)) throw new Error('The external reader must have a distinct HTTP or HTTPS origin.');
  if (!initialOrganizationName) {
    throw new Error('The initial organization name must be one line of up to 240 characters.');
  }

  const links = {
    homePath: env.TEAMSEED_WEBSITE_HOME_PATH,
    accountAccessPath: env.TEAMSEED_WEBSITE_ACCOUNT_ACCESS_PATH,
    investorInformationPath: env.TEAMSEED_WEBSITE_INVESTOR_PATH,
  };
  const websiteLinks = Object.fromEntries(Object.entries(links).filter(([, path]) => path).map(([key, path]) => {
    if (!externalReaderOrigin || !path || !/^\/(?!\/)[^\\\s]*$/.test(path) || path.length > 1024 ||
        /(?:^|\/)\.\.?(?:\/|$)|%(?:2e|2f|5c|25)/i.test(path.split(/[?#]/)[0]) ||
        new URL(path, externalReaderOrigin).origin !== externalReaderOrigin.origin) throw new Error('Invalid public website link.');
    return [key, path];
  }));
  const knowledgeExportFilenamePrefix = env.TEAMSEED_KNOWLEDGE_EXPORT_PREFIX || 'teamseed';
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(knowledgeExportFilenamePrefix)) throw new Error('Invalid knowledge export filename prefix.');
  const brokers = readBrokers(env.TEAMSEED_OIDC_BROKERS);
  return { origin, issuer, websiteLinks, brokers, knowledgeExportFilenamePrefix, identityOrigin, port, host: env.HOST ?? (hosted ? '0.0.0.0' : '127.0.0.1'), hosted, externalReaderOrigin, initialOrganizationName,
    foundingDraftAgents: readAdmissionConnections(env.TEAMSEED_FOUNDING_DRAFT_AGENTS, 'Founding draft agents'),
    backupClients: readAdmissionConnections(env.TEAMSEED_KNOWLEDGE_BACKUP_CLIENTS, 'Knowledge backup clients'),
    admissionConnections: readAdmissionConnections(env.TEAMSEED_ADMISSION_CONNECTIONS),
    demoWorkspaceId: env.TEAMSEED_DEMO_WORKSPACE_ID || undefined,
    preparedSandbox: env.TEAMSEED_PREPARED_SANDBOX === '1', retainedWorkspaceLayout: env.TEAMSEED_RETAINED_WORKSPACE_LAYOUT === '1' };
}

export type LocalConfig = ReturnType<typeof readLocalConfig>;
