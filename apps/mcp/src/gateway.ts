import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import type { Context } from 'cordis';
import type { LocalIdentity } from '../../../packages/access/src/local-identity.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';
import type { GatewayMounts } from '../../../packages/runtime/src/mounts.ts';

export const mcpPath = '/mcp';
export const discoveryPath = '/.well-known/oauth-protected-resource/mcp';

export const mcpGateway = {
  inject: ['teamseedMounts', 'teamseedIdentity'],
  apply(ctx: Context & { teamseedMounts: GatewayMounts; teamseedIdentity: LocalIdentity }, config: LocalConfig) {
    const audience = new URL(mcpPath, config.origin).href;
    const discovery = new URL(discoveryPath, config.origin).href;
    const protocol = createMcpHandler(() => new McpServer({ name: 'teamseed', version: '0.1.0' }), { legacy: 'reject' });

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
      if (!await ctx.teamseedIdentity.sandboxGrantSubject(request.headers.get('authorization'), audience, 'teamseed-sandbox-mcp')) {
        return new Response(null, { status: 401, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${discovery}"` } });
      }
      return protocol.fetch(request);
    }));
  },
};
