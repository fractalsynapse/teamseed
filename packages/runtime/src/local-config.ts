import { normalizeOrganizationName } from './installation.ts';

export function readLocalConfig(env: NodeJS.ProcessEnv = process.env) {
  const origin = new URL(env.TEAMSEED_ORIGIN ?? 'http://127.0.0.1:4321');
  const issuer = new URL(env.TEAMSEED_OIDC_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed');
  const identityOrigin = new URL(env.TEAMSEED_OIDC_INTERNAL_ORIGIN ?? issuer.origin);
  const externalReaderOrigin = env.TEAMSEED_PUBLIC_READER_ORIGIN ? new URL(env.TEAMSEED_PUBLIC_READER_ORIGIN) : undefined;
  const initialOrganizationName = normalizeOrganizationName(env.TEAMSEED_ORGANIZATION_NAME ?? 'Teamseed');
  const fixtureProfile = env.TEAMSEED_FIXTURE_PROFILE || undefined;
  const port = Number(env.PORT ?? '4321');

  if (!['http:', 'https:'].includes(origin.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || origin.href !== `${origin.origin}/`) {
    throw new Error('The local Teamseed origin must be a loopback HTTP or HTTPS origin.');
  }
  if (!['http:', 'https:'].includes(identityOrigin.protocol) || identityOrigin.href !== `${identityOrigin.origin}/` ||
      !['http:', 'https:'].includes(issuer.protocol) || issuer.username || issuer.password || issuer.search || issuer.hash || issuer.pathname.endsWith('/')) {
    throw new Error('The local OIDC configuration must name one provider origin and a canonical realm issuer.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('The app port is invalid.');
  if (externalReaderOrigin && (!['http:', 'https:'].includes(externalReaderOrigin.protocol) ||
    externalReaderOrigin.href !== `${externalReaderOrigin.origin}/` || externalReaderOrigin.origin === origin.origin ||
    externalReaderOrigin.origin.length > 255)) throw new Error('The external reader must have a distinct HTTP or HTTPS origin.');
  if (!initialOrganizationName) {
    throw new Error('The initial organization name must be one line of up to 240 characters.');
  }
  if (fixtureProfile && fixtureProfile !== 'fractal_synapse') throw new Error('The local fixture profile is unknown.');

  return { origin, issuer, identityOrigin, port, host: env.HOST ?? '127.0.0.1', externalReaderOrigin, initialOrganizationName,
    fixtureProfile, preparedSandbox: env.TEAMSEED_PREPARED_SANDBOX === '1',
    fractalSynapseCompatibility: fixtureProfile === 'fractal_synapse' || env.TEAMSEED_FRACTAL_SYNAPSE_COMPATIBILITY === '1' };
}

export type LocalConfig = ReturnType<typeof readLocalConfig>;
