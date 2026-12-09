import type { getBallot } from '../../../packages/governance/src/ballot-detail.ts';
import { chamberLabel } from '../../../packages/ui/src/work/membership-labels.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { fetchOperation } from './api-client.ts';

export async function loadBallotPriority(request: Request, task?: { targetId: string; versionId: string | null; dueAt: string | null; path: string }) {
  if (!task) return;
  const response = await fetchOperation(request, 'getBallot', { ballotId: task.targetId });
  if (!response.ok) return;
  const { ballot, candidate, slots }: Awaited<ReturnType<typeof getBallot>> = await response.json();
  if (ballot.state !== 'open' || candidate.id !== task.versionId) return;
  const eligible = slots.filter(({ state }) => state === 'eligible');
  if (eligible.length > 1) return { edition: candidate.number, capacity: 'Choose your voting capacity on the ballot' };
  const slot = task.dueAt ? eligible[0] : slots.find(({ receiptId }) => receiptId
    && task.path === sitePath('vote-receipt', { ballotId: ballot.id, receiptId }));
  if (slot) return { edition: candidate.number,
    capacity: `${chamberLabel(slot.class, slot.chamberName, true)}${slot.representedName ? ` · ${slot.representedName}` : ''}` };
}
