import type { Context } from 'cordis';
import type {} from '@fractalsynapse/treeseed/runtime';
import { defineWorkspaceTransport } from '@fractalsynapse/treeseed/transport/workspace';
import { readBrowserCookie } from '../../access/src/browser-intents.ts';
import { sessionCookie } from '../../access/src/browser-sessions.ts';
import { mcpPath } from './product-catalog.ts';
import { canDiscoverFoundingDraft } from '../../founding/src/draft-handoff.ts';
import type { LocalConfig } from './local-config.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord } from './problem.ts';

export function cooperativeTransport(ctx: Context, config: LocalConfig) {
  const browserOperations = new Set(ctx.treeseedProfile.operations
    .filter(({ owner }) => owner === 'teamseed-founding' || owner === 'workspace-xml-import-operations').map(({ id }) => id));
  return defineWorkspaceTransport({
    origin: config.origin, issuer: config.issuer, host: config.host, port: config.port,
    prefix: '/api/v1', mcpPath, name: 'teamseed', version: '0.1.0',
    sessionCookie, readBrowserCookie, browserOperations,
    publicProfilePath: '/public/workspace',
    noStore: [
      '/public/workspace/brand/*', '/admin/organization', '/admin/organization/*',
      '/voting-policy/caretaker', '/voting-policy/caretaker/*',
      '/public/knowledge-export', '/public/knowledge-export/preview', '/public/knowledge-xml/*',
      '/knowledge-xml/*', '/public/records', '/public/records/*', '/publications/*', '/publications',
      '/publication-previews/*', '/publication-previews',
    ],
    privateNoStore: ['/account/sign-in-details', '/account/sign-in-details/reauthenticate',
      '/account/sign-in-changes', '/account/sign-in-changes/*'],
    xmlError: 'Choose a Teamseed XML file.',
    unavailable: () => unavailableRecord().toJSON(),
    problem: (status, code, message) => new OperationProblem(status, code, message),
    classify: error => error instanceof OperationProblem ? error : undefined,
    problemBody: error => error instanceof ExpiredRecord ? error.recovery : error.toJSON(),
    async httpActor(request, id, path) {
      if (!browserOperations.has(id) && !['createContinuation', 'getPublicWorkspaceProfile', 'getPublicBrandAsset'].includes(id)
        && await ctx.teamseedInstallation.setupRequired()) {
        throw new OperationProblem(503, 'unavailable', 'This capability is unavailable.');
      }
      const principal = await ctx.teamseedPrincipals.api(request,
        id === 'getVoteReceipt' ? { ballotId: path.ballotId, receiptId: path.receiptId } : undefined);
      if (id === 'recordBylawAmendmentCommencement' && principal?.kind === 'human' && request.headers.get('origin') !== config.origin.origin) {
        throw new OperationProblem(403, 'not_authorized', 'This action requires the Teamseed browser origin.');
      }
      return principal;
    },
    async mcpActor(request) {
      const setupRequired = await ctx.teamseedInstallation.setupRequired();
      const principal = await ctx.teamseedPrincipals.mcp(request);
      if (setupRequired && (!principal?.foundingCredential || !await canDiscoverFoundingDraft(ctx.publishingDatabase, principal))) {
        return new Response(null, { status: 503 });
      }
      if (!setupRequired && principal?.foundingCredential) return new Response(null, { status: 404 });
      return principal;
    },
  });
}
