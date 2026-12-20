import type { InvitationDeliveryPolicy, InvitationEnrollment } from '@fractalsynapse/treeseed/identity/invitation-delivery';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../../runtime/src/restoration.ts';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { bundledKeycloakAdmin } from '../bundled-keycloak-admin.ts';

const clientId = 'teamseed-invitation-return';
type Delivery = InvitationEnrollment & { invitation_id: string; revision: number };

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

export default definePlugin({
  provides: ['invitationDeliveryPolicy'],
  inject: ['teamseedConfig', 'publishingDatabase', 'identityAccounts', 'publishingDataAccess'],
  apply(ctx) {
    const { teamseedConfig: config, publishingDatabase: pool, identityAccounts } = ctx;
    const admin = bundledKeycloakAdmin(config);
    const policy: InvitationDeliveryPolicy<Delivery> | undefined = admin && {
      paused: () => integrationsPaused(ctx.publishingDataAccess, pool),
      reserve: () => reserve(pool),
      async open(item) {
        const accounts = identityAccounts(await admin());
        return {
          accounts,
          async prepareReturn() {
            await accounts.ensureActionEmailClient(clientId, new URL(sitePath('invitations') + '/*', config.origin));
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
    };
    ctx.provide('invitationDeliveryPolicy', () => policy);
  },
});
