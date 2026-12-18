import type { PublicBook } from '../../../publication/src/public-records.ts';
import { fetchOperation } from './api-client.ts';
export { publicReaderDestination } from '@fractalsynapse/treeseed/publishing/reader';

export async function loadPublicBook(request: Request, slug: string, versionId?: string) {
  const query = versionId ? new URLSearchParams({ versionId }) : undefined;
  const response = await fetchOperation(request, 'getPublicRecord', { slug }, query);
  if (response.status === 404) return null;
  return response.ok ? await response.json() as PublicBook : undefined;
}
