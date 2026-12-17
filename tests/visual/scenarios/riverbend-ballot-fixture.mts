import { chromium, expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { sql } from '../db.mts';
import { markExistingRead } from '../notice-count-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
import { ballotFixture, proposalFixture, sessionCommands } from './governance-fixture.mts';
import { renamedChamber, sample, stageRiverbendPolicy } from './riverbend-voting-policy-fixture.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const documentId = 'doc_delivery_schedule';
const baseId = 'ver_delivery_schedule_1';
const organization = 'org_riverbend_northline';
export const title = 'Delivery scheduling guide';
export const policyName = 'Cooperative voting policy · v2';
export const beforeOpening = '2026-12-11T19:00:00.000Z';
export const opening = '2026-12-12T14:00:00.000Z';
export const renameTime = '2026-12-13T14:00:00.000Z';
export const afterRename = '2026-12-14T14:00:00.000Z';
export const closing = '2026-12-16T22:00:00.000Z';
const holdingStart = '2026-12-07T14:00:00Z';
const base = JSON.stringify({ title, summary: 'Coordinate delivery scheduling.', bodyMarkdown: '## Schedule\nPublish a weekly delivery schedule.', links: [], measureTargets: [] });

export async function signInRiverbend(page, destination, person) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, person);
  await expect(page).toHaveURL(destination);
}

export async function openAndRenameRiverbendBallot(actor, ballotId) {
  // The first authorized read at opening freezes eligibility through the live API.
  const opened = await withReferenceTime(opening, () => actor.read('getBallot', { ballotId }));
  await renameRiverbendChamber(actor);
  return opened;
}

export async function renameRiverbendChamber(actor) {
  const params = { chamberId: 'chamber_delivery-partners' };
  const updated = await withReferenceTime(renameTime, () => actor.write('updateChamber', { name: renamedChamber, expectedRevision: 1 }, params, 200, 'PATCH'));
  expect(updated).toMatchObject({ class: 'delivery-partners', name: renamedChamber, revision: 2, updatedAt: renameTime });
  const chamber = await actor.read('getChamber', params);
  expect(chamber.chamber.name).toBe(renamedChamber);
}

export const stageRiverbendBallot = () => stageRiverbendGovernance(true);
export const stageRiverbendProposal = () => stageRiverbendGovernance(false);

async function stageRiverbendGovernance(scheduleBallot) {
  const operator = await provisionNeutralOperator();
  const representative = await provisionNeutralParticipant({ firstName: 'Maya', lastName: 'Ortiz' });
  const applicant = await provisionNeutralParticipant({ firstName: 'Robin', lastName: 'Shah' });
  stageRiverbendPolicy(operator, { rename: false });
  const capacities = sample.map(({ key, eligible }) => `('${key}', ${eligible})`).join(', ');
  sql(`BEGIN;
    UPDATE authority_grants SET capabilities = capabilities || ARRAY['proposals:draft', 'proposals:submit', 'proposals:review', 'ballots:read', 'ballots:manage', 'ballots:finalize', 'decisions:read']
      WHERE participant_id = '${operator.participantId}';
    INSERT INTO membership_organizations (id, workspace_id, name)
      SELECT '${organization}', workspace_id, 'Northline Logistics' FROM installation_workspace;
    INSERT INTO workspace_participants (id, workspace_id, display_name)
      SELECT 'riverbend_voter_' || seed.chamber || '_' || seat.number, workspace_id, 'Riverbend fixture voter'
      FROM installation_workspace CROSS JOIN (VALUES ${capacities}) seed(chamber, seats)
      CROSS JOIN LATERAL generate_series(1, seed.seats) seat(number)
      WHERE seed.chamber <> 'delivery-partners' OR seat.number <> 1;
    INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, admission_mode, effective_at)
      SELECT 'mem_riverbend_' || seed.chamber || '_' || seat.number, workspace_id,
        CASE WHEN lead THEN '${representative.participantId}' ELSE 'riverbend_voter_' || seed.chamber || '_' || seat.number END,
        seed.chamber, CASE WHEN lead THEN '${organization}' ELSE NULL END,
        'active', 'teamseed_invitation', 'administrator_review', '${holdingStart}'
      FROM installation_workspace CROSS JOIN (VALUES ${capacities}) seed(chamber, seats)
      CROSS JOIN LATERAL generate_series(1, seed.seats) seat(number)
      CROSS JOIN LATERAL (SELECT seed.chamber = 'delivery-partners' AND seat.number = 1 AS lead) representative;
    INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at)
      VALUES ('${organization}', '${representative.participantId}', 'managed-affiliation-key', '${holdingStart}');
    INSERT INTO managed_organization_affiliations (organization_id, participant_id, evidence_reference, verified_by, verified_at)
      VALUES ('${organization}', '${representative.participantId}', 'Riverbend audit verified affiliation', '${operator.participantId}', '${holdingStart}');
    INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason, created_at)
      VALUES ('rep_riverbend_northline', 'mem_riverbend_delivery-partners_1', '${organization}', '${representative.participantId}',
        '${operator.participantId}', 'Riverbend audit verified representative', '${holdingStart}');
    INSERT INTO documents (id, workspace_id, document_type, title, visibility)
      SELECT '${documentId}', workspace_id, 'guide', '${title}', 'organization' FROM installation_workspace;
    INSERT INTO document_editions (id, document_id, number, created_at, content)
      VALUES ('${baseId}', '${documentId}', 1, '${holdingStart}', '${base}');
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('${documentId}', '${baseId}', 'adopted_delivery_1', '${holdingStart}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  COMMIT;`);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: origin });
    await signInRiverbend(page, '/work/account', operator);
    const session = await sessionCommands(page);
    const draft = await proposalFixture(session, session, { documentId, title: 'Improve delivery scheduling',
      summary: 'Publish a weekly delivery schedule and confirm route updates.',
      bodyMarkdown: '## Schedule\nPublish the schedule on Monday.\n\n## Route changes\nConfirm updates with affected drivers.' });
    expect(draft.version.number).toBe(2);
    if (!scheduleBallot) return { ...draft, operator, representative, applicant };
    const ballot = await withReferenceTime(beforeOpening, () => ballotFixture(session, draft, closing, opening, closing));
    expect(ballot).toMatchObject({ mode: 'sandbox', state: 'scheduled', opensAt: opening, closesAt: closing });
    // The binding visual state uses legacy fixture promotion. Founding setup will exercise binding creation through its normal workflow.
    sql(`BEGIN;
      UPDATE ballots SET mode = 'binding' WHERE id = '${ballot.id}';
      ${markExistingRead(operator.participantId)}
      ${markExistingRead(representative.participantId)}
    COMMIT;`);
    return { ...draft, operator, representative, applicant, ballot: { ...ballot, mode: 'binding' } };
  } finally {
    await browser.close();
  }
}
