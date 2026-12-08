import type { PublicBook } from '../../../packages/publication/src/public-records.ts';
import { fetchOperation } from './api-client.ts';
import type { PublicWorkspaceProfile } from '../../../packages/runtime/src/installation.ts';

export function publicReaderDestination(profile: PublicWorkspaceProfile | undefined, path: string, query?: URLSearchParams) {
  if (profile?.publicReaderMode !== 'external') return;
  const destination = new URL(path, profile.publicRecordOrigin);
  if (query) destination.search = query.toString();
  return destination.href;
}

export async function loadPublicBook(request: Request, slug: string, versionId?: string) {
  const query = versionId ? new URLSearchParams({ versionId }) : undefined;
  const response = await fetchOperation(request, 'getPublicRecord', { slug }, query);
  if (response.status === 404) return null;
  return response.ok ? await response.json() as PublicBook : undefined;
}
