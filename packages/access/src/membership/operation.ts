import type { OperationInput } from '../../../runtime/src/operations.ts';
import { participantOperation } from '../../../runtime/src/operations.ts';
import type { Principal } from '../principal.ts';

export function membershipOperation(handle: (input: OperationInput, principal: Principal, now: Date, key: string) => unknown) {
  return participantOperation((input, principal, key) => handle(input, principal, new Date(), key));
}
