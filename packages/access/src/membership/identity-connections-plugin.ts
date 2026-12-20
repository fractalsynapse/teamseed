import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { IdentityConnectionPolicy } from '@fractalsynapse/treeseed/identity/connection-operations';
import { IdempotencyConflict } from '../../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { appendWorkEvent } from '../../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import { conflict, invalid, membershipPageErrors } from './records.ts';
import type { Principal } from '../principal.ts';

export function identityConnectionPolicy(providers: IdentityConnectionPolicy<Principal>['providers']): IdentityConnectionPolicy<Principal> {
  return {
    providers,
    credentialLabel: 'Provisioned broker credential',
    pageErrors: membershipPageErrors,
    unavailable: unavailableRecord,
    invalid,
    conflict,
    idempotencyConflict: message => new IdempotencyConflict(message),
    canCheck: actor => actor.capabilities.includes('identity:admin'),
    now: visualReferenceTime,
    changed: (db, actor, id, state) => appendWorkEvent(db, actor.workspaceId, actor.id, {
      event: 'identity_connection.changed', target: { kind: 'identity_connection', id }, result: state,
    }),
    checked: (db, actor, id, passed) => appendWorkEvent(db, actor.workspaceId, actor.id, {
      event: 'identity_connection.checked', target: { kind: 'identity_connection', id }, result: passed ? 'verified' : 'failed',
    }),
  };
}

export default definePlugin({
  provides: ['identityConnectionPolicy'],
  inject: ['teamseedConfig'],
  apply(ctx) {
    ctx.provide('identityConnectionPolicy', identityConnectionPolicy(ctx.teamseedConfig.brokers));
  },
});
