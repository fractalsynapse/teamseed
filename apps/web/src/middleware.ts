import type { MiddlewareHandler } from 'astro';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { apiEndpoint } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { WebLocals } from './server.ts';

const workspace = sitePath('workspace');
const corporateOnly = new Set(['what-we-do', 'purpose', 'cooperative', 'membership', 'investor-inquiries', 'investor-prospectus', 'get-involved']
  .map((id) => sitePath(id)));

export const onRequest: MiddlewareHandler = async (context, next) => {
  if ((context.locals as WebLocals).fractalSynapseCompatibility === false && corporateOnly.has(context.url.pathname.replace(/\/$/, ''))) {
    return context.rewrite('/404');
  }
  if (context.url.pathname === workspace || context.url.pathname.startsWith(workspace + '/')) {
    const entry = await workspaceEntry(context.request, context.url);
    Object.assign(context.locals, { workspaceAccount: entry.account, sessionPath: apiEndpoint('getSession') });
  }
  return next();
};
