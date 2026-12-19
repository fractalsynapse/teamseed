import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { sitePath } from '../../ui/src/site/routes.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { participantName } from './local-accounts.ts';
import type { Principal } from './principal.ts';
import { accountMemberships } from './membership/memberships.ts';
import { readAccountActivity } from './membership/activity.ts';
import { accountRecoveries } from './identity-recovery.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';

export async function readAccount(publishing: Pick<PublishingDataAccess, 'workspaces' | 'identities'>, pool: Pick<Pool, 'query'>, principal: Principal) {
  const displayName = principal.displayName ?? participantName(principal.id);
  if (!displayName) throw unavailableRecord();
  const identities = await publishing.identities.list(pool, principal.id);
  const memberships = await accountMemberships(pool, principal);
  const organizationName = (await requireInstallationWorkspace(publishing, pool)).name;
  return {
    participantId: principal.id, displayName, capabilities: principal.capabilities,
    identities: identities.map((item) => ({ id: item.id, provider: item.provider,
      label: item.provider === 'teamseed' ? organizationName : item.provider === 'platfolio' ? 'Platfolio' : item.provider,
      linkedAt: item.linked_at.toISOString() })),
    memberships, nextPath: sitePath('workspace'),
    platfolioActivity: await readAccountActivity(pool, principal.workspaceId, principal.id,
      identities.some(({ provider }) => provider === 'platfolio'), memberships.flatMap(({ activity }) => activity ? [activity] : [])),
    identityRecoveries: await accountRecoveries(pool, principal),
  };
}

export async function identityOrganizationLabel(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Pick<Pool, 'query'>, actor: Principal, identityId: string) {
  // The product source attests the current linked identity. Earlier evidence is insufficient after relinking.
  const { rows } = await db.query<{ name: string }>(`
    SELECT DISTINCT o.id, o.name FROM ${publishing.readProjection('linkedIdentity')} i
    JOIN verified_organization_roles v ON v.participant_id = i.participant_id
      AND v.revoked_at IS NULL AND v.verified_source = 'platfolio' AND v.verified_at >= i.linked_at
    JOIN membership_organizations o ON o.id = v.organization_id
    WHERE i.id = $1 AND i.participant_id = $2 AND i.provider = 'platfolio' AND i.revoked_at IS NULL
      AND o.workspace_id = $3
    LIMIT 2`, [identityId, actor.id, actor.workspaceId]);
  return rows.length === 1 ? rows[0].name : undefined;
}
