import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { normalizeOrganizationName } from '../../../runtime/src/installation.ts';
import { verifiedSubject, type IdentityProof, type IdentityProvider } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { lockChamberRegistry } from './chamber-registry.ts';
import type { Executor } from './records.ts';

type Link = { id: string; participantId: string };
type AddressedProof = IdentityProof & { name?: unknown };

export function verifiedInvitationAddress(service: PublishingDataAccess['identities'], db: Executor, actor: Principal) {
  if (!actor.sessionIdentityId) return undefined;
  return service.verifiedAddress(db, actor.workspaceId, actor.sessionIdentityId, actor.id, 'teamseed');
}

export async function recordVerifiedInvitationIdentity(service: PublishingDataAccess['identities'], pool: Pool, options: {
  workspaceId: string; invitationId?: string; existing: Link | null; provider: IdentityProvider; issuer: string; claims: AddressedProof;
}) {
  const { workspaceId, invitationId, existing, provider, issuer, claims } = options;
  const subject = provider === 'teamseed' && verifiedSubject('teamseed', claims);
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!subject || !email || email.length > 254) return existing;
  return inTransaction(pool, async transaction => {
    await lockChamberRegistry(transaction, workspaceId);
    const binding = { issuer, subject, provider };
    const bound = await service.find(transaction, binding, workspaceId);
    let link = existing ?? bound ?? null;
    if (!link && invitationId) {
      const { rows: [invitation] } = await transaction.query<{ id: string; recipient_display_name: string | null }>(`SELECT i.id, i.recipient_display_name
        FROM membership_invitations i JOIN workspace_chambers c USING (workspace_id, class)
        WHERE i.id = $1 AND i.workspace_id = $2 AND i.email = $3 AND i.enrollment_subject = $4
          AND i.expires_at > now() AND i.state = 'pending' AND NOT i.restore_detached AND c.state = 'active' AND c.source = 'teamseed_invitation'`,
      [invitationId, workspaceId, email, subject]);
      if (!invitation) return null;
      const displayName = normalizeOrganizationName(typeof claims.name === 'string' ? claims.name : '')
        ?? invitation.recipient_display_name ?? email;
      link = await service.createParticipant(transaction, workspaceId, displayName.slice(0, 240), binding);
    }
    if (link) await service.saveVerifiedAddress(transaction, link.id, workspaceId, email);
    return link;
  });
}
