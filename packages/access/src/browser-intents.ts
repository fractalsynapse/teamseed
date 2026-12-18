import { browserContinuations } from '@fractalsynapse/treeseed/identity/browser-continuations';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

export const { browserCookie, browserProof, browserCsrf, readBrowserCookie, issueBrowserIntent, consumeBrowserIntent } =
  browserContinuations({
    browserCookie: 'teamseed_browser', purpose: 'teamseed-intent', operationId: 'createContinuation',
    forbidden: () => new OperationProblem(403, 'not_authorized', 'The browser proof is invalid.'),
    conflict: message => new IdempotencyConflict(message),
  });
