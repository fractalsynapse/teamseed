import { loadContracts as composeContracts, mcpEndpoint } from '@fractalsynapse/treeseed/contracts';
import { readApprovedFile } from './catalog-files.ts';

export { compileSchema, type SiteRoute } from '@fractalsynapse/treeseed/contracts';
export const mcpPath = mcpEndpoint(readApprovedFile);

export function loadContracts() {
  return composeContracts(readApprovedFile);
}

export type ApprovedContracts = ReturnType<typeof loadContracts>;
