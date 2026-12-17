import { readFileSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';

export type ApprovedFile = 'sitemap.yaml' | 'openapi.yaml' | 'mcp.yaml';

const manifest = findPackageJSON(import.meta.url, import.meta.url);
if (!manifest) throw new Error('The TeamSeed package manifest is required to load product catalogs.');
const root = dirname(manifest);

const catalogFiles: Record<ApprovedFile, string> = {
  'sitemap.yaml': 'packages/ui/specs/sitemap.yaml',
  'openapi.yaml': 'packages/runtime/specs/openapi.yaml',
  'mcp.yaml': 'packages/runtime/specs/mcp.yaml',
};

export function readApprovedFile<T>(file: ApprovedFile): T {
  return parse(readFileSync(join(root, catalogFiles[file]), 'utf8')) as T;
}
