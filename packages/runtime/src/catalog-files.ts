import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

export type ApprovedFile = 'sitemap.yaml' | 'openapi.yaml' | 'mcp.yaml';
type DesignReference = ApprovedFile | 'design-index.md' | 'workflows.md';
export const designReferenceFile = (name: DesignReference) => fileURLToPath(new URL('../../../docs/' + name, import.meta.url));

export function readApprovedFile<T>(file: ApprovedFile): T {
  return parse(readFileSync(designReferenceFile(file), 'utf8')) as T;
}
