import { createServer } from 'node:http';
import { once } from 'node:events';
import { getRequestListener } from '@hono/node-server';
import { Context } from 'cordis';
import type { Pool } from 'pg';
import { apiGateway, apiPrefix } from '../apps/api/src/gateway.ts';
import { discoveryPath, mcpGateway, mcpPath } from '../apps/mcp/src/gateway.ts';
import { webGateway } from '../apps/web/src/server.ts';
import { localSignInGateway } from '../apps/web/src/local-sign-in.ts';
import { accountPlugin } from '../packages/access/src/account-plugin.ts';
import { createBrowserSessions } from '../packages/access/src/browser-sessions.ts';
import { createLocalIdentity } from '../packages/access/src/local-identity.ts';
import { bundledIdentityBrand } from '../packages/access/src/bundled-identity-brand.ts';
import { createSandboxPrincipals, type SandboxPrincipals } from '../packages/access/src/principal.ts';
import { loadContracts } from '../packages/contracts/src/approved.ts';
import { knowledgePlugin } from '../packages/knowledge/src/plugin.ts';
import { knowledgeXmlPlugin } from '../packages/knowledge/src/xml/plugin.ts';
import { publicSitePlugin } from '../packages/publication/src/plugin.ts';
import { progressPlugin } from '../packages/progress/src/plugin.ts';
import { governancePlugin } from '../packages/governance/src/plugin.ts';
import { foundingPlugin } from '../packages/founding/src/plugin.ts';
import { authorizeDraftReview } from '../packages/governance/src/draft-review.ts';
import type { AuthorizeDraftReview } from '../packages/knowledge/src/draft-review.ts';
import { readDraftProposalHandoff } from '../packages/governance/src/draft-proposal-handoff.ts';
import type { ReadDraftProposalHandoff } from '../packages/knowledge/src/draft-handoff.ts';
import { readLocalConfig, type LocalConfig } from '../packages/runtime/src/local-config.ts';
import { loadInstallation, type Installation } from '../packages/runtime/src/installation.ts';
import { workspacePlugin } from '../packages/workspace/src/plugin.ts';
import { membershipPlugin } from '../packages/access/src/membership/plugin.ts';
import { invitationDeliveryPlugin } from '../packages/access/src/membership/invitation-delivery.ts';
import { createMounts, requireServices, type GatewayMounts } from '../packages/runtime/src/mounts.ts';
import { createPool } from '../packages/runtime/src/postgres.ts';
import { createOperations, type Operations } from '../packages/runtime/src/operations.ts';

declare module 'cordis' {
  interface Context {
    teamseedMounts: GatewayMounts;
    teamseedPool: Pool;
    teamseedOperations: Operations;
    teamseedPrincipals: SandboxPrincipals;
    teamseedAuthorizeDraftReview: AuthorizeDraftReview;
    teamseedReadDraftProposalHandoff: ReadDraftProposalHandoff;
    teamseedInstallation: Installation;
  }
}

const localServices = {
  async apply(ctx: Context, config: LocalConfig) {
    const identity = createLocalIdentity(config);
    const mounts = createMounts();
    const pool = createPool();
    ctx.effect(() => () => pool.end());

    async function checkDependencies() {
      const [, installation] = await Promise.all([
        identity.checkDiscovery(),
        loadInstallation(pool, config),
      ]);
      return installation;
    }

    const installation = await checkDependencies();
    ctx.provide('teamseedMounts', mounts);
    ctx.provide('teamseedPool', pool);
    ctx.provide('teamseedOperations', createOperations(loadContracts()));
    ctx.provide('teamseedAuthorizeDraftReview', authorizeDraftReview);
    ctx.provide('teamseedReadDraftProposalHandoff', readDraftProposalHandoff);
    ctx.provide('teamseedInstallation', installation);
    ctx.provide('teamseedPrincipals', createSandboxPrincipals(config, identity, createBrowserSessions(pool), installation.workspaceId, pool));
    ctx.effect(() => mounts.register('/readyz', async (request) => {
      if (new URL(request.url).pathname !== '/readyz') return new Response(null, { status: 404 });
      try {
        await checkDependencies();
        return Response.json({ status: 'ready' });
      } catch {
        return Response.json({ status: 'unavailable' }, { status: 503 });
      }
    }));
  },
};

const config = readLocalConfig();
const root = new Context();

try {
  await root.use(localServices, config);
  for (const feature of [bundledIdentityBrand, invitationDeliveryPlugin, knowledgePlugin, knowledgeXmlPlugin, accountPlugin, workspacePlugin, membershipPlugin, governancePlugin, progressPlugin, foundingPlugin]) {
    requireServices(root, feature.inject);
    await root.use(feature, config);
  }
  requireServices(root, publicSitePlugin.inject);
  await root.use(publicSitePlugin, config);
  for (const gateway of [apiGateway, mcpGateway, localSignInGateway]) {
    requireServices(root, gateway.inject);
    await root.use(gateway, config);
  }
  requireServices(root, webGateway.inject);
  await root.use(webGateway, config);

  const mounts = root.teamseedMounts;
  const render = root.teamseedWeb;
  for (const path of ['/readyz', apiPrefix, mcpPath, discoveryPath]) {
    if (!mounts.match(path)) throw new Error(`Required Teamseed gateway ${path} is missing.`);
  }
  if (!render) throw new Error('Required Teamseed web gateway is missing.');

  const dispatch = getRequestListener((request) => {
    return mounts.match(new URL(request.url))?.(request) ?? new Response(null, { status: 404 });
  }, { overrideGlobalObjects: false });

  const server = createServer((req, res) => {
    const location = new URL(req.url ?? '/', config.origin);
    if (mounts.match(location)) void dispatch(req, res);
    else void render(req, res);
  });
  server.listen(config.port, config.host);
  await once(server, 'listening');
  console.log(`Teamseed is ready at ${config.origin.origin}.`);

  const stopped = once(server, 'close');
  const stop = () => server.close();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    await stopped;
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
} finally {
  await root.fiber.dispose();
}
