import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { BookEdition } from '../../../packages/knowledge/src/projection.ts';
import { fetchOperation } from './api-client.ts';

export type Detail = {
  document: { type: string; title: string };
  effectiveVersion: BookEdition | null;
  selectedVersion: BookEdition | null;
  ogsm?: BookEdition['ogsm'];
};

export async function loadEdition(request: Request, documentId: string, versionId?: string) {
  const exact = Boolean(versionId);
  const response = await fetchOperation(request, exact ? 'getDocumentVersion' : 'getDocument', {
    documentId, ...(versionId ? { versionId } : {}),
  });

  if (response.status === 401) {
    const resume = exact ? sitePath('document-version', { documentId, versionId: versionId! }) : sitePath('document', { documentId });
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: resume })}` };
  }
  if (!response.ok) return { unavailable: true };

  if (exact) {
    const edition: BookEdition = await response.json();
    const detail = edition.status === 'historical' ? await fetchOperation(request, 'getDocument', { documentId }) : undefined;
    const current: Detail | undefined = detail?.ok ? await detail.json() : undefined;
    return { edition, ...(current ? { type: current.document.type, current: current.effectiveVersion } : {}) };
  }

  const detail: Detail = await response.json();
  if (!detail.selectedVersion) return { unavailable: true };
  return {
    type: detail.document.type, edition: { ...detail.selectedVersion, ogsm: detail.ogsm ?? detail.selectedVersion.ogsm },
    current: detail.effectiveVersion,
  };
}
