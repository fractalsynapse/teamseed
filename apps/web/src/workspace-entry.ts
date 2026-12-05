import { sitePath } from '../../../packages/contracts/src/site.ts';
import { fetchOperation } from './api-client.ts';

export async function workspaceEntry(request: Request, url: URL) {
  const response = await fetchOperation(request, 'getSession');
  if (response.status === 401) {
    const query = new URLSearchParams({ continue: url.pathname + url.search });
    return { redirect: `${sitePath('sign-in')}?${query}` };
  }
  if (!response.ok) return { unavailable: true as const };
  return { account: await response.json() as {
    participantId: string; displayName: string; capabilities: string[];
    identities: { id: string; provider: 'teamseed' | 'platfolio'; label: string; linkedAt: string }[];
    memberships: { id: string; class: string; state: string }[];
  } };
}
