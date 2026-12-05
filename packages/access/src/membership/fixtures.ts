import type { PoolClient } from 'pg';

export async function seedMemberships(db: PoolClient, workspaceId: string) {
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
    if (organization) {
      await db.query(`INSERT INTO membership_organizations (id, workspace_id, name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [organization.id, workspaceId, organization.name]);
      await db.query(`INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at)
        VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, [organization.id, fixture.participant, `fixture_role_${fixture.class}`, fixture.since]);
    }
    await db.query(`INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, effective_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,'active',$6,$7,$7) ON CONFLICT DO NOTHING`,
    [id, workspaceId, fixture.participant, fixture.class, organization?.id ?? null, fixture.source, fixture.since]);
    if (organization) await db.query(`INSERT INTO membership_representations
      (id, membership_id, organization_id, participant_id, created_by, reason, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
    [`repr_fixture_${fixture.class}`, id, organization.id, fixture.participant, 'local-fixtures', 'Verified local source role.', fixture.since]);
  }
}
