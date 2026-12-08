import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Pool } from 'pg';
import { inTransaction } from '../../runtime/src/postgres.ts';

type LocalAccount = {
  username: string;
  displayName: string;
  email: string;
  provider: 'teamseed' | 'platfolio';
  chamber: 'employee' | 'supplier' | 'customer' | 'investor';
  teamIds: string[];
};

export const localAccounts: Record<string, LocalAccount> = Object.fromEntries(([
  { username: 'employee-author', displayName: 'Morgan Author', email: 'employee-author@example.invalid', provider: 'teamseed', chamber: 'employee', teamIds: ['team_supplier_operations', 'team_operations'] },
  { username: 'supplier-delegate', displayName: 'Sam Supplier', email: 'supplier-delegate@example.invalid', provider: 'platfolio', chamber: 'supplier', teamIds: ['team_supplier_operations'] },
  { username: 'customer-delegate', displayName: 'Casey Customer', email: 'customer-delegate@example.invalid', provider: 'platfolio', chamber: 'customer', teamIds: [] },
  { username: 'platfolio-observer', displayName: 'Taylor Observer', email: 'platfolio-observer@example.invalid', provider: 'platfolio', chamber: 'customer', teamIds: [] },
  { username: 'investor-delegate', displayName: 'Jules Investor', email: 'investor-delegate@example.invalid', provider: 'teamseed', chamber: 'investor', teamIds: [] },
  { username: 'investor-applicant', displayName: 'Riley Applicant', email: 'investor-applicant@example.invalid', provider: 'teamseed', chamber: 'investor', teamIds: [] },
  { username: 'governance-operator', displayName: 'Alex Operator', email: 'governance-operator@example.invalid', provider: 'teamseed', chamber: 'employee', teamIds: ['team_operations', 'team_supplier_operations'] },
] satisfies LocalAccount[]).map((account) => [account.username, account]));

export type IdentityProvider = LocalAccount['provider'];
export type IdentityProof = { sub?: unknown; email?: unknown; email_verified?: unknown; teamseed_provider?: unknown };

export function verifiedSubject(provider: IdentityProvider, claims: IdentityProof) {
  const source = claims.teamseed_provider;
  const matches = provider === 'teamseed' ? source === undefined : source === 'platfolio';
  return matches && claims.email_verified === true && typeof claims.sub === 'string' && claims.sub ? claims.sub : null;
}

export async function linkLocalSubject(pool: Pool, provider: IdentityProvider, issuer: string, claims: IdentityProof, useLegacyAccounts: boolean) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return null;
  const account = useLegacyAccounts ? Object.values(localAccounts).find((item) => item.provider === provider && item.email === claims.email) : undefined;
  return inTransaction(pool, async (transaction) => {
    if (account) await transaction.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`, [`identity_${randomUUID()}`, account.username, provider, issuer, subject]);
    const { rows: [link] } = await transaction.query<{ id: string; participantId: string }>(`
      SELECT id, participant_id AS "participantId" FROM participant_identities
      WHERE issuer = $1 AND subject = $2 AND provider = $3 AND revoked_at IS NULL`, [issuer, subject, provider]);
    return link ?? null;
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
