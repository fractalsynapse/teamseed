import { watchInvitationDelivery } from '@fractalsynapse/treeseed/identity/invitation-delivery';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../../runtime/src/restoration.ts';
import type { Context } from 'cordis';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { bundledKeycloakAdmin, type BundledRealm } from '../bundled-keycloak-admin.ts';

const clientId = 'teamseed-invitation-return';
type Delivery = { invitation_id: string; revision: number; email: string; expires_at: Date; enrollment_subject: string | null;
  recipient_display_name: string | null };

async function reserve(pool: Pool) {
  return inTransaction(pool, async transaction => {
    // A crashed process may have called the provider. Ask an operator to retry that same enrollment explicitly.
    await transaction.query(`WITH stalled AS (UPDATE invitation_account_deliveries SET status = 'needs_review', updated_at = clock_timestamp()
      WHERE status = 'dispatching' AND updated_at < clock_timestamp() - interval '2 minutes' RETURNING invitation_id)
      UPDATE membership_invitations i SET account_setup = 'needs_review', revision = i.revision + 1
      FROM stalled WHERE i.id = stalled.invitation_id AND i.state = 'pending'`);
    const { rows: [item] } = await transaction.query<Delivery>(`
      SELECT d.invitation_id, d.revision, i.email, i.expires_at, i.enrollment_subject, i.recipient_display_name
      FROM invitation_account_deliveries d JOIN membership_invitations i ON i.id = d.invitation_id
      WHERE d.status = 'queued' AND i.state = 'pending' AND NOT i.restore_detached AND i.expires_at > clock_timestamp()
      ORDER BY d.updated_at, d.invitation_id LIMIT 1 FOR UPDATE OF d SKIP LOCKED`);
    if (item) await transaction.query("UPDATE invitation_account_deliveries SET status = 'dispatching', updated_at = clock_timestamp() WHERE invitation_id = $1",
      [item.invitation_id]);
    return item;
  });
}

async function invitationClient(realm: BundledRealm, config: LocalConfig) {
  const search = await realm('/clients?' + new URLSearchParams({ clientId }));
  if (!search.ok) throw new Error('The bundled invitation client could not be read.');
  const existing: { id: string; clientId: string; redirectUris: string[] }[] = await search.json();
  const registered = existing.find(client => client.clientId === clientId);
  const invitePrefix = sitePath('invitations') + '/';
  const redirectUris = [new URL(invitePrefix + '*', config.origin).href];
  const settings = { clientId, redirectUris, publicClient: true, enabled: true, protocol: 'openid-connect',
    standardFlowEnabled: false, directAccessGrantsEnabled: false };
  if (registered?.redirectUris.length === 1 && registered.redirectUris[0] === redirectUris[0]) return;
  const configured = registered
    ? await realm('/clients/' + encodeURIComponent(registered.id), { method: 'PUT', body: settings })
    : await realm('/clients', { method: 'POST', body: settings });
  if (!configured.ok && !(configured.status === 409 && !registered)) throw new Error('The bundled invitation client could not be configured.');
}

export const invitationDeliveryPlugin = {
  apply(ctx: Context, config: LocalConfig) {
    const admin = bundledKeycloakAdmin(config);
    if (!admin) return;
    const { teamseedPool: pool, identityAccounts } = ctx;
    ctx.effect(() => watchInvitationDelivery<Delivery>({
      paused: () => integrationsPaused(pool),
      reserve: () => reserve(pool),
      async open(item) {
        const realm = await admin();
        return {
          accounts: identityAccounts(realm),
          async prepareReturn() {
            await invitationClient(realm, config);
            return { clientId, redirect: new URL(sitePath('invitation', { invitationId: item.invitation_id }), config.origin) };
          },
        };
      },
      async recordSubject(item, subject) {
        const result = await pool.query(`UPDATE membership_invitations
          SET enrollment_subject = $2 WHERE id = $1 AND state = 'pending' AND NOT restore_detached AND expires_at > clock_timestamp()
            AND (enrollment_subject IS NULL OR enrollment_subject = $2)`, [item.invitation_id, subject]);
        return Boolean(result.rowCount);
      },
      async complete(item, delivery) {
        await pool.query(`WITH completed AS (UPDATE invitation_account_deliveries SET status = $3, updated_at = clock_timestamp()
          WHERE invitation_id = $1 AND revision = $2 AND status = 'dispatching' RETURNING invitation_id)
          UPDATE membership_invitations i SET account_setup = $4, revision = i.revision + 1
          FROM completed WHERE i.id = completed.invitation_id AND i.state = 'pending'`,
        [item.invitation_id, item.revision, delivery === 'needs_review' ? 'needs_review' : 'complete', delivery]);
      },
    }));
  },
};

export default definePlugin({
  inject: ['teamseedConfig','teamseedPool','identityAccounts'],
  apply(ctx) {
    return invitationDeliveryPlugin.apply(ctx, ctx.teamseedConfig);
  },
});
