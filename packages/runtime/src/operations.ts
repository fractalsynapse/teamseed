import { participantOperation as bindParticipant } from '@fractalsynapse/treeseed/operations/participant';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from './problem.ts';
import { type OperationChannel, type OperationHandler, type OperationInput } from '@fractalsynapse/treeseed/operations';

export type { OperationChannel, OperationInput } from '@fractalsynapse/treeseed/operations';

export function participantOperation(
  handle: (input: OperationInput, principal: Principal, key: string, channel: OperationChannel) => unknown,
): OperationHandler<Principal> {
  return bindParticipant(unavailableRecord, handle);
}
