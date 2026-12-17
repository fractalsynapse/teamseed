import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Intent as PublishingIntent } from '@fractalsynapse/treeseed/idempotency';
import type { Json } from '@fractalsynapse/treeseed/digest';
import type { Pool, PoolClient } from 'pg';
import { OperationProblem } from './problem.ts';
import { appendWorkEvent, type WorkEvent } from './work-events.ts';

export { digestJson, type Json } from '@fractalsynapse/treeseed/digest';

export class IdempotencyConflict extends OperationProblem {
  override name = 'IdempotencyConflict';
  constructor(message: string) { super(409, 'idempotency_conflict', message); }
}

type Intent = Omit<PublishingIntent, 'normalizedInput'> & { normalizedInput: Json | ((transaction: PoolClient) => Promise<Json>) };

export function commitIntent<Result extends Json>(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, intent: Intent, actions: {
  authorize(transaction: PoolClient, replay?: Result): Promise<void>;
  execute(transaction: PoolClient): Promise<Result>;
  replay?(transaction: PoolClient, replay: Result): Promise<Result>;
  workEvent?(result: Result): WorkEvent | undefined;
}) {
  const normalize = intent.normalizedInput;
  const replay = actions.replay;
  return publishing.commitIntent<Result>(pool, {
    ...intent, normalizedInput: typeof normalize === 'function' ? transaction => normalize(transaction) : normalize,
  }, {
    replay: replay ? (transaction, result) => replay(transaction, result) : undefined,
    async authorize(transaction, replay) {
      await actions.authorize(transaction, replay);
    },
    async execute(transaction) {
      const result = await actions.execute(transaction);
      const event = actions.workEvent?.(result);
      if (event) await appendWorkEvent(transaction, intent.workspaceId, intent.actorId, event);
      return result;
    },
  }, message => new IdempotencyConflict(message));
}
