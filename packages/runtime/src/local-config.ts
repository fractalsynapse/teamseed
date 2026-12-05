export function readLocalConfig(env: NodeJS.ProcessEnv = process.env) {
  const origin = new URL(env.TEAMSEED_ORIGIN ?? 'http://127.0.0.1:4321');
  const issuer = new URL(env.TEAMSEED_OIDC_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed');
  const identityOrigin = new URL(env.TEAMSEED_OIDC_INTERNAL_ORIGIN ?? issuer.origin);
  const port = Number(env.PORT ?? '4321');

  if (!['http:', 'https:'].includes(origin.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || origin.href !== `${origin.origin}/`) {
    throw new Error('The local Teamseed origin must be a loopback HTTP or HTTPS origin.');
  }
  if (!['http:', 'https:'].includes(identityOrigin.protocol) || identityOrigin.href !== `${identityOrigin.origin}/` ||
      !['http:', 'https:'].includes(issuer.protocol) || issuer.username || issuer.password || issuer.search || issuer.hash || issuer.pathname.endsWith('/')) {
    throw new Error('The local OIDC configuration must name one provider origin and a canonical realm issuer.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('The app port is invalid.');

  return { origin, issuer, identityOrigin, port, host: env.HOST ?? '127.0.0.1' };
}

export type LocalConfig = ReturnType<typeof readLocalConfig>;
