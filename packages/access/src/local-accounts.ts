import { randomUUID } from 'node:crypto';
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
] satisfies LocalAccount[]).map((account) => [account.username, account]));

export async function linkLocalSubject(pool: Pool, provider: LocalAccount['provider'], issuer: string, claims: { sub?: unknown; email?: unknown; email_verified?: unknown }) {
  const account = Object.values(localAccounts).find((item) => item.provider === provider && item.email === claims.email);
  const subject = claims.sub;
  if (!account || claims.email_verified !== true || typeof subject !== 'string' || !subject) return null;

  return inTransaction(pool, async (transaction) => {
    await transaction.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`, [`identity_${randomUUID()}`, account.username, provider, issuer, subject]);
    const { rows: [link] } = await transaction.query<{ participant_id: string; provider: string }>(`
      SELECT participant_id, provider FROM participant_identities WHERE issuer = $1 AND subject = $2`, [issuer, subject]);
    return link?.participant_id === account.username && link.provider === provider ? account.username : null;
  });
}
