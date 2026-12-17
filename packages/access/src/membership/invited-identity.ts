import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { normalizeOrganizationName } from '../../../runtime/src/installation.ts';
import { verifiedSubject, type IdentityProof, type IdentityProvider } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { lockChamberRegistry } from './chamber-registry.ts';
import type { Executor } from './records.ts';

type Link = { id: string; participantId: string };
type AddressedProof = IdentityProof & { name?: unknown };

export async function saveBundledVerifiedAddress(db: Executor, identityId: string, workspaceId: string, email: string) {
  await db.query(`INSERT INTO bundled_verified_addresses (identity_id, workspace_id, email, verified_at)
    VALUES ($1,$2,$3,now()) ON CONFLICT (identity_id) DO UPDATE SET email = EXCLUDED.email, verified_at = EXCLUDED.verified_at
    WHERE bundled_verified_addresses.workspace_id = EXCLUDED.workspace_id`, [identityId, workspaceId, email.toLowerCase()]);
}

export async function verifiedInvitationAddress(db: Executor, actor: Principal) {
  if (!actor.sessionIdentityId) return undefined;
  const { rows: [address] } = await db.query<{ email: string }>(`SELECT a.email FROM bundled_verified_addresses a
    JOIN participant_identities i ON i.id = a.identity_id AND i.revoked_at IS NULL AND NOT i.restore_detached AND i.provider = 'teamseed'
    WHERE a.workspace_id = $1 AND a.identity_id = $2 AND i.participant_id = $3`, [actor.workspaceId, actor.sessionIdentityId, actor.id]);
  return address?.email;
}

export async function recordVerifiedInvitationIdentity(pool: Pool, options: {
  workspaceId: string; invitationId?: string; existing: Link | null; provider: IdentityProvider; issuer: string; claims: AddressedProof;
}) {
  const { workspaceId, invitationId, existing, provider, issuer, claims } = options;
  const subject = provider === 'teamseed' && verifiedSubject('teamseed', claims);
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!subject || !email || email.length > 254) return existing;
  return inTransaction(pool, async transaction => {
    await lockChamberRegistry(transaction, workspaceId);
    const { rows: [bound] } = await transaction.query<Link>(`SELECT i.id, i.participant_id AS "participantId"
      FROM participant_identities i JOIN workspace_participants p ON p.id = i.participant_id
      WHERE i.issuer = $1 AND i.subject = $2 AND i.provider = 'teamseed' AND i.revoked_at IS NULL AND NOT i.restore_detached AND p.workspace_id = $3`,
    [issuer, subject, workspaceId]);
    let link = existing ?? bound ?? null;
    if (!link && invitationId) {
      const { rows: [invitation] } = await transaction.query<{ id: string; recipient_display_name: string | null }>(`SELECT i.id, i.recipient_display_name
        FROM membership_invitations i JOIN workspace_chambers c USING (workspace_id, class)
        WHERE i.id = $1 AND i.workspace_id = $2 AND i.email = $3 AND i.enrollment_subject = $4
          AND i.expires_at > now() AND i.state = 'pending' AND NOT i.restore_detached AND c.state = 'active' AND c.source = 'teamseed_invitation'`,
      [invitationId, workspaceId, email, subject]);
      if (!invitation) return null;
      const participantId = `participant_${randomUUID()}`;
      const displayName = normalizeOrganizationName(typeof claims.name === 'string' ? claims.name : '')
        ?? invitation.recipient_display_name ?? email;
      await transaction.query('INSERT INTO workspace_participants (id, workspace_id, display_name) VALUES ($1,$2,$3)',
      [participantId, workspaceId, displayName.slice(0, 240)]);
      const id = `identity_${randomUUID()}`;
      await transaction.query("INSERT INTO participant_identities (id, participant_id, provider, issuer, subject) VALUES ($1,$2,'teamseed',$3,$4)",
      [id, participantId, issuer, subject]);
      link = { id, participantId };
    }
    if (link) await saveBundledVerifiedAddress(transaction, link.id, workspaceId, email);
    return link;
  });
}
