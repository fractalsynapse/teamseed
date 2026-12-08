import { participantName, sandboxDisplayName } from '../../access/src/local-accounts.ts';
import type { Edition } from '../../knowledge/src/books.ts';

export type AgentDraftAttribution = { agentId: string; sponsorId: string; agentLabel?: string; sponsorLabel?: string };

// Call after checking read access to the exact candidate used by the task or notice.
export function agentDraftAttribution(edition: Pick<Edition, 'author_id' | 'sponsor_id'>): AgentDraftAttribution | undefined {
  const { author_id: agentId, sponsor_id: sponsorId } = edition;
  if (!agentId || !sponsorId) return;
  const agentLabel = sandboxDisplayName(agentId);
  const sponsorLabel = participantName(sponsorId);
  return { agentId, sponsorId, ...(agentLabel ? { agentLabel } : {}), ...(sponsorLabel ? { sponsorLabel } : {}) };
}
