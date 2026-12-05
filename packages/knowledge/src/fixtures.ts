import type { PoolClient } from 'pg';
import type { DocumentType, EditionContent } from './books.ts';

type SourceBook = { id: string; title: string; versionId: string };
export type SupplierFixture = {
  workspace: string;
  documents: {
    objective: SourceBook;
    goal: SourceBook;
    strategy: { id: string; title: string; governingEdition: { id: string; target: number } };
  };
  measure: { id: string };
};

export async function seedSupplierBooks(client: PoolClient, fixture: SupplierFixture) {
  const { objective, goal, strategy } = fixture.documents;
  const strategyVersion = strategy.governingEdition;

  async function seed(book: { id: string; title: string }, version: { id: string; number: number; effectiveAt: string; parentVersionId?: string },
    type: DocumentType, data: Omit<EditionContent, 'title' | 'measureTargets'> & { measureTargets?: EditionContent['measureTargets'] }) {
    const content: EditionContent = { title: book.title, measureTargets: [], ...data };
    await client.query(`
      INSERT INTO governance_books (id, workspace_id, document_type, title, visibility)
      VALUES ($1, $2, $3, $4, 'organization') ON CONFLICT (id) DO NOTHING
    `, [book.id, fixture.workspace, type, book.title]);
    await client.query(`
      INSERT INTO governance_editions (id, document_id, number, parent_version_id, author_id, created_at, content)
      VALUES ($1, $2, $3, $4, 'employee-author', $5, $6) ON CONFLICT (id) DO NOTHING
    `, [version.id, book.id, version.number, version.parentVersionId ?? null, version.effectiveAt, content]);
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

  const priorVersionId = 'ver_supplier_onboarding_2';
  await seed(strategy, { id: priorVersionId, number: 2, effectiveAt: '2026-10-02T12:00:00Z' }, 'strategy', {
    summary: 'Review supplier applications and report completion.',
    links: [{ relation: 'serves_objective', target: { type: 'document', id: objective.id, versionId: objective.versionId } }],
    bodyMarkdown: '## Onboarding commitment\n\nReview complete supplier applications within 20 business days.',
    measureTargets: [{ measureId: fixture.measure.id, target: '20' }],
  });
  await seed(strategy, { id: strategyVersion.id, number: 3, parentVersionId: priorVersionId, effectiveAt: '2026-11-10T12:00:00Z' }, 'strategy', {
    summary: 'Define application review timing, communications, and evidence for onboarding.',
    links: [{ relation: 'serves_goal', target: { type: 'document', id: goal.id, versionId: goal.versionId } }],
    measureTargets: [{ measureId: fixture.measure.id, target: String(strategyVersion.target) }],
    bodyMarkdown: [
      '## Scope\n\nThe member admission bylaw governs admission decisions.',
      `## Onboarding commitment\n\nReview complete supplier applications within ${strategyVersion.target} business days. Give each applicant a point of contact and make the next step clear.`,
      '## Weekly status email\n\nSend each applicant a status email every Friday until their application is decided.',
      '## Measurement and reporting\n\nReport the number of completed reviews each month.',
      '## Applicant contact\n\nApplicants can contact the onboarding team for help with a pending application.',
      '## Record handling\n\nKeep application materials with the review record and restrict access to authorized participants.',
    ].join('\n\n'),
  });
}
