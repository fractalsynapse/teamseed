import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { readFileSync } from 'node:fs';
import type { Pool } from 'pg';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

type LocalAccount = {
  username: string;
  displayName: string;
  email: string;
  provider: string;
  chamber: string;
  capabilities: string[];
  requireHolding?: boolean;
  teamIds: string[];
};

const demoFile = process.env.TEAMSEED_DEMO_ACCOUNTS_FILE;
export const localAccounts: Record<string, LocalAccount> = demoFile ? JSON.parse(readFileSync(demoFile, 'utf8')) : {};

export type IdentityProvider = string;
export type IdentityProof = { sub?: unknown; email?: unknown; email_verified?: unknown; teamseed_provider?: unknown };

export function verifiedSubject(provider: IdentityProvider, claims: IdentityProof) {
  const source = claims.teamseed_provider;
  const matches = provider === 'teamseed' ? source === undefined : source === provider;
  return matches && claims.email_verified === true && typeof claims.sub === 'string' && claims.sub ? claims.sub : null;
}

export async function linkLocalSubject(service: PublishingDataAccess['identities'], pool: Pool, provider: IdentityProvider, issuer: string, claims: IdentityProof, useLegacyAccounts: boolean) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return null;
  const account = useLegacyAccounts ? Object.values(localAccounts).find((item) => item.provider === provider && item.email === claims.email) : undefined;
  return inTransaction(pool, async (transaction) => {
    const proof = { provider, issuer, subject };
    if (account) await service.insert(transaction, { ...proof, participantId: account.username }, 'fixture');
    return await service.find(transaction, proof) ?? null;
  });
}

function sandboxProfiles(): Record<string, unknown> {
  const profileFile = process.env.TEAMSEED_SANDBOX_PROFILE_NAMES;
  return profileFile ? JSON.parse(readFileSync(profileFile, 'utf8')) : {};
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
  return sandboxDisplayName(id, profiles) ?? (Object.hasOwn(localAccounts, id) ? localAccounts[id].displayName : undefined);
}

export function participantsNamed(query: string) {
  const profiles = sandboxProfiles();
  const ids = new Set([...Object.keys(localAccounts), ...Object.keys(profiles)]);
  return [...ids].filter((id) => participantName(id, profiles)?.toLocaleLowerCase('en-US').includes(query));
}

export function sandboxTeamIds(account: LocalAccount) {
  const assigned = sandboxProfile(account.username)?.teamIds;
  return Array.isArray(assigned) ? account.teamIds.filter((id) => assigned.includes(id)) : account.teamIds;
}
