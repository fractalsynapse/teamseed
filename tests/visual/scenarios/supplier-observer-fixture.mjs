import { sql } from '../db.mjs';

export async function withSupplierObserver(run) {
  sql(`BEGIN;
    INSERT INTO verified_organization_roles (organization_id,participant_id,evidence_ref,verified_at,verified_source)
    SELECT organization_id,'platfolio-observer','proposal_visual_contributor',now(),'platfolio'
    FROM memberships WHERE id='mem_fixture_supplier' ON CONFLICT DO NOTHING;
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason)
    SELECT 'proposal_visual_contributor',id,organization_id,'platfolio-observer','governance-operator','Stage authorship in the Supplier chamber.'
    FROM memberships WHERE id='mem_fixture_supplier';
    COMMIT;`);
  try {
    return await run();
  } finally {
    sql(`BEGIN;
      DELETE FROM membership_representations WHERE id='proposal_visual_contributor';
      DELETE FROM verified_organization_roles WHERE participant_id='platfolio-observer' AND evidence_ref='proposal_visual_contributor';
      COMMIT;`);
  }
}
