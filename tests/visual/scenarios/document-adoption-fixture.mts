import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';
import { clearReviewStrategies, stageReviewStrategies, supplierStrategyCopies } from './proposal-review-strategies.mts';

const copies = supplierStrategyCopies('visual_document', ['adopted']);
const { documentId, baseVersionId } = copies.adopted;
const priorVersionId = baseVersionId.replace(/_3$/, '_2');
const adoptionSchedule = { opensAt: '2026-12-04T14:00:00.000Z', closesAt: '2026-12-06T13:58:00.000Z', voteAt: '2026-12-04T15:20:00.000Z' };
export const adoptionEffectiveAt = '2026-12-06T14:00:00.000Z';

export async function adoptedStrategy(browser, author, operator, effectiveAt = adoptionEffectiveAt, verifyRollback = false) {
  const { effectiveVersion: base } = await author.read('getDocument', { documentId: 'doc_supplier_onboarding' });
  stageReviewStrategies({ version: { documentId: base.documentId }, base }, copies);
  sql(`BEGIN;
    INSERT INTO document_editions (id,document_id,number,author_id,created_at,content)
      SELECT '${priorVersionId}','${documentId}',2,author_id,created_at,jsonb_set(
        jsonb_set(content,'{measureTargets}','[]'),'{summary}',to_jsonb('Set the application review target at 20 business days.'::text))
      FROM document_editions WHERE id='ver_supplier_onboarding_2';
    UPDATE document_editions SET parent_version_id='${priorVersionId}',
      content=jsonb_set(content,'{summary}',to_jsonb('Set a 15-business-day target and give applicants a point of contact.'::text))
      WHERE id='${baseVersionId}';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${documentId}','${priorVersionId}','baseline_${priorVersionId}','2026-10-10T12:00:00Z')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
    COMMIT;`);
  const candidate = await proposalFixture(author, operator, {
    documentId, title: 'Supplier onboarding revision',
    summary: 'Update follow-up, escalation, and reporting, and shorten the review target to 10 business days.',
    bodyMarkdown: base.bodyMarkdown.replace('15 business days', '10 business days'),
    measureTargetChanges: [{ measureId: documentId + '_measure_supplier_review_duration', target: '10', comparison: 'at_most' }],
  });
  expect(candidate.version.number).toBe(4);
  const decision = await finalizeDocumentAdoption(browser, author, operator, candidate, effectiveAt, adoptionSchedule, verifyRollback);
  return { documentId, baseVersionId, priorVersionId, version: candidate.version, decision };
}

export async function finalizeDocumentAdoption(browser, author, operator, candidate, effectiveAt = adoptionEffectiveAt, schedule = adoptionSchedule, verifyRollback = false) {
  const { opensAt, closesAt, voteAt } = schedule;
  const ballot = await withReferenceTime(opensAt, () => ballotFixture(operator, candidate, closesAt, opensAt, effectiveAt));
  // Enable binding only for this copy in the disposable stack.
  sql(`UPDATE ballots SET mode='binding' WHERE id='${ballot.id}';`);
  for (const role of ['employee', 'customer', 'supplier', 'investor']) {
    const voter = role === 'employee' ? author : await session(browser, role);
    await withReferenceTime(voteAt, async () => {
      const { slots } = await voter.read('getBallot', { ballotId: ballot.id });
      const eligible = slots.find(({ state }) => state === 'eligible');
      expect(eligible).toBeTruthy();
      await voter.write('castVote', {
        candidateVersionId: candidate.version.id, participationId: eligible.id, choice: 'approve',
      }, { ballotId: ballot.id });
    });
  }
  const input = { candidateVersionId: candidate.version.id, policyVersionId: ballot.policyVersionId };
  const path = { ballotId: ballot.id };
  if (verifyRollback) {
    sql('ALTER TABLE edition_effective_evidence ADD CONSTRAINT test_reject_adoption CHECK (decision_id IS NULL) NOT VALID');
    try {
      await withReferenceTime(effectiveAt, () => operator.write('finalizeBallot', input, path, 503));
      expect(sql(`SELECT
        (SELECT count(*) FROM governance_decisions WHERE ballot_id = '${ballot.id}') +
        (SELECT count(*) FROM effective_editions WHERE version_id = '${candidate.version.id}')`)).toBe('0');
    } finally {
      sql('ALTER TABLE edition_effective_evidence DROP CONSTRAINT test_reject_adoption');
    }
  }
  const decision = await withReferenceTime(effectiveAt, () => operator.write('finalizeBallot', input, path));
  expect(decision).toMatchObject({ adoptedVersionId: candidate.version.id, effectiveAt, outcome: 'adopted' });
  return decision;
}

export function clearAdoptedStrategy() {
  clearReviewStrategies(copies);
}
