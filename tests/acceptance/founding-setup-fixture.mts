import assert from 'node:assert/strict';

export const founder = { firstName: 'Jordan', lastName: 'Rivera', email: 'jordan@riverbend.example' };

const organizationName = 'Riverbend Cooperative';
const chambers = [
  { class: 'growers', name: 'Growers', admissionMode: 'administrator_review' },
  { class: 'local-shops', name: 'Local shops', admissionMode: 'administrator_review' },
  { class: 'supporters', name: 'Supporters', admissionMode: 'recorded_governance_decision' },
];

function ratifiedDocument(title, summary, bodyMarkdown, item) {
  return { title, summary, bodyMarkdown, ratifiedOn: '2026-12-03', ratificationReference: `Founding assembly minutes · item ${item}` };
}

const bylaws = ratifiedDocument('Riverbend bylaws', 'How Riverbend is governed.',
  '## Membership\nThe cooperative admits members through its registered chambers.', 4);
const policy = ratifiedDocument('Riverbend voting policy', 'The initial rules for regular ballots.',
  '## Approval\nThe cooperative uses its saved chamber rules for regular ballots.', 5);

const approval = { basisPoints: 6000, comparison: 'at_least' };
const requiredChambers = chambers.filter(({ admissionMode }) => admissionMode === 'administrator_review');
const commonRules = {
  chambers: requiredChambers.map(({ class: key }) => ({
    class: key,
    weightBy: 'eligible_member',
    approval,
    quorum: { basisPoints: 5000, comparison: 'at_least' },
    quorumBy: 'eligible_slots',
    approvalDenominator: 'all_cast_weight',
  })),
  multiClass: 'one_slot_total',
  allowAbstention: true,
  tallyVisibility: 'members_after_finalization',
  effectiveTiming: 'scheduled_in_ballot',
};

export const draftSteps = [
  { nextStep: 'organization', draft: { chambers: [] } },
  { nextStep: 'chambers', draft: { organizationName, chambers: [] } },
  { nextStep: 'documents', draft: { organizationName, chambers } },
];

export const foundingDrafts = {
  weighted: {
    organizationName, chambers, bylaws,
    policy: { document: policy, rules: { ...commonRules, aggregation: {
      method: 'weighted_class_share', classWeights: [{ class: 'growers', weight: '0.60' }, { class: 'local-shops', weight: '0.40' }],
      approval, requireAllClassQuorums: true,
    } } },
  },
  consent: {
    organizationName, chambers, bylaws,
    policy: { document: policy, rules: { ...commonRules, aggregation: {
      method: 'chamber_consent', requiredClasses: requiredChambers.map(({ class: key }) => key),
    } } },
  },
};

export const electorate = {
  growers: ['grower-one', 'grower-two', 'grower-three'],
  'local-shops': ['shop-one', 'shop-two'],
};

function sample(chamber, approve, reject, abstain = 0) {
  const eligibleSlots = electorate[chamber].length;
  return { class: chamber, eligibleSlots, eligibleWeight: String(eligibleSlots), castSlots: approve + reject + abstain,
    approve: String(approve), reject: String(reject), abstain: String(abstain) };
}

export const ballotCases = [
  { title: 'all chambers approve', votes: [sample('growers', 3, 0), sample('local-shops', 2, 0)],
    expected: { weighted: 'adopted', consent: 'adopted' } },
  { title: 'weighted approval reaches exactly 60 percent', votes: [sample('growers', 3, 0), sample('local-shops', 0, 2)],
    expected: { weighted: 'adopted', consent: 'rejected' } },
  { title: 'a required chamber misses quorum', votes: [sample('growers', 3, 0), sample('local-shops', 0, 0)],
    expected: { weighted: 'no_quorum', consent: 'no_quorum' } },
  { title: 'the local shops hit quorum with one abstention', votes: [sample('growers', 3, 0), sample('local-shops', 0, 0, 1)],
    expected: { weighted: 'adopted', consent: 'rejected' } },
];

export function setupDocuments(legacy = foundingDrafts.weighted) {
  function wording({ ratifiedOn: _date, ratificationReference: _reference, ...document }) { return document; }
  return { ...legacy, bylaws: wording(legacy.bylaws), policy: { ...legacy.policy, document: wording(legacy.policy.document) } };
}

export function setupRatifications(saved, legacy = foundingDrafts.weighted) {
  function evidence(draftId, { ratifiedOn, ratificationReference }) { return { draftId, ratifiedOn, ratificationReference }; }
  return { bylaws: evidence(saved.documentDrafts.bylaws, legacy.bylaws), voting_policy: evidence(saved.documentDrafts.voting_policy, legacy.policy.document) };
}

export function setupCompletion(saved) {
  return { expectedRevision: saved.revision, bylawsDraftId: saved.documentDrafts.bylaws,
    votingPolicyDraftId: saved.documentDrafts.voting_policy, confirmRatified: true };
}

export function fractalSynapseCharter(body: string) {
  const lines = body.split('\n');
  const mission = lines.find(line => line.startsWith('> Fractal Synapse'));
  assert.ok(mission);
  const titles = ['Individual ownership', 'Environment and communities', 'Accessible AI'];
  const objectiveLines = lines.filter(line => /^[123]\. /.test(line)).slice(0, 3);
  assert.equal(objectiveLines.length, 3);
  return { bodyMarkdown: mission.slice(2), objectives: titles.map((title, index) => ({
    id: 'founding_objective_' + (index + 1), title,
    bodyMarkdown: objectiveLines[index].replace(/^\d+\. /, ''),
  })) };
}
