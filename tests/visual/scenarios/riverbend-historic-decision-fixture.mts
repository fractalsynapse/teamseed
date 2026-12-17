import { sql } from '../db.mts';
import { rules } from './riverbend-voting-policy-fixture.mts';

const literal = value => "'" + value.replaceAll("'", "''") + "'";

export function stageRiverbendHistoricDecision({ id, title, chamber, name, effectiveAt, operator }) {
  const document = `doc_${id}`;
  const version = `ver_${id}_2`;
  const policy = `policy_${id}`;
  const policyVersion = `ver_policy_${id}_1`;
  const proposal = `prop_${id}`;
  const ballot = `ballot_${id}`;
  const actor = literal(operator.participantId);
  const content = (title, additions = {}) => literal(JSON.stringify({
    title, summary: title, bodyMarkdown: title, links: [], measureTargets: [], ...additions,
  }));
  const votingRules = { ...rules, chambers: [{ ...rules.chambers[0], class: chamber }],
    aggregation: { ...rules.aggregation, classWeights: [{ class: chamber, weight: '1' }] } };
  const labels = literal(JSON.stringify([{ class: chamber, name }]));
  sql(`BEGIN;
    INSERT INTO documents (id,workspace_id,document_type,title,visibility)
      SELECT seed.id,workspace_id,seed.kind,seed.title,'organization' FROM installation_workspace
      CROSS JOIN (VALUES ('${document}','guide',${literal(title)}), ('${policy}','policy','Previous voting policy')) seed(id,kind,title);
    INSERT INTO document_editions (id,document_id,number,created_at,content,participant_visible) VALUES
      ('${version}','${document}',2,'${effectiveAt}'::timestamptz - interval '3 days',${content(title)},true),
      ('${policyVersion}','${policy}',1,'${effectiveAt}'::timestamptz - interval '5 days',${content('Previous voting policy', { votingRules })},true);
    INSERT INTO edition_evidence (version_id, chamber_labels) VALUES ('${policyVersion}', ${labels});
    INSERT INTO proposals (id,workspace_id,document_id,candidate_version_id,title,rationale,state,created_by,ballot_id,decision_id)
      SELECT '${proposal}',workspace_id,'${document}','${version}',${literal(title)},${literal(title)},'decided',${actor},'${ballot}','${id}' FROM installation_workspace;
    INSERT INTO proposal_candidates (proposal_id,document_id,version_id,rationale,revision,actor_id)
      VALUES ('${proposal}','${document}','${version}',${literal(title)},1,${actor});
    INSERT INTO ballots (id,document_id,proposal_id,candidate_version_id,policy_version_id,opens_at,closes_at,
      terminal_state,snapshot_recorded_at,mode,created_at,created_by,decision_id,chamber_labels)
      VALUES ('${ballot}','${document}','${proposal}','${version}','${policyVersion}',
        '${effectiveAt}'::timestamptz - interval '2 days','${effectiveAt}','finalized',
        '${effectiveAt}'::timestamptz - interval '2 days','binding',
        '${effectiveAt}'::timestamptz - interval '3 days',${actor},'${id}',${labels});
    INSERT INTO governance_decisions (id,ballot_id,outcome,class_tallies,decided_at,decided_by,effective_at,adopted_version_id)
      VALUES ('${id}','${ballot}','adopted','[]','${effectiveAt}',${actor},'${effectiveAt}','${version}');
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${document}','${version}','${id}','${effectiveAt}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  COMMIT;`);
  return { id, title, path: `/work/governance/decisions/${id}` };
}
