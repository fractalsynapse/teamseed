import { sitePath } from '../../../packages/contracts/src/site.ts';
import { fetchOperation } from './api-client.ts';
import type { readAccount } from '../../../packages/access/src/identity-management.ts';

export async function workspaceEntry(request: Request, url: URL) {
  const response = await fetchOperation(request, 'getSession');
  if (response.status === 401) {
    const query = new URLSearchParams({ continue: url.pathname + url.search });
    return { redirect: `${sitePath('sign-in')}?${query}` };
  }
  if (!response.ok) return { unavailable: true as const };
  return { account: await response.json() as Awaited<ReturnType<typeof readAccount>> };
}
