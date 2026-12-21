import type { InvitationDeliveryExtension } from '@fractalsynapse/treeseed/identity/invitation-delivery';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../../runtime/src/restoration.ts';
import { sitePath } from '../../../ui/src/site/routes.ts';

const clientId = 'teamseed-invitation-return';
export default definePlugin({
  provides: ['invitationDeliveryPolicy'],
  inject: ['teamseedConfig', 'publishingDatabase', 'publishingDataAccess'],
  apply(ctx) {
    const { teamseedConfig: config, publishingDatabase: pool } = ctx;
    const policy: InvitationDeliveryExtension = {
      async eligibleEnrollments(db, invitations) {
        const { rows } = await db.query<Awaited<ReturnType<InvitationDeliveryExtension['eligibleEnrollments']>>[number]>(`
          SELECT id AS invitation_id, email, expires_at, enrollment_subject, recipient_display_name
          FROM membership_invitations WHERE id=ANY($1::text[]) AND state='pending'
            AND NOT restore_detached AND expires_at > clock_timestamp()`, [invitations]);
        return rows;
      },
      async recordOutcome(db, invitations, outcome) {
        await db.query(`UPDATE membership_invitations SET account_setup=$2, revision=revision+1
          WHERE id=ANY($1::text[]) AND state='pending'`, [invitations, outcome]);
      },
      paused: () => integrationsPaused(ctx.publishingDataAccess, pool),
      returnAddress(item) {
        return { clientId, allow: new URL(sitePath('invitations') + '/*', config.origin),
          redirect: new URL(sitePath('invitation', { invitationId: item.invitation_id }), config.origin) };
      },
      async recordSubject(item, subject) {
        const result = await pool.query(`UPDATE membership_invitations
          SET enrollment_subject = $2 WHERE id = $1 AND state = 'pending' AND NOT restore_detached AND expires_at > clock_timestamp()
            AND (enrollment_subject IS NULL OR enrollment_subject = $2)`, [item.invitation_id, subject]);
        return Boolean(result.rowCount);
      },
    };
    ctx.provide('invitationDeliveryPolicy', policy);
  },
});
