import { supplierFixture } from '../../../packages/knowledge/src/fixtures.ts';
import { sql } from '../db.mjs';

export const documentId = 'doc_riverbend_voting_policy';
export const versionId = 'ver_riverbend_policy_2';
export const exactPath = `/work/knowledge/${documentId}/versions/${versionId}`;
export const editorPath = `/work/knowledge/${documentId}/revise`;
export const renamedChamber = 'Logistics partners';
const fixtureChambers = [
  ['community', 'Community members', '0.35', 12],
  ['contributors', 'Contributors', '0.25', 8],
  ['delivery-partners', 'Delivery partners', '0.10', 2],
  ['food', 'Food producers', '0.20', 6],
  ['shops', 'Local shops', '0.10', 4],
];
export const labels = fixtureChambers.map(([key, name]) => ({ class: key, name }));
export const sample = fixtureChambers.map(([key, name, , eligible]) => ({ key, name, eligible }));
const baseline = supplierFixture().documents.votingPolicy.rules;
export const rules = { ...baseline,
  chambers: labels.map(({ class: chamber }) => ({ ...baseline.chambers[0], class: chamber })),
  aggregation: { method: 'weighted_class_share', classWeights: fixtureChambers.map(([key, , weight]) => ({ class: key, weight })),
    approval: { comparison: 'at_least', basisPoints: 6000 }, requireAllClassQuorums: true },
};
const adopted = '2026-12-07T15:00:00Z';
const renamedAt = '2026-12-08T14:00:00Z';
const title = 'Cooperative voting policy';
export function stageRiverbendPolicy(operator, { rename = true, policyRules = rules } = {}) {
  const content = JSON.stringify({ title, summary: 'Riverbend voting rules', links: [], measureTargets: [], votingRules: policyRules,
    bodyMarkdown: 'This policy defines participation and approval rules for each included chamber.' });
  sql(`BEGIN;
    UPDATE authority_grants SET capabilities = capabilities || ARRAY['policies:evaluate', 'knowledge:draft', 'chambers:read']
      WHERE participant_id = '${operator.participantId}';
    INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at)
      SELECT workspace_id, 'chamber_' || seed.key, seed.key, seed.name, 'teamseed_invitation', 'administrator_review', '${adopted}'
      FROM installation_workspace CROSS JOIN (VALUES ${labels.map(({ class: key, name }) => `('${key}', '${name}')`).join(', ')}) seed(key, name);
    INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
      SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM workspace_chambers;
    ${rename ? `UPDATE workspace_chambers SET name = '${renamedChamber}', revision = 2, updated_at = '${renamedAt}' WHERE class = 'delivery-partners';
    INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
      SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM workspace_chambers WHERE class = 'delivery-partners';` : ''}
    INSERT INTO governance_books (id, workspace_id, document_type, title, visibility)
      SELECT '${documentId}', workspace_id, 'policy', '${title}', 'organization' FROM installation_workspace;
    INSERT INTO governance_editions (id, document_id, number, created_at, content, chamber_labels)
      VALUES ('${versionId}', '${documentId}', 2, '${adopted}', '${content}', '${JSON.stringify(labels)}');
    INSERT INTO cooperative_voting_policies SELECT workspace_id, '${documentId}' FROM installation_workspace;
    INSERT INTO governance_adoptions VALUES ('${documentId}', '${versionId}', 'adopted_riverbend_policy_visual', '${adopted}');
  COMMIT;`);
}
