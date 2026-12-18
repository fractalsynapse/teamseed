import { listCursor as signedCursor } from '@fractalsynapse/treeseed/knowledge/query';
import { OperationProblem } from '../../runtime/src/problem.ts';
import type { PagePosition } from '@fractalsynapse/treeseed/knowledge/query';
export type { PagePosition } from '@fractalsynapse/treeseed/knowledge/query';

export function listCursor<Position extends object = PagePosition>(secret: string, scope: string) {
  return signedCursor<Position>(secret, scope, () => new OperationProblem(400, 'invalid_request', 'This page link does not match the current filters.'));
}
