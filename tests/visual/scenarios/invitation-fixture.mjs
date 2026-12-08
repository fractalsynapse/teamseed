import { sql } from '../db.mjs';
import { withReferenceTime } from '../reference-time.mjs';
export { sql };

export const invitationDates = ['2026-12-19T17:00:00.000Z', '2026-11-18T17:00:00.000Z', '2026-11-08T17:00:00.000Z'];
export const withInvitationTime = (run) => withReferenceTime('2026-12-04T17:00:00.000Z', run);

export function prepare() {
  sql(`BEGIN;
    INSERT INTO membership_organizations(id,workspace_id,name)
      SELECT 'parity_invitation_org',workspace_id,'Harbor Systems' FROM memberships WHERE id='mem_fixture_investor';
    INSERT INTO memberships(id,workspace_id,participant_id,class,organization_id,state,source,pending_since)
      SELECT 'parity_invitation_membership',workspace_id,'investor-applicant','investor',id,'pending','investor_admission',now() FROM membership_organizations WHERE id='parity_invitation_org';
    INSERT INTO membership_invitations(id,workspace_id,email,class,organization_id,issued_by,expires_at,state,accepted_membership_id)
      SELECT row_data.id, org.workspace_id, 'investor-applicant@example.invalid', 'investor', row_data.org_id, 'governance-operator', row_data.deadline::timestamptz, row_data.state, row_data.member
      FROM membership_organizations org CROSS JOIN (VALUES
        ('inv_parity_1',NULL,'${invitationDates[0]}','pending',NULL),
        ('inv_parity_2','parity_invitation_org','${invitationDates[1]}','accepted','parity_invitation_membership'),
        ('inv_parity_3',NULL,'${invitationDates[2]}','expired',NULL)
      ) AS row_data(id,org_id,deadline,state,member) WHERE org.id='parity_invitation_org';
    COMMIT;`);
}
