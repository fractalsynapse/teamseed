import { fetchMountedOperation } from '@fractalsynapse/treeseed/web/request';
import { loadContracts } from '../../../runtime/src/product-catalog.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';

const contracts = loadContracts();

export function apiEndpoint(id: string) {
  const method = contracts.operations.get(id);
  if (!method) throw new Error(`Unknown Teamseed operation ${id}.`);
  return `/api/v1${method.path}`;
}

export async function fetchOperation(request: Request, id: string, parameters: Record<string, string> = {}, query?: URLSearchParams) {
  const path = expandPath(apiEndpoint(id), parameters);
  return fetchMountedOperation(request, query ? `${path}?${query}` : path);
}
