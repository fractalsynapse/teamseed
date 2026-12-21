import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

export type IdentityProvider = string;
export type IdentityProof = { sub?: unknown; email?: unknown; email_verified?: unknown; teamseed_provider?: unknown };

export function verifiedSubject(provider: IdentityProvider, claims: IdentityProof) {
  const source = claims.teamseed_provider;
  const matches = provider === 'teamseed' ? source === undefined : source === provider;
  return matches && claims.email_verified === true && typeof claims.sub === 'string' && claims.sub ? claims.sub : null;
}

export async function linkLocalSubject(service: PublishingDataAccess['identities'], pool: Pool, provider: IdentityProvider, issuer: string, claims: IdentityProof, provisionedParticipant?: string) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return null;
  return inTransaction(pool, async (transaction) => {
    const proof = { provider, issuer, subject };
    if (provisionedParticipant) await service.insert(transaction, { ...proof, participantId: provisionedParticipant }, 'fixture');
    return await service.find(transaction, proof) ?? null;
  });
}

let participantLabels: (() => ReadonlyMap<string, string>) | undefined;

export function setParticipantLabels(read: () => ReadonlyMap<string, string>) {
  if (participantLabels) throw new Error('A participant label projection is already active.');
  participantLabels = read;
  return () => { participantLabels = undefined; };
}

export function participantName(id: string) {
  return participantLabels?.().get(id);
}

export function participantsNamed(query: string) {
  return Array.from(participantLabels?.() ?? [], ([id, label]) => ({ id, label }))
    .filter(({ label }) => label.toLocaleLowerCase('en-US').includes(query)).map(({ id }) => id);
}
