import { readApprovedFile } from '../../runtime/src/catalog-files.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sitePath } from '../../ui/src/site/routes.ts';

const { resources } = readApprovedFile<{ resources: { progress_update: { uriTemplate: string } } }>('mcp.yaml');

export function progressUpdateCitation(documentId: string, updateId: string) {
  return expandPath(resources.progress_update.uriTemplate, { documentId, updateId });
}

export function progressUpdatesPath(documentType: 'goal' | 'strategy', documentId: string,
  { versionId, updateId, projectId }: { versionId?: string; updateId?: string; projectId?: string } = {}) {
  const route = versionId ? 'document-version' : documentType === 'goal' ? 'document' : 'strategy-progress';
  const path = sitePath(route, { documentId, ...(versionId ? { versionId } : {}) });
  const query = new URLSearchParams();
  if (route !== 'strategy-progress' || projectId) query.set('tab', 'updates');
  if (route === 'strategy-progress' && projectId) query.set('projectId', projectId);
  if (updateId) query.set('updateId', updateId);
  return query.size ? `${path}?${query}` : path;
}
