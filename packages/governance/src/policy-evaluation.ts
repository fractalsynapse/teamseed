import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { requireRegisteredVotingChambers } from '../../access/src/membership/chamber-registry.ts';
import { chamberLabelsAt, withChamberLabels } from '../../access/src/membership/chamber-labels.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { votingChamberKeys, type AmendmentScenario } from './voting-rules.ts';
import { evaluateSamples } from './amendment-evaluation.ts';
import type { ChamberTallyInput, VotingRules } from './voting-tally.ts';

type Input = { rules: VotingRules; chambers: ChamberTallyInput[]; amendmentScenario?: AmendmentScenario };

export async function evaluateVotingPolicy(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: Input, key: string) {
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'evaluateVotingPolicy',
    targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: { ...input,
      chambers: [...input.chambers].sort((left, right) => left.class.localeCompare(right.class)) } }, {
    async authorize() {
      if (actor.kind !== 'human' || !scopedCapability(actor, 'policies:evaluate', null)) throw unavailableRecord();
    },
    async execute(transaction) {
      const classes = votingChamberKeys(input.rules);
      await requireRegisteredVotingChambers(transaction, actor.workspaceId, classes);
      const result = evaluateSamples(input.rules, input.chambers, input.amendmentScenario);
      const labels = await chamberLabelsAt(transaction, actor.workspaceId, classes, new Date());
      return { ...result, classTallies: withChamberLabels(result.classTallies, labels), sandbox: true as const };
    },
  });
}
