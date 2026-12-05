import type { MiddlewareHandler } from 'astro';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { apiEndpoint } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';

const workspace = sitePath('workspace');

export const onRequest: MiddlewareHandler = async (context, next) => {
  if (context.url.pathname === workspace || context.url.pathname.startsWith(workspace + '/')) {
    const entry = await workspaceEntry(context.request, context.url);
    Object.assign(context.locals, { unreadNoticeCount: entry.account?.unreadNoticeCount, sessionPath: apiEndpoint('getSession') });
  }
  return next();
};
