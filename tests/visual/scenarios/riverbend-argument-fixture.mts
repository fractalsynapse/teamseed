import { expect } from '@playwright/test';
import { sql } from '../db.mts';
import { markExistingRead } from '../notice-count-fixture.mts';
import { visualEnvironment } from '../session.mts';
import { sessionCommands } from './governance-fixture.mts';
import { renameRiverbendChamber, signInRiverbend, stageRiverbendProposal } from './riverbend-ballot-fixture.mts';

export const oldChamber = 'Delivery partners';
export const argumentTitle = 'Delivery windows need local flexibility';
export const argumentWording = 'Include routes that serve two markets on the same day.';
export const restrictionReason = 'Remove this argument from the member discussion while the proposed route details are verified.';
const postedAt = '2026-12-12T16:30:00.000Z';

export async function riverbendSession(browser, person) {
  const page = await browser.newPage({ baseURL: visualEnvironment().origin });
  page.setDefaultTimeout(10_000);
  await signInRiverbend(page, '/work/account', person);
  return sessionCommands(page);
}

export async function stageRiverbendArgument(browser, { revisionId } = {}) {
  const { proposal, version: candidate, operator, representative, applicant } = await stageRiverbendProposal();
  sql(`UPDATE authority_grants SET capabilities = capabilities || ARRAY['arguments:read', 'arguments:moderate']
    WHERE participant_id = '${operator.participantId}';`);
  const moderator = await riverbendSession(browser, operator);
  const member = await riverbendSession(browser, representative);
  const posted = await member.write('postArgument', { position: 'oppose', title: argumentTitle, bodyMarkdown: argumentWording,
    candidateVersionId: candidate.id, evidence: [] }, { proposalId: proposal.id }, 201);
  expect(posted).toMatchObject({ authorLabel: 'Maya Ortiz', authorClass: 'delivery-partners', authorChamberName: oldChamber, revision: 1 });
  const argumentRevisionId = revisionId ?? posted.argumentRevisionId;
  sql(`BEGIN;
    UPDATE proposal_arguments SET created_at = '${postedAt}' WHERE id = '${posted.id}';
    UPDATE proposal_argument_revisions SET id = '${argumentRevisionId}', created_at = '${postedAt}' WHERE id = '${posted.argumentRevisionId}';
    ${markExistingRead(operator.participantId)}
    ${markExistingRead(representative.participantId)}
  COMMIT;`);
  await renameRiverbendChamber(moderator);
  const params = { proposalId: proposal.id, argumentId: posted.id };
  const revision = { argumentRevisionId };
  const { argument } = await member.read('getArgument', params, new URLSearchParams(revision));
  expect(argument).toMatchObject({ ...posted, ...revision, path: expect.any(String), createdAt: postedAt, revisedAt: postedAt });
  return { proposal, candidate, argument, params, revision, operator, representative, applicant, moderator, member };
}
