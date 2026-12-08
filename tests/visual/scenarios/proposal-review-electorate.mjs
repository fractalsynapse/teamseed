import { expect } from '@playwright/test';
import { sql } from '../db.mjs';

const fixture = 'review_electorate_fixture_';
export const reviewSlotCounts = { supplier: 25, customer: 16, employee: 15, investor: 6 };
const sources = { supplier: 'platfolio', customer: 'platfolio', employee: 'employee_system', investor: 'investor_admission' };

export function stageReviewElectorate(classes, effectiveAt) {
  const effective = effectiveAt ? `'${new Date(effectiveAt).toISOString()}'::timestamptz` : 'now()';
  const values = Object.entries(reviewSlotCounts).map(([chamber, target]) => {
    const extra = target - classes.find((entry) => entry.class === chamber)?.eligibleSlots;
    expect(Number.isInteger(extra) && extra >= 0, `Additional ${chamber} slots`).toBe(true);
    return `('${chamber}','${sources[chamber]}',${extra})`;
  }).join(',');
  sql(`BEGIN;
    CREATE TEMP TABLE review_electorate_roster ON COMMIT DROP AS
      SELECT '${fixture}'||class||'_'||n AS holder, class, source, n, workspace_id
      FROM (VALUES ${values}) AS entry(class,source,count)
      CROSS JOIN LATERAL generate_series(1,entry.count) n
      CROSS JOIN (SELECT workspace_id FROM governance_books WHERE id='doc_supplier_onboarding') workspace;
    INSERT INTO membership_organizations (id,workspace_id,name)
      SELECT holder,workspace_id,initcap(class)||' organization '||n FROM review_electorate_roster WHERE class <> 'employee';
    INSERT INTO memberships (id,workspace_id,participant_id,class,organization_id,state,source,effective_at)
      SELECT holder,workspace_id,holder||'_representative',class,CASE WHEN class <> 'employee' THEN holder END,'active',source,${effective}
      FROM review_electorate_roster;
    INSERT INTO verified_organization_roles (organization_id,participant_id,evidence_ref,verified_at,verified_source)
      SELECT holder,holder||'_representative',holder,${effective},source FROM review_electorate_roster WHERE class <> 'employee';
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason,created_at)
      SELECT holder,holder,holder,holder||'_representative','governance-operator','Stage a representative for the review example.',${effective}
      FROM review_electorate_roster WHERE class <> 'employee';
    INSERT INTO membership_capital_interests (membership_id,effective_at,weight,evidence_ref)
      SELECT holder,${effective},1,holder FROM review_electorate_roster WHERE class='investor';
    COMMIT;`);
}

export function clearReviewElectorate() {
  sql(`BEGIN;
    DELETE FROM membership_capital_interests WHERE starts_with(membership_id,'${fixture}');
    DELETE FROM membership_representations WHERE starts_with(membership_id,'${fixture}');
    DELETE FROM verified_organization_roles WHERE starts_with(organization_id,'${fixture}');
    DELETE FROM memberships WHERE starts_with(id,'${fixture}');
    DELETE FROM membership_organizations WHERE starts_with(id,'${fixture}');
    COMMIT;`);
}
