import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { sql } from '../db.mjs';

const fixture = `review_electorate_fixture_${randomUUID()}_`;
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
    CREATE TEMP TABLE discard_review_electorate ON COMMIT DROP AS
      SELECT m.id FROM memberships m WHERE starts_with(m.id,'${fixture}')
      AND NOT EXISTS (SELECT 1 FROM ballot_seats s WHERE s.membership_id = m.id);
    -- A different ballot can freeze this temporary roster. Preserve its references while excluding the roster from later projections.
    UPDATE memberships SET state = 'revoked', updated_at = effective_at
      WHERE starts_with(id,'${fixture}') AND id NOT IN (SELECT id FROM discard_review_electorate);
    DELETE FROM membership_capital_interests WHERE membership_id IN (SELECT id FROM discard_review_electorate);
    DELETE FROM membership_representations WHERE membership_id IN (SELECT id FROM discard_review_electorate);
    DELETE FROM verified_organization_roles WHERE organization_id IN (SELECT id FROM discard_review_electorate);
    DELETE FROM memberships WHERE id IN (SELECT id FROM discard_review_electorate);
    DELETE FROM membership_organizations WHERE id IN (SELECT id FROM discard_review_electorate);
    COMMIT;`);
}
