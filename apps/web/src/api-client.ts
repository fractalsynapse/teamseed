import { loadContracts } from '../../../packages/contracts/src/approved.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';

const contracts = loadContracts();

export function apiEndpoint(id: string) {
  const method = contracts.operations.get(id);
  if (!method) throw new Error(`Unknown Teamseed operation ${id}.`);
  return `/api/v1${method.path}`;
}

export async function fetchOperation(request: Request, id: string, parameters: Record<string, string> = {}, query?: URLSearchParams) {
  const path = expandPath(apiEndpoint(id), parameters);
  const url = new URL(path, `http://127.0.0.1:${process.env.PORT ?? '4321'}`);
  if (query) url.search = query.toString();
  return fetch(url, { headers: { Cookie: request.headers.get('cookie') ?? '' }, signal: request.signal });
}
