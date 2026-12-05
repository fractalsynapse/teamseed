import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { inTransaction } from './postgres.ts';
import { OperationProblem } from './problem.ts';
import { appendWorkEvent, type WorkEvent } from './work-events.ts';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Intent = {
  workspaceId: string;
  actorId: string;
  operationId: string;
  targetId: string;
  idempotencyKey: string;
  normalizedInput: Json;
};

function canonicalize(value: Json): Json {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
}

export function digestJson(value: Json) {
  return createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex');
}

export class IdempotencyConflict extends OperationProblem {
  override name = 'IdempotencyConflict';
  constructor(message: string) { super(409, 'idempotency_conflict', message); }
}

export async function commitIntent<Result extends Json>(pool: Pool, intent: Intent, actions: {
  authorize: (transaction: PoolClient, replay?: Result) => Promise<void>;
  execute: (transaction: PoolClient) => Promise<Result>;
  workEvent?: (result: Result) => WorkEvent | undefined;
}): Promise<Result> {
  const key = [intent.workspaceId, intent.actorId, intent.operationId, intent.targetId, intent.idempotencyKey];
  const digest = digestJson(intent.normalizedInput);

  return inTransaction(pool, async (transaction) => {
    await transaction.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(key)]);
    // Authorize the current request before disclosure of replay or conflict state.
    await actions.authorize(transaction);
    const { rows: [existing] } = await transaction.query<{ request_digest: string; result: Result }>(`
      SELECT request_digest, result FROM idempotent_writes
      WHERE (workspace_id, actor_id, operation_id, target_id, idempotency_key) = ($1, $2, $3, $4, $5)
    `, key);

    if (existing) {
      if (existing.request_digest !== digest) throw new IdempotencyConflict('The key belongs to a different request.');
      await actions.authorize(transaction, existing.result);
      return existing.result;
    }

    const result = await actions.execute(transaction);
    const event = actions.workEvent?.(result);
    if (event) await appendWorkEvent(transaction, intent.workspaceId, intent.actorId, event);
    await transaction.query(`
      INSERT INTO idempotent_writes (workspace_id, actor_id, operation_id, target_id, idempotency_key, request_digest, result)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
    `, [...key, digest, JSON.stringify(result)]);
    return result;
  });
}
