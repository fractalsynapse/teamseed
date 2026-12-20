import type { ChoiceQuery } from '@fractalsynapse/treeseed/workspace/named-choices';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { membershipPageErrors, type Executor } from './membership/records.ts';
import type { Principal } from './principal.ts';

export { namedChoice, documentChoice, type ChoiceQuery } from '@fractalsynapse/treeseed/workspace/named-choices';

export const namedChoiceErrors = {
  ...membershipPageErrors,
  invalid: (message: string) => new OperationProblem(400, 'invalid_request', message),
  missing: unavailableRecord,
};

export function namedChoices<T>(service: PublishingDataAccess['workspaces'], db: Executor, actor: Principal, query: ChoiceQuery, scope: unknown[],
  exactId: string | undefined, load: Parameters<typeof service.namedChoices<T>>[5], options?: { emptyExact?: boolean }) {
  return service.namedChoices(db, actor, query, scope, exactId, load, namedChoiceErrors, options);
}
