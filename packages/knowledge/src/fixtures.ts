import type { PoolClient } from 'pg';
import { readFileSync } from 'node:fs';
import { compareTarget, type TargetComparison } from '../../contracts/src/measure-target.ts';
import type { DocumentType, EditionContent } from './books.ts';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';

type SourceBook = { id: string; title: string; versionId: string };
export type SupplierFixture = {
  workspace: string;
  documents: {
    objective: SourceBook;
    goal: SourceBook;
    votingPolicy: SourceBook & { rules: NonNullable<EditionContent['votingRules']> };
    strategy: { id: string; title: string; governingEdition: { id: string; target: number } };
  };
  measure: { id: string; unit: string };
  extraStrategies: number;
};

export function supplierFixture(): SupplierFixture {
  return JSON.parse(readFileSync(new URL('../../../fixtures/supplier-onboarding.json', import.meta.url), 'utf8'));
}

export async function seedSupplierBooks(client: PoolClient, fixture: SupplierFixture) {
  const { objective, goal, strategy, votingPolicy } = fixture.documents;
  const strategyVersion = strategy.governingEdition;
  async function seed(book: { id: string; title: string; teamId?: string }, version: { id: string; number: number; effectiveAt: string; parentVersionId?: string },
    type: DocumentType, data: Omit<EditionContent, 'title' | 'measureTargets'> & { measureTargets?: EditionContent['measureTargets'] }) {
    const content: EditionContent = { title: book.title, measureTargets: [], ...data };
    const labels = content.votingRules && await chamberLabelsAt(client, fixture.workspace,
      content.votingRules.chambers.map(rule => rule.class), new Date(version.effectiveAt));
    await client.query(`
      INSERT INTO governance_books (id, workspace_id, document_type, title, team_id, visibility)
      VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING
    `, [book.id, fixture.workspace, type, book.title, book.teamId ?? null, book.teamId ? 'team' : 'organization']);
    await client.query(`
      INSERT INTO governance_editions (id, document_id, number, parent_version_id, author_id, created_at, content, chamber_labels)
      VALUES ($1, $2, $3, $4, 'employee-author', $5, $6, $7) ON CONFLICT (id) DO NOTHING
    `, [version.id, book.id, version.number, version.parentVersionId ?? null, version.effectiveAt, content, labels ? JSON.stringify(labels) : null]);
    await client.query(`
      INSERT INTO governance_adoptions (document_id, version_id, decision_id, effective_at)
      VALUES ($1, $2, $3, $4) ON CONFLICT (version_id) DO NOTHING
    `, [book.id, version.id, `decision_fixture_${version.id}`, version.effectiveAt]);
  }

  await seed(objective, { id: objective.versionId, number: 1, effectiveAt: '2026-09-01T12:00:00Z' }, 'objective', {
    summary: 'Make it easier for suppliers to participate in the cooperative.', links: [],
    bodyMarkdown: '## Objective\n\nMake the cooperative accessible to the suppliers who build and support its products.',
  });
  await seed(goal, { id: goal.versionId, number: 1, effectiveAt: '2026-10-01T12:00:00Z' }, 'goal', {
    summary: 'Improve supplier participation through a predictable onboarding experience.',
    successCriterion: 'Applicants receive a timely review and know who to contact during onboarding.',
    links: [{ relation: 'serves_objective', target: { type: 'document', id: objective.id, versionId: objective.versionId } }],
    bodyMarkdown: '## Goal\n\nIncrease the number of qualified suppliers that can complete onboarding.',
  });

  const acknowledgementId = 'measure_supplier_acknowledgement_duration';
  const feedbackId = 'measure_supplier_feedback_response';
  const priorVersionId = 'ver_supplier_onboarding_2';
  await seed(strategy, { id: priorVersionId, number: 2, effectiveAt: '2026-10-02T12:00:00Z' }, 'strategy', {
    summary: 'Review supplier applications and report completion.',
    links: [{ relation: 'serves_objective', target: { type: 'document', id: objective.id, versionId: objective.versionId } }],
    bodyMarkdown: '## Onboarding commitment\n\nReview complete supplier applications within 20 business days.',
    measureTargets: [{ measureId: fixture.measure.id, target: '20', comparison: 'at_most' }],
  });
  await seed(strategy, { id: strategyVersion.id, number: 3, parentVersionId: priorVersionId, effectiveAt: '2026-11-10T12:00:00Z' }, 'strategy', {
    summary: 'Define application review timing, communications, and evidence for onboarding.',
    links: [{ relation: 'serves_goal', target: { type: 'document', id: goal.id, versionId: goal.versionId } }],
    measureTargets: [
      { measureId: fixture.measure.id, target: String(strategyVersion.target), comparison: 'at_most' },
      { measureId: acknowledgementId, target: '2', comparison: 'at_most' },
    ],
    bodyMarkdown: [
      '## Scope\n\nThe member admission bylaw governs admission decisions.',
      `## Onboarding commitment\n\nReview complete supplier applications within ${strategyVersion.target} business days. Give each applicant a point of contact and make the next step clear.`,
      '## Weekly status email\n\nSend each applicant a status email every Friday until their application is decided.',
      '## Measurement and reporting\n\nReport the number of completed reviews each month.',
      '## Applicant contact\n\nApplicants can contact the onboarding team for help with a pending application.',
      '## Record handling\n\nKeep application materials with the review record and restrict access to authorized participants.',
    ].join('\n\n'),
  });
  await seedMeasure(client, strategy.id, {
    ...fixture.measure, title: 'Application review time', source: 'Operations reporting',
    instructions: 'Count business days from receipt of a complete supplier application to the review decision.',
  }, {
    versionId: strategyVersion.id, id: 'obs_supplier_review_duration_sample', value: '13', target: String(strategyVersion.target), comparison: 'at_most',
  });
  await seedMeasure(client, strategy.id, { id: acknowledgementId, title: 'Application acknowledgement time', unit: 'business days', source: 'Operations reporting' }, {
    versionId: strategyVersion.id, id: 'obs_supplier_acknowledgement_sample', value: '1', target: '2', comparison: 'at_most',
  });
  await seedMeasure(client, strategy.id, {
    id: feedbackId, title: 'Supplier feedback response rate', unit: '%', source: 'Operations reporting',
    instructions: 'Divide supplier feedback responses by requests for feedback in the same reporting period. Express the result as a percentage.',
  });

  const adoptedAt = '2026-11-01T12:00:00Z';
  const deployment = { id: 'doc_self_hosted_deployment', title: 'Guide teams through self-hosted deployment' };
  const deploymentVersion = 'ver_self_hosted_deployment_1';
  const deploymentMeasure = 'measure_verified_self_hosted_deployments';
  await seed(deployment, { id: deploymentVersion, number: 1, effectiveAt: adoptedAt }, 'strategy', {
    summary: 'Help teams complete and verify a self-hosted deployment.',
    bodyMarkdown: '## Deployment verification\n\nVerify at least 80% of self-hosted deployments.',
    links: [{ relation: 'serves_goal', target: { type: 'document', id: goal.id, versionId: goal.versionId } }],
    measureTargets: [{ measureId: deploymentMeasure, target: '80', comparison: 'at_least' }],
  });
  await seedMeasure(client, deployment.id, { id: deploymentMeasure, title: 'Verified self-hosted deployments', unit: '%', source: 'Deployment verification' }, {
    versionId: deploymentVersion, id: 'obs_self_hosted_deployments_sample', value: '82', target: '80', comparison: 'at_least',
  });

  await seed(votingPolicy, { id: votingPolicy.versionId, number: 1, effectiveAt: adoptedAt }, 'policy', {
    summary: 'Voting rules used by the local cooperative fixture.',
    links: [],
    bodyMarkdown: '## Scope\n\nThis policy governs voting in the local cooperative fixture.\n\n## Decision rule\n\nEach chamber contributes its weighted approval share. The policy defines participation, disclosure and effective timing.',
    votingRules: votingPolicy.rules,
  });
  await seed({ id: 'doc_public_benefit', title: 'Public benefit' }, { id: 'ver_public_benefit_1', number: 1, effectiveAt: adoptedAt }, 'objective', {
    summary: 'Promote computing that benefits its communities.', links: [],
    bodyMarkdown: '## Commitment\n\nChoose computing systems that serve their communities.',
  });
  await seed({ id: 'doc_restricted_objective', title: 'Restricted fixture objective', teamId: 'team_restricted' },
    { id: 'ver_restricted_objective_1', number: 1, effectiveAt: adoptedAt }, 'objective', {
      summary: 'An out-of-scope record for visibility acceptance.', links: [], bodyMarkdown: '## Restricted\n\nThis fixture belongs to another team.',
    });
  await seed({ id: 'doc_supplier_review_handoff', title: 'Supplier review handoff', teamId: 'team_operations' },
    { id: 'ver_supplier_review_handoff_1', number: 1, effectiveAt: adoptedAt }, 'guide', {
      summary: 'Operations assigns a reviewer and records a handoff when the supplier application is complete.', links: [],
      bodyMarkdown: '## Handoff procedure\n\nGive the next reviewer the current application and a summary of the outstanding questions.',
    });
  await seed({ id: 'doc_fractal_synapse_bylaws', title: 'Fractal Synapse bylaws' },
    { id: 'ver_fractal_synapse_bylaws_1', number: 1, effectiveAt: adoptedAt }, 'bylaw', {
      summary: 'Example membership and governance articles for the local sandbox.', links: [],
      bodyMarkdown: '## Membership\n\nMembership is held in one of the cooperative’s defined classes.\n\n## Governance\n\nMembers make decisions under the cooperative’s voting policy.',
    });

  for (let index = 1; index <= fixture.extraStrategies; index++) {
    const suffix = String(index).padStart(2, '0');
    await seed({ id: `doc_supplier_strategy_${suffix}`, title: `Supplier strategy ${suffix}` },
      { id: `ver_supplier_strategy_${suffix}_1`, number: 1, effectiveAt: adoptedAt }, 'strategy', {
        summary: 'Additional supplier planning fixture for large-shelf acceptance.',
        bodyMarkdown: '## Scope\n\nThis demonstration strategy supports supplier participation.',
        links: [{ relation: 'serves_goal', target: { type: 'document', id: goal.id, versionId: goal.versionId } }],
      });
  }
}

async function seedMeasure(client: PoolClient, documentId: string, measure: { id: string; title: string; unit: string; source: string; instructions?: string },
  report?: { id: string; versionId: string; value: string; target: string; comparison: TargetComparison }) {
  await client.query(`INSERT INTO strategy_measures (id, document_id, title, unit, reporting_source_label, measurement_instructions)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
  [measure.id, documentId, measure.title, measure.unit, measure.source, measure.instructions ?? null]);
  if (!report) return;
  // Use the exact seeded target. An existing workspace may still hold the legacy edition.
  await client.query(`INSERT INTO strategy_observations (id, measure_id, document_id, strategy_version_id, value, target_at_observation, unit,
    observed_at, observed_at_utc, recorded_at, actor_id, evidence, target_comparison_at_observation,
    target_result_at_observation, reporting_source_label_at_observation)
    SELECT $1,m.id,m.document_id,e.id,$2,$3,m.unit,'2026-11-27T15:00:00Z','2026-11-27T15:00:00.000',
      '2026-11-30T15:00:00Z','sandbox-drafter','[]', $4,$5,m.reporting_source_label
    FROM strategy_measures m JOIN governance_editions e ON e.document_id = m.document_id
    WHERE m.id = $6 AND e.id = $7 AND e.content -> 'measureTargets' @> jsonb_build_array(jsonb_build_object(
      'measureId', m.id, 'target', $3::text, 'comparison', $4::text))
    ON CONFLICT (id) DO NOTHING`, [report.id, report.value, report.target, report.comparison,
    compareTarget(report.value, report.target, report.comparison), measure.id, report.versionId]);
}
