import { readApprovedFile } from './files.ts';
import { expandPath } from './path.ts';
import { sitePath } from './site.ts';

const { resources } = readApprovedFile<{ resources: { progress_update: { uriTemplate: string } } }>('mcp.yaml');

export function progressUpdateCitation(documentId: string, updateId: string) {
  return expandPath(resources.progress_update.uriTemplate, { documentId, updateId });
}

export function progressUpdatesPath(documentType: 'goal' | 'strategy', documentId: string,
  { versionId, updateId }: { versionId?: string; updateId?: string } = {}) {
  const route = versionId ? 'document-version' : documentType === 'goal' ? 'document' : 'strategy-progress';
  const path = sitePath(route, { documentId, ...(versionId ? { versionId } : {}) });
  const query = new URLSearchParams();
  if (route !== 'strategy-progress') query.set('tab', 'updates');
  if (updateId) query.set('updateId', updateId);
  return query.size ? `${path}?${query}` : path;
}
