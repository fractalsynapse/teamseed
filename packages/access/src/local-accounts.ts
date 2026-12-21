import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { readFileSync } from 'node:fs';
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

function sandboxProfiles(): Record<string, unknown> {
  const names = process.env.TEAMSEED_PARTICIPANT_NAMES_FILE;
  const override = process.env.TEAMSEED_SANDBOX_PROFILE_NAMES;
  return { ...(names && JSON.parse(readFileSync(names, 'utf8'))), ...(override && JSON.parse(readFileSync(override, 'utf8'))) };
}

function sandboxProfile(id: string, profiles = sandboxProfiles()) {
  if (!Object.hasOwn(profiles, id)) return;
  const profile = profiles[id];
  if (typeof profile === 'string') return { displayName: profile };
  if (profile && typeof profile === 'object') return profile as { displayName?: unknown; teamIds?: unknown };
}

export function sandboxDisplayName(id: string, profiles = sandboxProfiles()) {
  const name = sandboxProfile(id, profiles)?.displayName;
  if (typeof name === 'string' && name.trim()) return name.trim();
}

export function participantName(id: string, profiles = sandboxProfiles()) {
  return sandboxDisplayName(id, profiles);
}

export function participantsNamed(query: string) {
  const profiles = sandboxProfiles();
  const ids = Object.keys(profiles);
  return ids.filter((id) => participantName(id, profiles)?.toLocaleLowerCase('en-US').includes(query));
}
