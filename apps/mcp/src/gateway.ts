import { createMcpHandler } from '@modelcontextprotocol/server';
import type { Context } from 'cordis';
import { mcpPath } from '../../../packages/contracts/src/approved.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';
import { canDiscoverFoundingDraft } from '../../../packages/founding/src/draft-handoff.ts';
import { createMcpOperations } from './operations.ts';

export { mcpPath };
export const discoveryPath = '/.well-known/oauth-protected-resource/mcp';

export const mcpGateway = {
  inject: ['teamseedMounts', 'teamseedOperations', 'teamseedPrincipals', 'teamseedInstallation', 'teamseedPool'],
  apply(ctx: Context, config: LocalConfig) {
    const audience = new URL(mcpPath, config.origin).href;
    const discovery = new URL(discoveryPath, config.origin).href;
    const serverFor = createMcpOperations(ctx.teamseedOperations);

    ctx.effect(() => ctx.teamseedMounts.register(discoveryPath, (request) => {
      if (new URL(request.url).pathname !== discoveryPath) return new Response(null, { status: 404 });
      if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      return Response.json({ resource: audience, authorization_servers: [config.issuer.href], bearer_methods_supported: ['header'] });
    }));

    ctx.effect(() => ctx.teamseedMounts.register(mcpPath, async (request) => {
      if (new URL(request.url).pathname !== mcpPath) return new Response(null, { status: 404 });
      const origin = request.headers.get('origin');
      if (request.headers.get('host') !== config.origin.host || (origin !== null && origin !== config.origin.origin)) {
        return new Response(null, { status: 403 });
      }
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
      const setupRequired = await ctx.teamseedInstallation.setupRequired();
      const principal = await ctx.teamseedPrincipals.mcp(request);
      if (setupRequired && (!principal?.foundingCredential || !await canDiscoverFoundingDraft(ctx.teamseedPool, principal))) {
        return new Response(null, { status: 503 });
      }
      if (!setupRequired && principal?.foundingCredential) return new Response(null, { status: 404 });
      if (!principal) {
        return new Response(null, { status: 401, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${discovery}"` } });
      }
      return createMcpHandler(() => serverFor(principal), { legacy: 'reject' }).fetch(request);
    }));
  },
};
