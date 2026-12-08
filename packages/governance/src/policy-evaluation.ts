import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { requireRegisteredVotingChambers } from '../../access/src/membership/chamber-registry.ts';
import { chamberLabelsAt, withChamberLabels } from '../../access/src/membership/chamber-labels.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { tallyElectorate, type ChamberTallyInput, type VotingRules } from './voting-tally.ts';

type Input = { rules: VotingRules; chambers: ChamberTallyInput[] };

export async function evaluateVotingPolicy(pool: Pool, actor: Principal, input: Input, key: string) {
  return commitIntent(pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'evaluateVotingPolicy',
    targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: { rules: input.rules,
      chambers: [...input.chambers].sort((left, right) => left.class.localeCompare(right.class)) } }, {
    async authorize() {
      if (actor.kind !== 'human' || !scopedCapability(actor, 'policies:evaluate', null)) throw unavailableRecord();
    },
    async execute(transaction) {
      const classes = input.rules.chambers.map(rule => rule.class);
      await requireRegisteredVotingChambers(transaction, actor.workspaceId, classes);
      const result = tallyElectorate(input.rules, input.chambers);
      const labels = await chamberLabelsAt(transaction, actor.workspaceId, classes, new Date());
      return { ...result, classTallies: withChamberLabels(result.classTallies, labels), sandbox: true as const };
    },
  });
}
