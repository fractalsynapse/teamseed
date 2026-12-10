import { chromium, expect } from '@playwright/test';
import { sql } from '../db.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { tallyElectorate } from '../../../packages/governance/src/voting-tally.ts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';
import {
  clearOverviewRecords, overviewBallotDocument, overviewDecisionPath, overviewProposalPath, stageOverviewRecords,
} from './governance-overview-fixture.mts';

export const chamberCases = {
  employee: { actor: 'employee-author', role: 'employee', open: 'release_handoff', decision: 'incident_escalation',
    openTitle: 'Release review and handoff process · v2', decisionTitle: 'Incident escalation and ownership · v2',
    capacity: 'Employee at Fractal Synapse' },
  customer: { actor: 'customer-delegate', role: 'customer', open: 'release_recovery', decision: 'support_response',
    openTitle: 'Release recovery requirements · v2', decisionTitle: 'Customer support response targets · v3',
    capacity: 'Representing Northline Systems' },
  investor: { actor: 'investor-delegate', role: 'investor', open: 'investment_reporting', decision: 'capital_reporting',
    openTitle: 'Investment reporting cadence · v1', decisionTitle: 'Capital use and reporting guidelines · v1',
    capacity: 'Individual membership' },
  supplier: { actor: 'governance-operator', role: 'operator', decision: 'supplier_participation',
    openTitle: 'Supplier onboarding · v4', decisionTitle: 'Supplier participation guidelines · v1',
    capacity: 'Representing Northline Systems' },
};

export const chamberProfiles = {
  ...Object.fromEntries(Object.values(chamberCases).map(({ actor }) => [actor, { displayName: 'Avery Chen', teamIds: [] }])),
  'supplier-delegate': { teamIds: [] },
};

export function selectChamberActivity(chamber) {
  const { open, decision } = chamberCases[chamber];
  const shown = [open ? 'doc_overview_' + open : overviewBallotDocument, 'doc_overview_' + decision]
    .map(book => `'${book}'`).join(',');
  // Each artwork state has one current item and one recorded decision. Earlier test records stay team-only.
  sql(`UPDATE governance_books
    SET visibility=CASE WHEN id IN (${shown}) THEN 'organization' ELSE 'team' END,
      team_id=CASE WHEN id IN (${shown}) THEN NULL ELSE 'team_supplier_operations' END
    WHERE id IN (SELECT document_id FROM proposals WHERE state='deliberation' UNION SELECT document_id FROM ballots)
      AND id <> 'doc_cooperative_voting_policy';`);
}

async function openSupplierBallot() {
  const browser = await chromium.launch();
  try {
    const operator = await session(browser, 'operator');
    const author = await session(browser, 'employee');
    const draft = await proposalFixture(author, operator, { documentId: overviewBallotDocument });
    expect(draft.version.number).toBe(4);
    return await ballotFixture(operator, draft);
  } finally {
    await browser.close();
  }
}

export async function stageChamberDetail() {
  clearOverviewRecords();
  stageOverviewRecords({ chambers: true });
  const supplierBallot = await openSupplierBallot();
  const policyId = 'ver_cooperative_voting_policy_1';
  const rules = JSON.parse(sql(`SELECT content->'votingRules' FROM governance_editions WHERE id='${policyId}';`));
  const { outcome, classTallies } = tallyElectorate(rules, rules.chambers.map(chamber => ({
    class: chamber.class, eligibleSlots: 1, eligibleWeight: '1', castSlots: 1, approve: '1', reject: '0', abstain: '0',
  })));
  expect(outcome).toBe('adopted');
  const decisionIds = Object.values(chamberCases).map(({ decision }) => `'decision_overview_${decision}'`).join(',');
  // The isolated runner restores the roster and organization fixtures after these scenarios.
  sql(`BEGIN;
    UPDATE governance_decisions SET class_tallies='${JSON.stringify(classTallies)}'::jsonb WHERE id IN (${decisionIds});
    -- These historical records model finalized ballots with a snapshot from before chamber labels were stored.
    UPDATE ballots b SET snapshot_recorded_at = d.decided_at
      FROM governance_decisions d WHERE b.id = d.ballot_id AND d.id IN (${decisionIds});
    INSERT INTO verified_organization_roles (organization_id,participant_id,evidence_ref,verified_at,verified_source)
      VALUES ('org_fixture_supplier','governance-operator','parity_chamber_roster',now(),'platfolio'),
        ('org_fixture_supplier','customer-delegate','parity_chamber_customer',now(),'platfolio') ON CONFLICT DO NOTHING;
    UPDATE memberships SET organization_id='org_fixture_supplier' WHERE id='mem_fixture_customer';
    UPDATE membership_representations SET organization_id='org_fixture_supplier' WHERE membership_id='mem_fixture_customer';
    DELETE FROM membership_representations WHERE membership_id='mem_fixture_investor';
    UPDATE memberships SET organization_id=NULL WHERE id='mem_fixture_investor';
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason)
      VALUES ('parity_chamber_roster_operator','mem_fixture_supplier','org_fixture_supplier','governance-operator','governance-operator','Review the admitted member roster.');
    INSERT INTO membership_organizations (id,workspace_id,name)
      SELECT 'parity_chamber_roster_org',workspace_id,'Harbor Relay' FROM memberships WHERE id='mem_fixture_supplier';
    INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,organization_id,effective_at)
      SELECT 'parity_chamber_roster_person',workspace_id,'supplier-delegate','supplier','active','platfolio','parity_chamber_roster_org',now()
      FROM memberships WHERE id='mem_fixture_supplier';
    COMMIT;`);
  for (const { actor } of Object.values(chamberCases)) {
    showThreeUnread(actor, 'doc_cooperative_voting_policy', policyId);
  }
  return Object.fromEntries(Object.entries(chamberCases).map(([chamber, item]) => [chamber, {
    ...item, openPath: item.open ? overviewProposalPath(item.open) : supplierBallot.path,
    decisionPath: overviewDecisionPath(item.decision),
  }]));
}
