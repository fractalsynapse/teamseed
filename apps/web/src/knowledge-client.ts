import { loadContracts } from '../../../packages/contracts/src/approved.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { BookEdition } from '../../../packages/knowledge/src/projection.ts';

const contracts = loadContracts();

export type Detail = {
  document: { type: string; title: string };
  effectiveVersion: BookEdition | null;
  selectedVersion: BookEdition | null;
  ogsm?: BookEdition['ogsm'];
};

export function knowledgeEndpoint(id: string) {
  const method = contracts.operations.get(id);
  if (!method) throw new Error(`Unknown Knowledge operation ${id}.`);
  return `/api/v1${method.path}`;
}

export async function fetchKnowledge(request: Request, id: string, parameters: Record<string, string>, query?: URLSearchParams) {
  const path = expandPath(knowledgeEndpoint(id), parameters);
  const internalOrigin = `http://127.0.0.1:${process.env.PORT ?? '4321'}`;
  const url = new URL(path, internalOrigin);
  if (query) url.search = query.toString();
  return fetch(url, { headers: { Cookie: request.headers.get('cookie') ?? '' }, signal: request.signal });
}

export async function loadEdition(request: Request, documentId: string, versionId?: string) {
  const exact = Boolean(versionId);
  const response = await fetchKnowledge(request, exact ? 'getDocumentVersion' : 'getDocument', {
    documentId, ...(versionId ? { versionId } : {}),
  });

  if (response.status === 401) {
    const resume = exact ? sitePath('document-version', { documentId, versionId: versionId! }) : sitePath('document', { documentId });
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: resume })}` };
  }
  if (!response.ok) return { unavailable: true };

  if (exact) {
    const edition: BookEdition = await response.json();
    const detail = edition.status === 'historical' ? await fetchKnowledge(request, 'getDocument', { documentId }) : undefined;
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
