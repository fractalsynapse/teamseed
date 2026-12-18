import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { compileSchema, schemaBundler } from '@fractalsynapse/treeseed/contracts';
import { tallyElectorate } from '../../packages/governance/src/voting-tally.ts';
import { render } from '../../docs/split-mockups/phase-3-screens.ts';
import { ballotCases, draftSteps, electorate, founder, foundingDrafts } from './founding-setup-fixture.mts';

const baseline = '03832ba31cbe849170e9903639b32a53a67717ae';
const patch = new URL('../fixtures/contracts/founding-setup-contract.patch', import.meta.url);
const digest = 'b89c9f68774082798c262cf18e86413d388d47a1d2ec61393338e6e46bdae727';

function reviewContracts() {
  const temporary = mkdtempSync(join(tmpdir(), 'teamseed-founding-review-'));
  try {
    mkdirSync(join(temporary, 'docs'));
    for (const name of ['sitemap', 'openapi', 'mcp']) {
      const path = `docs/${name}.yaml`;
      writeFileSync(join(temporary, path), execFileSync('git', ['show', `${baseline}:${path}`]));
    }
    const data = readFileSync(patch);
    assert.equal(createHash('sha256').update(data).digest('hex'), digest);
    const existingMcp = parse(readFileSync(join(temporary, 'docs/mcp.yaml'), 'utf8'));
    execFileSync('git', ['apply', '--check', '-'], { cwd: temporary, input: data });
    execFileSync('git', ['apply', '-'], { cwd: temporary, input: data });
    const candidate = (name) => parse(readFileSync(join(temporary, `docs/${name}.yaml`), 'utf8'));
    return { site: candidate('sitemap'), api: candidate('openapi'), mcp: candidate('mcp'), existingMcp };
  } finally { rmSync(temporary, { recursive: true, force: true }); }
}

const { site, api, mcp, existingMcp } = reviewContracts();
const bundle = schemaBundler(api.components);
const validate = (schema) => compileSchema(bundle(schema));
const model = (name) => validate({ $ref: `#/components/schemas/${name}` });
const setupPath = '/installation/setup';
const setupRead = api.paths[setupPath].get;
const setupClaim = api.paths[`${setupPath}/claim`].post;
const setupSave = api.paths[`${setupPath}/draft`].put;
const setupComplete = api.paths[`${setupPath}/complete`].post;
const setupInput = (operation) => validate(operation.requestBody.content['application/json'].schema);
const setupResult = (operation) => validate(operation.responses['200'].content['application/json'].schema);

test('the proposed setup route is a browser workflow with separate verified proof', () => {
  assert.equal(site.routes['founding-setup'].path, '/setup');
  assert.ok(site.address.allowedContinuationTargets.includes('founding-setup'));
  assert.deepEqual(mcp.tools, existingMcp.tools);
  assert.deepEqual(mcp.resources, existingMcp.resources);
  const operations = [setupRead, setupClaim, setupSave, setupComplete];
  for (const operation of operations) {
    assert.ok(site.routes['founding-setup'].operations.includes(operation.operationId));
    assert.ok(mcp.bindings.browserOnly.includes(operation.operationId));
    assert.equal(operation['x-policy'].actor, 'browser_context');
  }
  assert.deepEqual(setupRead.security, [{}, { SetupBrowserSession: [] }, { BrowserSession: [] }]);
  for (const mutation of operations.slice(1)) {
    assert.deepEqual(mutation.security, [{ SetupBrowserSession: [] }]);
    assert.deepEqual(mutation.parameters.map(({ $ref }) => $ref.split('/').at(-1)), ['IdempotencyKey', 'CsrfToken']);
  }
});

test('draft snapshots and founding confirmation conform through every editable step', () => {
  const claimInput = setupInput(setupClaim);
  assert.ok(claimInput({ credential: '0'.repeat(43) }));
  assert.ok(!claimInput({ credential: '0'.repeat(43), actorId: 'other-subject' }));
  const save = setupInput(setupSave);
  const saved = setupResult(setupSave);
  const snapshots = [...draftSteps, ...Object.values(foundingDrafts).map(draft => ({ nextStep: 'review', draft }))];
  for (const [index, { draft, nextStep }] of snapshots.entries()) {
    const revision = index + 1;
    assert.ok(save({ expectedRevision: revision, draft }));
    assert.ok(saved({ state: 'editing', accountLabel: `${founder.firstName} ${founder.lastName} · ${founder.email}`,
      csrfToken: 't'.repeat(43), savedAt: '2026-12-08T15:00:00Z', revision, nextStep, draft }));
  }
  assert.ok(!save({ expectedRevision: 0, draft: foundingDrafts.weighted }));
  const complete = setupInput(setupComplete);
  assert.ok(complete({ expectedRevision: 4, confirmRatified: true }));
  assert.ok(!complete({ expectedRevision: 4, confirmRatified: false }));
  assert.ok(!complete({ expectedRevision: 4, confirmRatified: true, draft: foundingDrafts.consent }));
});

test('unavailable and configured responses cannot carry another subject’s founding receipt', () => {
  const state = setupResult(setupRead);
  const signInPath = '/sign-in?provider=teamseed&continue=%2Fsetup';
  const record = (book, id) => ({ documentId: `doc_${id}`, versionId: `ver_${id}_1`, editionNumber: 1,
    path: `/work/knowledge/doc_${id}/versions/ver_${id}_1`, title: book.title, ratifiedOn: book.ratifiedOn,
    ratificationReference: book.ratificationReference });
  const receipt = { id: 'founding_riverbend', organizationName: foundingDrafts.weighted.organizationName, recordedAt: '2026-12-08T15:00:00Z',
    recordedById: 'founding_participant', recordedBy: 'Jordan Rivera', workspacePath: '/work',
    invitationPath: '/work/admin/memberships?view=invitations&new=1', bylaws: record(foundingDrafts.weighted.bylaws, 'riverbend_bylaws'),
    policy: record(foundingDrafts.weighted.policy.document, 'riverbend_voting_policy') };
  assert.ok(setupResult(setupComplete)(receipt));
  assert.ok(state({ state: 'sign_in', signInPath }));
  assert.ok(state({ state: 'claim', accountLabel: founder.email, csrfToken: 't'.repeat(43) }));
  assert.ok(state({ state: 'completed', receipt }));
  for (const response of [{ state: 'unavailable', signInPath }, { state: 'configured', workspacePath: '/work' }]) {
    assert.ok(state(response));
    assert.ok(!state({ ...response, receipt }));
    assert.ok(!state({ ...response, draft: foundingDrafts.weighted }));
  }
});

test('the same votes can produce different outcomes under the two founding rules', () => {
  const rulesSchema = model('VotingRules');
  const sampleSchema = model('SandboxVote');
  for (const [name, { policy }] of Object.entries(foundingDrafts)) {
    assert.ok(rulesSchema(policy.rules));
    for (const { title, votes, expected } of ballotCases) {
      assert.ok(votes.every(vote => sampleSchema(vote)));
      assert.equal(tallyElectorate(policy.rules, votes).outcome, expected[name], `${name}: ${title}`);
    }
  }
  const prepare = model('BallotPreparation');
  const initial = foundingDrafts.weighted;
  const preview = { proposalId: 'prop_riverbend_bylaws', candidateVersionId: 'ver_riverbend_bylaws_2',
    baseVersionId: 'ver_riverbend_bylaws_1', mode: 'binding', policy: { id: 'ver_riverbend_voting_policy_1',
      documentId: 'doc_riverbend_voting_policy', title: initial.policy.document.title, state: 'effective',
      rules: initial.policy.rules, path: '/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_voting_policy_1' },
    electorate: { status: 'projected', asOf: '2026-12-08T15:00:00Z', classes: Object.entries(electorate).map(([key, seats]) => ({
      class: key, eligibleSlots: seats.length, eligibleWeight: String(seats.length),
    })) } };
  assert.ok(prepare(preview), JSON.stringify(prepare.errors));
  const open = model('BallotInput');
  assert.equal(api.components.schemas.BallotInput.properties.mode, undefined);
  const input = { candidateVersionId: preview.candidateVersionId, policyVersionId: preview.policy.id,
    opensAt: '2026-12-10T15:00:00Z', closesAt: '2026-12-12T22:00:00Z', effectiveAtIfAdopted: '2026-12-15T14:00:00Z' };
  assert.ok(open(input), JSON.stringify(open.errors));
  assert.ok(!open({ ...input, mode: 'sandbox' }));
});

test('the fictional draft uses the same names and attested sources as the reference artwork', () => {
  assert.ok(render('claim').includes(founder.email));
  for (const [mode, { organizationName, chambers, bylaws, policy }] of Object.entries(foundingDrafts)) {
    const draft = render(`documents-${mode}`);
    const review = render('review');
    for (const book of [bylaws, policy.document]) {
      assert.ok(draft.includes(book.title) && review.includes(book.title));
      assert.ok(draft.includes(book.ratificationReference) && review.includes(book.ratificationReference));
    }
    assert.ok(review.includes(organizationName) && chambers.every(chamber => review.includes(chamber.name)));
  }
});
