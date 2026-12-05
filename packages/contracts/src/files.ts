import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export type ApprovedFile = 'sitemap.yaml' | 'openapi.yaml' | 'mcp.yaml';

export function readApprovedFile<T>(file: ApprovedFile): T {
  return parse(readFileSync(new URL(`../../../docs/${file}`, import.meta.url), 'utf8')) as T;
}
