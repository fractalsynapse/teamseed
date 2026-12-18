import { sql } from '../db.mts';

const keys = ['release_recovery', 'release_handoff', 'incident_escalation', 'support_response',
  'investment_reporting', 'supplier_checklist', 'quarterly_purchasing', 'supplier_documentation', 'access_review',
  'publication_corrections', 'supplier_notice', 'reporting_format', 'support_handoff', 'maintenance_notice', 'agent_access', 'oldest',
  'deployment_evidence', 'review_calendar', 'platform_availability', 'quarterly_maintenance', 'expense_review', 'supplier_contact',
  'capital_reporting', 'supplier_participation'];
const overviewValues = `
  ('release_recovery', 'Release recovery requirements', 'strategy', 2, false, '2026-12-02T17:00:00Z', NULL),
  ('release_handoff', 'Release review and handoff process', 'policy', 2, false, '2026-12-01T18:00:00Z', NULL),
  ('incident_escalation', 'Incident escalation and ownership', 'strategy', 2, true, '2026-12-01T17:00:00Z', '2026-12-03T17:00:00Z'),
  ('support_response', 'Customer support response targets', 'strategy', 3, true, '2026-11-30T17:00:00Z', '2026-12-04T17:00:00Z')`;
const proposalValues = (ballotArchive) => `
  ('investment_reporting', 'Investment reporting cadence', 'policy', 1, false, '2026-11-27T17:00:00Z', NULL),
  ('supplier_checklist', 'Supplier application checklist', 'guide', 1, false, '2026-11-26T17:00:00Z', NULL),
  ('quarterly_purchasing', 'Quarterly purchasing exception', 'policy', 1, true, '2026-11-27T17:00:00Z', '2026-11-28T17:00:00Z'),
  ('supplier_documentation', 'Supplier documentation requirements', 'strategy', 2, true, '2026-11-24T17:00:00Z', '2026-11-25T17:00:00Z'),
  ('access_review', 'Workspace access reviews', 'policy', 2, true, '2026-11-21T17:00:00Z', '2026-11-22T17:00:00Z'),
  ('publication_corrections', 'Published record corrections', 'policy', 1, true, '2026-11-19T17:00:00Z', '2026-11-20T17:00:00Z'),
  ('supplier_notice', 'Supplier notification standards', 'policy', 2, true, '2026-11-16T17:00:00Z', '2026-11-17T17:00:00Z'),
  ('reporting_format', 'Monthly operations reporting format', 'strategy', 2, true, '2026-11-13T17:00:00Z', '2026-11-14T17:00:00Z'),
  ('support_handoff', 'Support handoff hours', 'strategy', 3, true, '2026-11-10T17:00:00Z', '2026-11-11T17:00:00Z'),
  ('maintenance_notice', 'Maintenance notice period', 'policy', 2, true, '2026-11-07T17:00:00Z', '2026-11-08T17:00:00Z'),
  ('agent_access', 'Agent access review cadence', 'policy', 1, true, '2026-11-04T17:00:00Z', '2026-11-05T17:00:00Z'),
  ('oldest', '${ballotArchive ? 'Incident review timetable' : 'Technical records retention'}', 'policy',
    ${ballotArchive ? 2 : 1}, true, '2026-11-02T17:00:00Z', '2026-11-03T17:00:00Z')`;
const ballotArchiveValues = `
  ('deployment_evidence', 'Deployment verification evidence', 'guide', 1, true, '2026-10-29T17:00:00Z', '2026-10-30T17:00:00Z'),
  ('review_calendar', 'Review calendar', 'guide', 1, true, '2026-10-27T17:00:00Z', '2026-10-28T17:00:00Z'),
  ('platform_availability', 'Platform availability response policy', 'policy', 2, false, '2026-12-04T17:00:00Z', NULL),
  ('quarterly_maintenance', 'Quarterly maintenance schedule', 'guide', 2, false, '2026-12-04T18:00:00Z', NULL)`;
const decisionArchiveValues = `
  ('expense_review', 'Expense review process', 'policy', 2, true, '2026-10-26T17:00:00Z', '2026-10-27T17:00:00Z'),
  ('supplier_contact', 'Supplier points of contact', 'policy', 2, true, '2026-10-23T17:00:00Z', '2026-10-26T17:00:00Z')`;
const chamberValues = `
  ('capital_reporting', 'Capital use and reporting guidelines', 'policy', 1, true, '2026-12-02T17:00:00Z', '2026-12-03T17:00:00Z'),
  ('supplier_participation', 'Supplier participation guidelines', 'guide', 1, true, '2026-12-01T17:00:00Z', '2026-12-02T17:00:00Z')`;
const ids = (prefix) => keys.map((id) => `'${prefix}_overview_${id}'`).join(',');
export const overviewBallotDocument = 'doc_overview_supplier';
const overviewDocuments = `${ids('doc')},'${overviewBallotDocument}'`;
const overviewBallots = `SELECT id FROM ballots WHERE document_id IN (${overviewDocuments})`;
export const overviewProposalPath = (key) => `/work/governance/proposals/proposal_overview_${key}`;
export const overviewDecisionPath = (key) => `/work/governance/decisions/decision_overview_${key}`;
export const referenceBallotOpen = '2026-12-15T20:00:00.000Z';
export const referenceClose = '2026-12-15T22:00:00.000Z';

export function stageOverviewRecords({ proposals = false, ballotArchive = false, decisionArchive = false, chambers = false } = {}) {
  const values = [overviewValues];
  const archive = ballotArchive || decisionArchive;
  if (proposals || archive || chambers) values.push(proposalValues(archive));
  if (archive) values.push(ballotArchiveValues);
  if (decisionArchive) values.push(decisionArchiveValues);
  if (chambers) values.push(chamberValues);
  const fixture = `(VALUES ${values.join(',')}) AS fixture(id,title,type,edition,adopted,recorded,effective)`;
  sql(`BEGIN;
    INSERT INTO documents (id,workspace_id,document_type,title,visibility)
    SELECT '${overviewBallotDocument}',workspace_id,document_type,title,visibility
    FROM documents WHERE id='doc_supplier_onboarding';
    INSERT INTO document_editions (id,document_id,number,author_id,created_at,content)
    SELECT 'ver_overview_supplier_3','${overviewBallotDocument}',number,author_id,created_at,jsonb_set(content,'{measureTargets}','[]')
    FROM document_editions WHERE id='ver_supplier_onboarding_3';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT document_id,id,'baseline_overview_supplier',created_at
    FROM document_editions WHERE id='ver_overview_supplier_3'), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    INSERT INTO documents (id,workspace_id,document_type,title,visibility)
    SELECT 'doc_overview_'||fixture.id,source.workspace_id,fixture.type,fixture.title,'organization'
    FROM ${fixture} CROSS JOIN documents source WHERE source.id='doc_supplier_onboarding';
    INSERT INTO document_editions (id,document_id,number,parent_version_id,author_id,created_at,content,participant_visible)
    SELECT 'ver_overview_'||fixture.id||'_'||n,'doc_overview_'||fixture.id,n,
      CASE WHEN n>1 THEN 'ver_overview_'||fixture.id||'_'||(n-1) END,'employee-author',
      fixture.recorded::timestamptz-(fixture.edition-n+1)*interval '1 day',
      jsonb_build_object('title',fixture.title,'summary','Review the recorded requirements.',
        'bodyMarkdown','## Requirements'||chr(10)||chr(10)||'Record the next step and confirm who owns the response.',
        'links',CASE WHEN fixture.type='strategy' THEN source.content->'links' ELSE '[]'::jsonb END,'measureTargets','[]'::jsonb),
      fixture.id<>'supplier_checklist'
    FROM ${fixture} CROSS JOIN LATERAL generate_series(1,fixture.edition) n
    CROSS JOIN document_editions source WHERE source.id='ver_supplier_onboarding_3'
    ORDER BY fixture.id,n;
    INSERT INTO proposals (id,workspace_id,document_id,base_version_id,candidate_version_id,title,rationale,state,created_by,created_at,ballot_id,decision_id)
    SELECT 'proposal_overview_'||fixture.id,book.workspace_id,book.id,
      CASE WHEN fixture.edition>1 THEN 'ver_overview_'||fixture.id||'_'||(fixture.edition-1) END,
      'ver_overview_'||fixture.id||'_'||fixture.edition,fixture.title,'Record the steps and the person responsible.',
      CASE WHEN fixture.adopted THEN 'decided' WHEN fixture.id='supplier_checklist' THEN 'draft' ELSE 'deliberation' END,
      'employee-author',fixture.recorded::timestamptz-interval '4 days',
      CASE WHEN fixture.adopted THEN 'ballot_overview_'||fixture.id END,CASE WHEN fixture.adopted THEN 'decision_overview_'||fixture.id END
    FROM ${fixture} JOIN documents book ON book.id='doc_overview_'||fixture.id;
    INSERT INTO proposal_candidates (proposal_id,document_id,version_id,rationale,revision,actor_id,saved_at,discussion_opened_at)
    SELECT id,document_id,candidate_version_id,rationale,revision,created_by,created_at,CASE WHEN state<>'draft' THEN created_at END
    FROM proposals WHERE id IN (${ids('proposal')});
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT document_id,base_version_id,'baseline_'||id,created_at-interval '1 day'
    FROM proposals WHERE id IN (${ids('proposal')}) AND base_version_id IS NOT NULL), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    INSERT INTO ballots (id,document_id,proposal_id,candidate_version_id,policy_version_id,opens_at,closes_at,terminal_state,mode,created_at,created_by,decision_id)
    SELECT p.ballot_id,p.document_id,p.id,p.candidate_version_id,'ver_cooperative_voting_policy_1',
      p.created_at,fixture.recorded::timestamptz-interval '1 hour','finalized','binding',p.created_at,'governance-operator',p.decision_id
    FROM ${fixture} JOIN proposals p ON p.id='proposal_overview_'||fixture.id WHERE fixture.adopted;
    INSERT INTO governance_decisions (id,ballot_id,outcome,class_tallies,decided_at,decided_by,effective_at,adopted_version_id)
    SELECT p.decision_id,p.ballot_id,'adopted','[]',fixture.recorded::timestamptz,'governance-operator',fixture.effective::timestamptz,p.candidate_version_id
    FROM ${fixture} JOIN proposals p ON p.id='proposal_overview_'||fixture.id WHERE fixture.adopted;
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT p.document_id,d.adopted_version_id,d.id,d.effective_at
    FROM governance_decisions d JOIN proposals p ON p.decision_id=d.id WHERE d.id IN (${ids('decision')})), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    COMMIT;`);
}

// Avery gains other capacities after the electorate has already been frozen.
export function stageOverviewChambers() {
  sql(`BEGIN;
    INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,effective_at)
    SELECT 'mem_overview_'||class,workspace_id,'supplier-delegate',class,'active',source,now()
    FROM memberships WHERE id IN ('mem_fixture_employee','mem_fixture_investor');
    INSERT INTO verified_organization_roles (organization_id,participant_id,evidence_ref,verified_at,verified_source)
    SELECT organization_id,'supplier-delegate','governance_overview_fixture',now(),'platfolio'
    FROM memberships WHERE id='mem_fixture_customer' ON CONFLICT DO NOTHING;
    INSERT INTO membership_representations (id,membership_id,organization_id,participant_id,created_by,reason)
    SELECT 'rep_overview_customer',id,organization_id,'supplier-delegate','governance-operator','Governance overview fixture'
    FROM memberships WHERE id='mem_fixture_customer' ON CONFLICT DO NOTHING;
    COMMIT;`);
}

export function clearOverviewRecords() {
  sql(`BEGIN;
    DELETE FROM membership_representations WHERE id='rep_overview_customer';
    DELETE FROM verified_organization_roles WHERE evidence_ref='governance_overview_fixture' AND participant_id='supplier-delegate';
    DELETE FROM memberships WHERE id IN ('mem_overview_employee','mem_overview_investor');
    DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id IN (${overviewDocuments}));
    DELETE FROM work_events WHERE document_id IN (${overviewDocuments});
    DELETE FROM ballot_votes WHERE ballot_id IN (${overviewBallots});
    DELETE FROM ballot_participation WHERE ballot_id IN (${overviewBallots});
    DELETE FROM ballot_seats WHERE ballot_id IN (${overviewBallots});
    DELETE FROM governance_decisions WHERE ballot_id IN (${overviewBallots});
    DELETE FROM ballots WHERE document_id IN (${overviewDocuments});
    DELETE FROM proposal_candidates WHERE document_id IN (${overviewDocuments});
    DELETE FROM proposals WHERE document_id IN (${overviewDocuments});
    DELETE FROM effective_editions WHERE document_id IN (${overviewDocuments});
    DELETE FROM document_editions WHERE document_id IN (${overviewDocuments});
    DELETE FROM documents WHERE id IN (${overviewDocuments});
    COMMIT;`);
}
