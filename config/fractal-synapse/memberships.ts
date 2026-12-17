import type { PoolClient } from 'pg';
import { recordPlatfolioAccountCheck, recordPlatfolioActivity, sampleMembershipLevel } from '../../packages/access/src/membership/activity.ts';

const activityPeriod = '2026-01-01T05:00:00.000Z';
const activityCutoff = '2026-12-04T14:10:00.000Z';

function sourceActivity(chamber: string, effectiveAt: string) {
  if (chamber !== 'customer' && chamber !== 'supplier') return null;
  const totals = chamber === 'customer'
    ? { netSpend: [{ amount: '2450.00', currency: 'USD' }], netIncome: null, publicContributions: null }
    : { netSpend: null, netIncome: [{ amount: '6120.00', currency: 'USD' }], publicContributions: 12 };
  return { totals, level: sampleMembershipLevel(chamber, totals, effectiveAt) };
}

export async function seedMemberships(db: PoolClient, workspaceId: string) {
  await recordPlatfolioAccountCheck(db, workspaceId, 'platfolio-observer', { state: 'current', checkedAt: activityCutoff });
  const fixtures = [
    { class: 'employee', participant: 'employee-author', source: 'employee_system', since: '2023-09-15T12:00:00Z' },
    { class: 'supplier', participant: 'supplier-delegate', source: 'platfolio', since: '2026-08-12T12:00:00Z',
      organization: { id: 'org_fixture_supplier', name: 'Northline Systems' } },
    { class: 'customer', participant: 'customer-delegate', source: 'platfolio', since: '2026-08-20T12:00:00Z',
      organization: { id: 'org_fixture_customer', name: 'Pine Signal' } },
    { class: 'investor', participant: 'investor-delegate', source: 'investor_admission', since: '2026-09-07T12:00:00Z',
      organization: { id: 'org_fixture_investor', name: 'Juniper Capital' } },
  ];
  for (const fixture of fixtures) {
    const organization = fixture.organization;
    const id = `mem_fixture_${fixture.class}`;
    const activity = sourceActivity(fixture.class, fixture.since);
    if (activity && !activity.level) continue;
    if (organization) {
      await db.query(`INSERT INTO membership_organizations (id, workspace_id, name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [organization.id, workspaceId, organization.name]);
      await db.query(`INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (organization_id, participant_id) DO UPDATE
        SET verified_source = EXCLUDED.verified_source WHERE verified_organization_roles.verified_source IS NULL
          AND verified_organization_roles.evidence_ref = EXCLUDED.evidence_ref`,
      [organization.id, fixture.participant, `fixture_role_${fixture.class}`, fixture.since, fixture.source]);
    }
    await db.query(`INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, effective_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,'active',$6,$7,$7) ON CONFLICT DO NOTHING`,
    [id, workspaceId, fixture.participant, fixture.class, organization?.id ?? null, fixture.source, fixture.since]);
    if (activity) await recordPlatfolioActivity(db, workspaceId, id, { state: 'current', checkedAt: activityCutoff, asOf: activityCutoff,
      snapshot: { ...activity.totals, periodStart: activityPeriod, level: activity.level } });
    if (fixture.class === 'supplier') await recordPlatfolioActivity(db, workspaceId, id,
      { state: 'delayed', checkedAt: '2026-12-04T16:00:00.000Z' });
    if (organization) await db.query(`INSERT INTO membership_representations
      (id, membership_id, organization_id, participant_id, created_by, reason, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
    [`repr_fixture_${fixture.class}`, id, organization.id, fixture.participant, 'local-fixtures', 'Verified local source role.', fixture.since]);
  }
}
