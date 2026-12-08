import { sql } from '../db.mjs';

export const customerHolding = 'mem_visual_membership_customer';
const customerRole = 'parity_northline_customer';

export function stageNorthlineCustomer() {
  sql(`BEGIN;
    INSERT INTO verified_organization_roles (organization_id,participant_id,evidence_ref,verified_at,verified_source)
      VALUES ('org_fixture_supplier','employee-author','${customerRole}','2026-09-08T15:00:00Z','platfolio')
      ON CONFLICT (organization_id,participant_id) DO NOTHING;
    INSERT INTO memberships (id,workspace_id,participant_id,class,organization_id,state,source,effective_at)
      SELECT '${customerHolding}',workspace_id,'employee-author','customer','org_fixture_supplier',state,source,'2026-09-08T16:00:00Z'
      FROM memberships WHERE id='mem_fixture_customer';
    INSERT INTO platfolio_membership_activity (membership_id,sync_state,checked_at,as_of,snapshot)
      SELECT '${customerHolding}',sync_state,checked_at,as_of,jsonb_set(snapshot,'{level,label}','"Level 1"')
      FROM platfolio_membership_activity WHERE membership_id='mem_fixture_customer';
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason,created_at)
      SELECT '${customerRole}',id,organization_id,'employee-author','governance-operator','Local visual state','2026-09-08T16:00:00Z'
      FROM memberships WHERE id='${customerHolding}';
    COMMIT;`);
}

export function clearNorthlineCustomer() {
  sql(`BEGIN;
    DELETE FROM membership_representations WHERE id='${customerRole}';
    DELETE FROM platfolio_membership_activity WHERE membership_id='${customerHolding}';
    DELETE FROM memberships WHERE id='${customerHolding}';
    DELETE FROM verified_organization_roles WHERE evidence_ref='${customerRole}' AND participant_id='employee-author';
    COMMIT;`);
}
