import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getBallot } from './ballot-detail.ts';
import { listBallots } from './ballot-records.ts';

export async function ballotPriorities(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, pool: Pool, actor: Principal) {
  if (actor.kind !== 'human' || !actor.capabilities.includes('ballots:read')) return [];
  const at = visualReferenceTime();
  const page = await listBallots(publishing, pool, actor, { state: 'open', limit: 12 }, at);
  const ballots = await Promise.all(page.items.map(({ id }) => getBallot(publishing, pool, actor, id, at)));
  return ballots.flatMap(({ ballot, candidate, slots }) => {
    const eligible = slots.some((slot) => slot.state === 'eligible');
    const accepted = slots.find(({ receiptId }) => receiptId);
    if (!eligible && !accepted?.receiptId) return [];
    const path = eligible ? ballot.path : sitePath('vote-receipt', { ballotId: ballot.id, receiptId: accepted!.receiptId! });
    return [{ kind: 'ballot', title: candidate.title, targetId: ballot.id, versionId: candidate.id, dueAt: eligible ? ballot.closesAt : null, path }];
  }).sort((a, b) => (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9'));
}
