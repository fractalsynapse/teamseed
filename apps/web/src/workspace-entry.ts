import { sitePath } from '../../../packages/contracts/src/site.ts';
import { fetchOperation } from './api-client.ts';
import type { workspaceSession } from '../../../packages/workspace/src/plugin.ts';

type Session = Awaited<ReturnType<typeof workspaceSession>>;
type Entry = { account?: Session; redirect?: string; unavailable?: true };
type SessionRead = { account: Session } | { status: number };
const sessions = new WeakMap<Request, Promise<SessionRead>>();

async function readSession(request: Request): Promise<SessionRead> {
  const response = await fetchOperation(request, 'getSession');
  return response.ok ? { account: await response.json() as Session } : { status: response.status };
}

export async function workspaceEntry(request: Request, url: URL): Promise<Entry> {
  let read = sessions.get(request);
  if (!read) {
    read = readSession(request);
    sessions.set(request, read);
  }
  const result = await read;
  if ('account' in result) return result;
  if (result.status === 401) {
    const query = new URLSearchParams({ continue: url.pathname + url.search });
    return { redirect: `${sitePath('sign-in')}?${query}` };
  }
  return { unavailable: true as const };
}
