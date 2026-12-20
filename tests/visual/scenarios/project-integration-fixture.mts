import { provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { sql } from '../db.mts';
import { foundingDrafts } from '../../acceptance/founding-setup-fixture.mts';

export const supplier = 'doc_supplier_onboarding';
export const goal = 'doc_improve_supplier_participation';
export const quality = 'doc_membership_application_quality';
export const intake = 'project_application_intake';
export const guide = 'project_supplier_guide';
export const dashboard = 'project_supplier_status';
export const reportedAt = '2026-12-29T13:15:00Z';
export const projectReport = 'update_intake_dec29';
export const projectAdoption = 'decision_' + supplier;
const reportActor = 'project_operations_reporting';
const origin = 'https://github.com/riverbend-example/';
const markdown = [
  'This project gives suppliers a clear application checklist and routes complete submissions to **a named reviewer**.',
  '### What it delivers',
  '- Check submissions for missing documents before review.\n- Assign complete applications to the Operations review queue.\n- Collect intake evidence for the [Supplier onboarding strategy](/work/knowledge/doc_supplier_onboarding).',
].join('\n\n');
const literal = value => "'" + String(value).replaceAll("'", "''") + "'";

const measures = [
  ['measure_supplier_review_duration',supplier,'Application review time','business days','Operations reporting','10','at_most','11','above_target'],
  ['measure_supplier_application_ack',supplier,'Application acknowledgement time','business days','Operations reporting','2','at_most','1','within_target'],
  ['measure_supplier_feedback_response',supplier,'Supplier feedback response rate','hours','Operations reporting'],
  ['measure_self_hosted_deployments','doc_team_self_hosted_deployment','Verified self-hosted deployments','%','Deployment verification','80','at_least','82','within_target'],
];

const version = id => `${id}_v${id === supplier ? 4 : id === quality ? 2 : 1}`;
const attributionRows = `
  ('${projectReport}','${supplier}','${version(supplier)}','Validation and reviewer routing shipped',
    'The intake form now checks for missing documents before assigning a reviewer. The first 12 complete applications were routed without manual triage.',
    '[{"type":"measure","id":"measure_supplier_review_duration"}]','${reportedAt}','${reportActor}','api','${intake}','Application intake automation'),
  ('update_dashboard_dec29','${supplier}','${version(supplier)}','Review status pilot started','The supplier dashboard now shows the review stage and point of contact for pilot applicants.',
    '[]','2026-12-29T13:00:00Z','${reportActor}','mcp','${dashboard}','Supplier status dashboard')`;
const book = (id, type, title, parent) => {
  const measureTargets = measures.filter(([, documentId, , , , target]) => documentId === id && target)
    .map(([measureId, , , , , target, comparison]) => ({ measureId, target, comparison }));
  const links = parent ? [{ relation:'serves_goal', target:{ type:'document', id:parent } }] : [];
  const content = literal(JSON.stringify({ title, summary:'Track the outcomes from supplier onboarding.', bodyMarkdown:'## Scope\nReview applications.', links, measureTargets,
    ...(type === 'goal' && { successCriterion: 'Increase verified supplier participation.' }) }));
  return `
    INSERT INTO documents (id,workspace_id,document_type,title,team_id,visibility)
      SELECT ${literal(id)},workspace_id,${literal(type)},${literal(title)},'team_operations','organization' FROM installation_workspace;
    INSERT INTO document_editions (id,document_id,number,created_at,content)
      VALUES (${literal(version(id))},${literal(id)},${id === supplier ? 4 : id === quality ? 2 : 1},'2026-12-18T17:00:00Z',${content});
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES (${literal(id)},${literal(version(id))},${literal('decision_' + id)},'2026-12-18T17:00:00Z')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  `;
};

function supplierAdoption(actorId) {
  const actor = literal(actorId);
  const policyContent = literal(JSON.stringify({ title:'Supplier onboarding voting policy', summary:'Voting policy at adoption',
    bodyMarkdown:'Voting rules', links:[], measureTargets:[], votingRules:foundingDrafts.weighted.policy.rules }));
  const proposal = 'proposal_supplier_adoption_visual';
  const ballot = 'ballot_supplier_adoption_visual';
  const policy = 'policy_supplier_adoption_visual';
  const candidate = version(supplier);
  return `
    INSERT INTO documents (id,workspace_id,document_type,title,visibility)
      SELECT '${policy}',workspace_id,'policy','Supplier onboarding voting policy','organization' FROM installation_workspace;
    INSERT INTO document_editions (id,document_id,number,created_at,content)
      VALUES ('${version(policy)}','${policy}',1,'2026-12-08T17:00:00Z',${policyContent});
    INSERT INTO proposals (id,workspace_id,document_id,candidate_version_id,title,rationale,state,created_by,ballot_id,decision_id)
      SELECT '${proposal}',workspace_id,'${supplier}','${candidate}','Supplier onboarding','Adopt the onboarding strategy',
        'decided',${actor},'${ballot}','${projectAdoption}' FROM installation_workspace;
    INSERT INTO proposal_candidates (proposal_id,document_id,version_id,rationale,revision,actor_id)
      VALUES ('${proposal}','${supplier}','${candidate}','Adopt the onboarding strategy',1,${actor});
    INSERT INTO ballots (id,document_id,proposal_id,candidate_version_id,policy_version_id,opens_at,closes_at,terminal_state,
      snapshot_recorded_at,mode,created_at,created_by,decision_id)
      VALUES ('${ballot}','${supplier}','${proposal}','${candidate}','${version(policy)}','2026-12-15T17:00:00Z',
        '2026-12-18T16:00:00Z','finalized','2026-12-15T17:00:00Z','binding','2026-12-15T17:00:00Z',${actor},'${projectAdoption}');
    INSERT INTO governance_decisions (id,ballot_id,outcome,class_tallies,decided_at,decided_by,effective_at,adopted_version_id)
      VALUES ('${projectAdoption}','${ballot}','adopted','[]','2026-12-18T16:00:00Z',${actor},'2026-12-18T17:00:00Z','${candidate}');
  `;
}

export async function stageProjectVisual() {
  const operator = await provisionNeutralOperator();
  const reader = await provisionNeutralParticipant({ firstName:'Jordan', lastName:'Rivera' });
  const profileReader = await provisionNeutralParticipant({ firstName:'Jordan', lastName:'Rivera' });
  const reporter = await provisionNeutralParticipant({ firstName:'Jordan', lastName:'Rivera', operator:true });
  const unrelated = await provisionNeutralParticipant({ firstName:'Jordan', lastName:'Rivera' });
  const grant = (person, suffix, scopes, team = null) => `
    INSERT INTO authority_grants (id,workspace_id,participant_id,team_id,capabilities,issued_by,reason)
      SELECT ${literal(person.participantId + suffix)},workspace_id,${literal(person.participantId)},${team ? literal(team) : 'NULL'},
      ARRAY[${scopes.map(literal).join(',')}],'audit-fixture','Disposable project visual audit' FROM installation_workspace;`;
  sql(`BEGIN;
    INSERT INTO tree_groups (id, workspace_id, stable_id, name, description)
      SELECT '0fcab35c-f6d8-4be6-81a7-cc7cf04fe250', workspace_id, 'team_operations', 'Operations', 'Coordinates workspace operations.'
      FROM installation_workspace ON CONFLICT (workspace_id, stable_id) DO NOTHING;
    ${grant(operator, '_projects', ['progress:manage','progress:update'], null)}
    ${grant(operator, '_operations', ['progress:read','decisions:read'], 'team_operations')}
    ${grant(reader, '_workspace', ['workspace:read','proposals:read','knowledge:read','knowledge:export'])}
    ${grant(reader, '_read', ['progress:read'], 'team_operations')}
    ${grant(profileReader, '_workspace', ['workspace:read','proposals:read','knowledge:read','knowledge:export','membership:admin'])}
    ${grant(profileReader, '_read', ['progress:read'], 'team_operations')}
    ${grant(reporter, '_report', ['progress:read','progress:update'], 'team_operations')}
    ${grant(unrelated, '_workspace', ['workspace:read','proposals:read','knowledge:read','knowledge:export'])}
    ${grant(unrelated, '_other', ['progress:read'], 'team_supplier_operations')}
    ${book(goal, 'goal', 'Improve supplier participation')}
    ${book(supplier, 'strategy', 'Supplier onboarding', goal)}
    ${book(quality, 'strategy', 'Membership application quality', goal)}
    ${book('doc_team_self_hosted_deployment', 'strategy', 'Guide teams through self-hosted deployment', goal)}
    ${supplierAdoption(operator.participantId)}
    INSERT INTO progress_projects (id,workspace_id,title,summary,tracker_url,team_id,overview_markdown)
      SELECT seed.id,workspace_id,seed.title,seed.summary,seed.tracker,'team_operations',seed.markdown FROM installation_workspace
      CROSS JOIN (VALUES
        ('${intake}','Application intake automation','Validate supplier applications and assign a reviewer when an application is complete.','${origin}supplier-intake',${literal(markdown)}),
        ('${guide}','Supplier guide refresh','Update the application checklist and explain the review process.','${origin}supplier-guide',NULL),
        ('${dashboard}','Supplier status dashboard','Give suppliers a place to check progress and find their point of contact.','${origin}supplier-status',NULL)
      ) seed(id,title,summary,tracker,markdown);
    INSERT INTO strategy_project_links (workspace_id,project_id,strategy_id,contribution,state,linked_at)
      SELECT workspace_id,seed.project_id,seed.strategy_id,seed.contribution,seed.state,seed.linked_at::timestamptz FROM installation_workspace
      CROSS JOIN (VALUES
        ('${intake}','${supplier}','Route complete applications to a named reviewer.','linked','2026-12-19T15:00:00Z'),
        ('${intake}','${quality}','Validate application material at intake.','linked','2026-12-20T15:00:00Z'),
        ('${guide}','${supplier}','Reduce rework by making the application checklist clear.','unlinked','2026-12-29T15:00:00Z'),
        ('${dashboard}','${supplier}','Show applicants their review status and point of contact.','linked','2026-12-21T15:00:00Z')
      ) seed(project_id,strategy_id,contribution,state,linked_at);
    ${measures.map(([id, documentId, title, unit, source, target, compare, value, result]) => `
      INSERT INTO strategy_measures (id,document_id,title,unit,reporting_source_label)
        VALUES ('${id}','${documentId}','${title}','${unit}','${source}');
      ${target ? `INSERT INTO strategy_observations (id,measure_id,document_id,strategy_version_id,value,target_at_observation,unit,
        observed_at,observed_at_utc,recorded_at,actor_id,evidence,target_comparison_at_observation,target_result_at_observation)
        VALUES ('obs_${id}','${id}','${documentId}','${version(documentId)}','${value}','${target}','${unit}',
          '2026-12-28T17:00:00Z','2026-12-28T17:00:00.000','2026-12-28T17:00:00Z','${reportActor}','[]','${compare}','${result}');` : ''}
    `).join('')}
    INSERT INTO progress_updates (id,document_id,version_id,title,note,evidence,recorded_at,actor_id,recorded_via,project_id,project_title) VALUES
      ('project_visual_report_summary','${supplier}','${version(supplier)}','December onboarding results','Review evidence.',
        '[]','2026-12-29T14:00:00Z','${reportActor}','api',NULL,NULL),
      ('project_visual_report_goal','${goal}','${version(goal)}','December supplier participation update','Review evidence.',
        '[]','2026-12-29T13:59:00Z','project_governance_reporting','mcp',NULL,NULL);
  COMMIT;`);
  return { operator, reader, 'profile-reader': profileReader, reporter, unrelated };
}

export function visualProjectState({ archive = 'none', link = 'base', overview = true, attributed = true, overviewReport = false } = {}) {
  const all = archive === 'all';
  const intakeState = all || archive === 'intake' ? 'archived' : 'active';
  const statuses = link === 'none' ? ['unlinked','unlinked','unlinked'] : link === 'linked' ? ['linked','linked','linked']
    : link === 'unlinked' ? ['unlinked','unlinked','linked'] : ['linked','unlinked','linked'];
  sql(`BEGIN;
    UPDATE progress_projects SET overview_markdown = ${overview ? literal(markdown) : 'NULL'}, revision = 1, state = '${intakeState}' WHERE id = '${intake}';
    UPDATE progress_projects SET state = '${all ? 'archived' : 'active'}' WHERE id IN ('${guide}','${dashboard}');
    UPDATE strategy_project_links SET state = CASE project_id WHEN '${intake}' THEN '${statuses[0]}'
      WHEN '${guide}' THEN '${statuses[1]}' ELSE '${statuses[2]}' END, revision = 1 WHERE strategy_id = '${supplier}';
    ${attributed ? `INSERT INTO progress_updates
      (id,document_id,version_id,title,note,evidence,recorded_at,actor_id,recorded_via,project_id,project_title)
      VALUES ${attributionRows} ON CONFLICT (id) DO NOTHING;`
      : `DELETE FROM progress_updates WHERE id IN ('${projectReport}', 'update_dashboard_dec29');`}
    UPDATE progress_updates SET document_id = '${overviewReport ? quality : supplier}',
      version_id = '${version(overviewReport ? quality : supplier)}' WHERE id = 'project_visual_report_summary';
    ${overviewReport ? "DELETE FROM progress_updates WHERE id = 'update_dashboard_dec29';" : ''}
  COMMIT;`);
}

export const projectReportingNames = {
  [reportActor]: { displayName:'Operations reporting' },
  project_governance_reporting: { displayName:'Governance reporting agent' },
};
