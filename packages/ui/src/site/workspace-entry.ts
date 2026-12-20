import { createWorkspaceEntry } from '@fractalsynapse/treeseed/web/workspace-entry';
import { sitePath } from './routes.ts';
import { fetchOperation } from './api-client.ts';
import type { CooperativeSession } from '../../../workspace/src/workspace-session.ts';

export const workspaceEntry = createWorkspaceEntry<CooperativeSession>(request => fetchOperation(request, 'getSession'), sitePath('sign-in'));
