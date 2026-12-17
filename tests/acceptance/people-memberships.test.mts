import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect, type APIResponse, type Browser, type BrowserContext } from '@playwright/test';
import { csrfForRequest } from '../../packages/access/src/browser-sessions.ts';
import { sitePath } from '../../packages/ui/src/site/routes.ts';
import { compareImages } from '../visual/images.mts';
import { sql } from '../visual/db.mts';
import { markExistingRead } from '../visual/notice-count-fixture.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { visualEnvironment } from '../visual/session.mts';
import { foundingAuditStack } from './founding-test-identity.mts';
import { founder } from './founding-setup-fixture.mts';
import { prepare, read as browserRead, write as browserWrite } from './founding-governance.mts';
import { sandboxMcpClient } from './live-clients.ts';
import { provisionNeutralMcpToken } from './neutral-fixture.ts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const api = origin + '/api/v1';
const acting = 'reviewed-people-memberships';
const reviewedAdmissionTime = '2026-12-10T14:42:00Z';
const prefix = '/admin/membership-subjects';
const directory = sitePath('admin-memberships');
const chamberId = (key: string) => 'chamber_' + key;
const book = '## Article I. Purpose\nThe cooperative operates shared infrastructure.\n\n## Article II. Membership\n\n'
  + '### 2.1 Eligibility\nAdmit members under the rules of their chamber.\n\n### 2.2 Applications\nRecord acceptance before admission.\n\n'
  + '### 2.3 Grower membership\nThe Membership committee reviews eligibility.\n\n'
  + '### 2.4 Local shop membership\nThe Membership committee reviews eligibility and acceptance.\n\n'
  + '### 2.5 Records\nKeep the approval reference.\n\n### 2.6 Founding admissions\nThe Membership committee may record a founding decision for the first member.';

async function json(response: Promise<APIResponse>, expected = 200) {
  const reply = await response;
  const body = await reply.text();
  assert.equal(reply.status(), expected, body);
  return JSON.parse(body);
}

async function csrf(context: BrowserContext) {
  const cookie = (await context.cookies()).map(row => row.name + '=' + row.value).join('; ');
  return csrfForRequest(new Request(origin!, { headers: { Cookie: cookie } })) ?? '';
}

type DisplayProof = { state: string; role: string; path: string; viewport: string; interaction: string;
  matches: boolean; changed: number; captureDigest: string; reference: string };
const pageStates = {
  workspace: ['founder-home', 'member-home'],
  'admin-memberships': ['people-first', 'people-directory'],
  'admin-membership-subject': ['person-detail', 'first-admission', 'existing-admission'],
  'admin-chamber': ['first-admission-authority'],
  'admin-member': ['admission-recorded', 'end-membership', 'end-representation'],
};
const onlyPage = process.env.TEAMSEED_PEOPLE_VISUAL_PAGE as keyof typeof pageStates | undefined;
const selectedStates = onlyPage ? pageStates[onlyPage] : Object.values(pageStates).flat();
if (!selectedStates) throw new Error('Select an indexed People & memberships page.');
const values = [[1440, 868, ''], [390, 854, '-mobile']] as const;

test('People & memberships roles, writes, and all approved desktop and mobile PNGs', {
  skip: process.env.TEAMSEED_ACCEPTANCE_PROJECT === undefined, timeout: 220000,
}, async () => {
  const { root } = visualEnvironment();
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const proof: DisplayProof[] = [];
  await mkdir(root + '/people-memberships', { recursive: true });
  const captureRoot = root + '/people-memberships/';
  const options = { locale: 'en-US', timezoneId: 'America/New_York', deviceScaleFactor: 1 } as const;
  const operator = await browser.newContext(options);
  const page = await operator.newPage();
  const adminRead = (route: string, expected = 200) => json(operator.request.get(api + route), expected);
  const write = async (route: string, data: object, expected: number, method = 'POST', key = randomUUID(), token?: string) =>
    json(operator.request.fetch(api + route, { method, data, headers: { Origin: origin!, 'Idempotency-Key': key, 'X-CSRF-Token': token ?? await csrf(operator) } }), expected);

  async function capture(state: string, path: string, heading: string, interaction: string,
    check?: (page: typeof page) => Promise<void>, context = operator, role = 'Founding administrator') {
    if (!selectedStates.includes(state)) return;
    const view = await context.newPage();
    try {
      for (const [width, height, suffix] of values) {
        await view.setViewportSize({ width, height });
        await view.goto(origin + path);
        await expect(view.getByRole('heading', { name: heading, exact: true, level: 1 })).toBeVisible();
        await check?.(view);
        await view.mouse.move(0, 0);
        await view.evaluate(async () => {
          if (document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea, select')) {
            document.activeElement.blur();
          }
          await document.fonts.ready;
        });
        assert.equal(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, state + suffix);
        const reference = `docs/people-memberships-mockups/${state}${suffix}.png`;
        const capture = captureRoot + state + suffix + '.png';
        if (process.env.TEAMSEED_PEOPLE_VISUAL_PAGE) {
          const layout = await view.locator('#main, #main h1, #main h2, #main p, #main section, .cooperative-brand, .work-utilities, .work-utilities a, .work-nav a').evaluateAll(nodes =>
            nodes.map(node => {
              const { x, y, width, height } = node.getBoundingClientRect();
              const css = getComputedStyle(node);
              return { label: node.textContent?.trim().slice(0, 62), x, y, width, height, fontSize: css.fontSize, fontWeight: css.fontWeight };
            }).filter(node => node.width));
          await writeFile(captureRoot + state + suffix + '.layout.json', JSON.stringify(layout, null, 2) + '\n');
        }
        await view.screenshot({ path: capture, fullPage: true, animations: 'disabled' });
        const { matches, changed, captureDigest } = await compareImages(reference, capture, captureRoot + state + suffix + '.diff.png');
        proof.push({ state, role, path, viewport: `${width}×${height}`, interaction, matches, changed, captureDigest, reference });
      }
    } finally { await view.close(); }
  }

  async function seedAccount(browser: Browser, displayName: string, id: string, signIn = false) {
    const [firstName, lastName] = displayName.split(' ');
    const user = await provider.addUser('teamseed', { firstName, lastName, nickname: acting });
    const subject = user.path.split('/').at(-1)!;
    assert.match(subject, /^[a-zA-Z0-9_-]+$/);
    sql(`INSERT INTO workspace_participants (id,workspace_id,display_name)
      SELECT '${id}',workspace_id,'${displayName}' FROM installation_founding;
      INSERT INTO participant_identities (id,participant_id,provider,issuer,subject,linked_at)
      VALUES ('identity_${id}','${id}','teamseed','${process.env.TEAMSEED_ACCEPTANCE_ISSUER}','${subject}',now());
      INSERT INTO bundled_verified_addresses (identity_id,workspace_id,email,verified_at)
      SELECT 'identity_${id}',workspace_id,'${user.email}',now() FROM installation_founding;`);
    if (!signIn) return;
    const context = await browser.newContext(options);
    const first = await context.newPage();
    await first.goto(origin + '/sign-in?provider=teamseed');
    await provider.signIntoProvider(first, user);
    await expect.poll(async () => (await context.request.get(api + '/me')).status()).toBe(200);
    await first.close();
    return context;
  }

  try {
    const user = await provider.addUser('teamseed', { ...founder, nickname: acting });
    await page.goto(origin + '/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, user);
    await page.getByLabel('Setup credential').fill(foundingAuditStack('exec', '-T', 'app', 'npm', 'run', '--silent', 'setup:credential'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByLabel('Cooperative name')).toBeVisible();
    const setup = '/installation/setup';
    const claimed = await adminRead(setup);
    let saved = claimed;
    async function save(draft: object, extra: object = {}) {
      saved = await write(setup + '/draft', { expectedRevision: saved.revision, draft, ...extra }, 200, 'PUT', undefined, saved.csrfToken);
    }
    await save({ organizationName: 'Riverbend Cooperative', purposeAndObjectives: {
      bodyMarkdown: 'Operate shared infrastructure for members.', objectives: [],
    }, chambers: [] });
    const imported = await write(setup + '/bylaws/import-preview', { expectedRevision: saved.revision, title: 'Bylaws', bodyMarkdown: book },
      200, 'POST', undefined, saved.csrfToken);
    await save({ ...saved.draft, bylaws: imported.candidate });
    const chamberNames = [['growers', 'Growers'], ['local-shops', 'Local shops'], ['delivery-partners', 'Delivery partners'], ['outside', 'External support']];
    const citationId = imported.candidate.sections[0].id;
    const chambers = chamberNames.map(([key, name]) => ({ class: key, name, bylawSections: imported.candidate.sections.map(item =>
      ({ sectionId: item.id, bylawsDraftId: saved.documentDrafts.bylaws })) }));
    assert.ok(citationId);
    await save({ ...saved.draft, chambers });
    const approval = { basisPoints: 6000, comparison: 'at_least' };
    const rules = { method: 'weighted_class_share', chambers: chambers.map(chamber => ({ class: chamber.class,
      participation: chamber.class === 'outside' ? 'excluded' : 'included', relativeWeight: '1',
      weightBy: 'eligible_member', approval, quorum: { basisPoints: 5000, comparison: 'at_least' }, quorumBy: 'eligible_slots',
      approvalDenominator: 'all_cast_weight' })), approval, requireAllClassQuorums: false, multiClass: 'one_slot_total',
      allowAbstention: true, tallyVisibility: 'members_after_finalization', effectiveTiming: 'scheduled_in_ballot' };
    await save(saved.draft, { votingConfiguration: { base: { configurationId: null, chamberRegistrySha256: saved.chamberRegistrySha256 }, configuration: rules } });
    assert.ok(saved.votingConfiguration.rules, JSON.stringify(saved.votingConfiguration.missingFields));
    const date = '2026-12-10';
    await save(saved.draft, { ratifications: { bylaws: { draftId: saved.documentDrafts.bylaws, ratifiedOn: date, ratificationReference: 'Riverbend founding minutes, item 2' } },
      configurationApproval: { configurationId: saved.votingConfiguration.id, approvedOn: date, approvalReference: 'Riverbend founding minutes, item 3' } });
    const completion = { expectedRevision: saved.revision, purposeAndObjectivesSha256: saved.purposeAndObjectivesSha256,
      bylawsDraftId: saved.documentDrafts.bylaws, chamberRegistrySha256: saved.chamberRegistrySha256,
      votingConfigurationId: saved.votingConfiguration.id, confirmRatified: true };
    await withReferenceTime('2026-12-10T14:00:00Z', () => write(setup + '/complete', completion, 200, 'POST', undefined, saved.csrfToken));
    await page.goto(origin + '/setup');
    const { receipt } = await adminRead(setup);
    await expect(page.getByRole('link', { name: 'Manage people & memberships' })).toHaveAttribute('href', directory);
    const identity = await adminRead('/me');
    assert.match(identity.participantId, /^[A-Za-z0-9_-]+$/);
    const founderPath = prefix + '/individual/' + identity.participantId;
    const founderSite = sitePath('admin-membership-subject', { holderKind: 'individual', holderId: identity.participantId });
    const growerPath = '/admin/chambers/' + chamberId('growers');
    const direct = '/admin/memberships/admit-existing';
    const bylaw = (number: string) => ({ documentId: receipt.bylaws.documentId, versionId: receipt.bylaws.versionId,
      sectionId: decodeURIComponent(receipt.recordedInputs.chambers[0].sections.find(item => item.sectionId ===
        imported.candidate.sections.find(section => section.displayNumber === number)?.id).path.split('#')[1]) });
    const configure = async (key: string, section: string, requiresDecision = false, first = false) => {
      const path = '/admin/chambers/' + chamberId(key);
      const row = await adminRead(path);
      return write(path, { expectedRevision: row.revision, admission: { kind: 'human_review', bylaw: bylaw(section),
        authorityLabel: 'Membership committee', reviewerIds: [identity.participantId], requiresDecision,
        ...(first && { firstAdmissionBylaw: bylaw('2.6') }) } }, 200, 'PATCH');
    };

    const grower = await withReferenceTime('2026-12-10T14:30:00Z', () => configure('growers', '2.3', true, true));
    const local = await configure('local-shops', '2.4');
    const delivery = await configure('delivery-partners', '2.4');
    assert.equal(grower.admission.bylaw.editionNumber, 1);
    assert.equal(grower.admission.firstAdmissionBylaw.editionNumber, 1);

    await capture('founder-home', '/work', 'Home', 'First admission appears without an empty group area', async view => {
      await expect(view.getByRole('link', { name: 'People & memberships' })).toHaveAttribute('href', directory);
      await expect(view.getByText('Your working groups')).toHaveCount(0);
    });
    await capture('people-first', directory, 'People & memberships', 'Open the verified founder admission, invitations or chamber settings', async view => {
      await expect(view.getByRole('link', { name: 'Review first admission' })).toHaveAttribute('href', founderSite + '?view=admit');
      await expect(view.getByRole('link', { name: 'Invite someone' })).toHaveAttribute('href', /view=invitations/);
      await expect(view.getByRole('link', { name: 'Chamber settings' })).toBeVisible();
    });
    const firstAuthority = sitePath('admin-chamber', { chamberId: chamberId('growers') });
    await page.goto(origin + firstAuthority);
    await expect(page.getByRole('link', { name: 'Manage admissions' })).toHaveAttribute('href', firstAuthority + '?view=admissions');
    await capture('first-admission-authority', firstAuthority + '?view=admissions', 'Growers', 'Read the exact in-force founding bylaw and chamber revision', async view => {
      await expect(view.getByText('Jordan Rivera · Membership administrator', { exact: true })).toBeVisible();
      const changeSection = view.getByText('Change bylaw section', { exact: true });
      await changeSection.click();
      await expect(view.getByRole('link', { name: 'Read first-admission section' })).toHaveAttribute('href', /#/);
      await expect(view.getByLabel('First-admission bylaw (optional)')).toHaveValue(bylaw('2.6').sectionId);
      await changeSection.click();
      await expect(view.getByRole('button', { name: 'Save admissions' })).toBeEnabled();
      await expect(view.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', firstAuthority);
    });
    await capture('first-admission', founderSite + '?view=admit&chamberId=' + chamberId('growers'), 'Record first admission',
      'Review the exact holder, date and acceptance', async view => {
        const selector = view.getByRole('combobox', { name: 'Chamber', exact: true });
        await selector.selectOption(chamberId('growers') + ':binding_decision');
        await expect(view.getByLabel('Effective binding decision')).toBeVisible();
        await selector.selectOption(chamberId('growers') + ':founding_decision');
        await view.getByLabel('Decision date').fill('2026-12-10');
        await view.getByLabel('Founding decision reference').fill('Founding resolution R-01, item 2');
        await view.getByLabel('Eligibility evidence reference').fill('Grower eligibility review ER-01');
        await view.getByLabel('Member acceptance reference').fill('Signed membership acceptance MA-01');
        await expect(view.getByRole('link', { name: 'Bylaws v1 · §2.6 Founding admissions' })).toHaveAttribute('href', /#/);
        await view.getByRole('checkbox').check();
        await expect(view.getByRole('button', { name: 'Record first admission' })).toBeEnabled();
      });
    const admission = { holderKind: 'individual', holderId: identity.participantId, chamberId: grower.id,
      expectedChamberRevision: grower.revision, eligibilityEvidenceRef: 'Grower eligibility review ER-01',
      memberAcceptanceRef: 'Signed membership acceptance MA-01', confirmedEvidence: true,
      authorization: { mode: 'founding_decision', decisionOn: '2026-12-10', reference: 'Founding resolution R-01, item 2' } };
    const listed = await adminRead(founderPath + '/admission-options');
    assert.ok(listed.items.find(item => item.chamberId === grower.id).modes.includes('founding_decision'));
    assert.equal(listed.items.find(item => item.chamberId === local.id).blockedReason, 'independent_reviewer_required');
    assert.equal(listed.items.find(item => item.chamberId === chamberId('outside')).blockedReason, 'not_configured');
    await write(direct, { ...admission, expectedChamberRevision: grower.revision - 1 }, 409);
    const key = randomUUID();
    const admitted = await withReferenceTime(reviewedAdmissionTime, () => write(direct, admission, 201, 'POST', key));
    const admittedPath = '/admin/memberships/' + admitted.membership.id;
    assert.deepEqual(await write(direct, admission, 201, 'POST', key), admitted);
    assert.equal((await write(direct, admission, 409)).details.nextPath, admitted.path.split('?')[0]);
    assert.equal((await adminRead(growerPath)).admission.firstAdmissionClosed, true);
    assert.equal(sql('SELECT count(*) FROM membership_representations'), '0');
    await capture('admission-recorded', admitted.path, 'Jordan Rivera', 'Open the exact chamber and recorded authority', async view => {
      await expect(view.getByRole('heading', { name: 'Membership recorded' })).toBeVisible();
      await expect(view.getByRole('link', { name: 'Open Growers chamber' })).toBeVisible();
      await expect(view.locator('time')).toHaveAttribute('datetime', new Date(reviewedAdmissionTime).toISOString());
      await expect(view.getByRole('link', { name: 'Bylaws v1 · §2.6 Founding admissions' })).toHaveAttribute('href', /#/);
    });
    const recorded = (await adminRead(admittedPath)).reviewContext.directAdmissionAuthority;
    assert.equal(recorded.recordedBy, 'Jordan Rivera');
    assert.equal(recorded.authorityLabel, 'Membership committee');
    assert.equal(recorded.bylaw.editionNumber, 1);
    assert.equal(recorded.bylaw.versionId, receipt.bylaws.versionId);

    const maya = await seedAccount(browser, 'Maya Ortiz', 'person_maya', true);
    assert.ok(maya);
    await seedAccount(browser, 'Robin Shah', 'person_robin');
    await json(maya.request.get(api + prefix), 403);
    const previouslyAdmitted = await adminRead(prefix + '/individual/person_maya/admission-options');
    assert.deepEqual(previouslyAdmitted.items.find(item => item.chamberId === grower.id).modes, ['binding_decision']);

    const organization = await write('/admin/membership-organizations', { name: 'Northline Systems' }, 201);
    const orgMembership = await write(direct, { ...admission, holderKind: 'organization', holderId: organization.id,
      chamberId: delivery.id, expectedChamberRevision: delivery.revision, authorization: { mode: 'authorized_review', reason: 'Checked acceptance and signer authority.' } }, 201);
    for (const holder of ['person_maya', 'person_robin']) {
      const email = sql(`SELECT email FROM bundled_verified_addresses WHERE identity_id = 'identity_${holder}'`);
      await write('/admin/membership-organizations/' + organization.id + '/affiliations',
        { email, evidenceReference: 'Verified role for visual acceptance' }, 201);
    }
    const grant = (participantId: string) => write('/admin/representations', {
      membershipId: orgMembership.membership.id, participantId, reason: 'Verified organization grant.',
    }, 201);
    const mayaRepresentation = await grant('person_maya');
    const robin = await grant('person_robin');

    await capture('people-directory', directory, 'People & memberships', 'Search verified people without chamber holdings', async view => {
      const response = await adminRead(prefix + '?q=Maya');
      assert.equal(response.items[0].activeChamberCount, 0);
      await expect(view.getByRole('link', { name: 'Northline Systems' })).toBeVisible();
    });
    const mayaPath = sitePath('admin-membership-subject', { holderKind: 'individual', holderId: 'person_maya' });
    await capture('person-detail', mayaPath, 'Maya Ortiz', 'Distinguish personal holdings from organization representation', async view => {
      await expect(view.getByRole('link', { name: 'Open membership for Northline Systems' })).toHaveAttribute('href', orgMembership.path.split('?')[0]);
    });
    const mayaInput = { ...admission, holderId: 'person_maya', chamberId: local.id, expectedChamberRevision: local.revision,
      eligibilityEvidenceRef: 'Local shop eligibility review ER-14', memberAcceptanceRef: 'Accepted membership terms MA-14',
      authorization: { mode: 'authorized_review', reason: 'Checked the business relationship and the signed membership terms.' } };
    await capture('existing-admission', mayaPath + '?view=admit&chamberId=' + local.id, 'Add existing person to a chamber',
      'Select Local shops, review its bylaw and enter the two records', async view => {
        await view.getByLabel('Eligibility evidence reference').fill(mayaInput.eligibilityEvidenceRef);
        await view.getByLabel('Member acceptance reference').fill(mayaInput.memberAcceptanceRef);
        await view.getByLabel('Admission reason').fill(mayaInput.authorization.reason);
        await view.getByRole('checkbox').check();
        await expect(view.getByRole('link', { name: 'Bylaws v1 · §2.4 Local shop membership' })).toHaveAttribute('href', /#/);
        await expect(view.getByRole('button', { name: 'Admit Maya Ortiz' })).toBeEnabled();
      });
    const mayaHolding = await write(direct, mayaInput, 201);
    const onlyPages = await adminRead(prefix + '?limit=2');
    assert.ok(onlyPages.nextCursor);
    assert.ok((await adminRead(prefix + '?limit=2&cursor=' + encodeURIComponent(onlyPages.nextCursor))).items.length);

    sql(`INSERT INTO authority_grants (id,workspace_id,participant_id,team_id,capabilities,issued_by,reason)
      SELECT 'people_fixture_group',workspace_id,recorded_by,'team_operations',ARRAY['knowledge:read'],recorded_by,'Visual fixture'
      FROM (SELECT workspace_id,receipt->>'recordedById' AS recorded_by FROM installation_founding) founder;`);
    await capture('member-home', '/work', 'Home', 'Keep Growers membership and Operations scope separate', async view => {
      await expect(view.getByRole('heading', { name: 'Your working groups' })).toBeVisible();
      await expect(view.getByRole('link', { name: 'View Membership' })).toBeVisible();
      await expect(view.getByRole('link', { name: 'Open Operations', exact: true })).toBeVisible();
    }, operator, 'Member with delegated working group');

    await seedAccount(browser, 'Avery Chen', 'person_avery');
    await write('/admin/membership-organizations/' + organization.id + '/affiliations', {
      email: sql("SELECT email FROM bundled_verified_addresses WHERE identity_id = 'identity_person_avery'"),
      evidenceReference: 'Verified organization authority for Avery.',
    }, 201);
    const avery = await grant('person_avery');
    await write('/admin/representations/' + mayaRepresentation.id + '/revoke',
      { expectedRevision: mayaRepresentation.revision, reason: 'Maya no longer represents Northline.' }, 200);

    const amendment = await prepare(operator, { ...receipt.bylaws, title: 'Shared storage policy' },
      { summary: 'Shared storage approval', bodyMarkdown: book + '\n\n## Storage\nThe members share storage.' });
    const closesAt = new Date(Date.now() + 240000).toISOString();
    const ballot = await write('/proposals/' + amendment.path.proposalId + '/ballot', { candidateVersionId: amendment.candidate.id,
      policyVersionId: amendment.preview.policy.id, opensAt: new Date(Date.now() - 100).toISOString(), closesAt, effectiveAtIfAdopted: closesAt }, 201);
    assert.ok(ballot.id);
    const beforeVote = await json(maya.request.get(api + '/ballots/' + ballot.id));
    const slot = beforeVote.slots.find(item => item.class === 'local-shops');
    assert.ok(slot);
    const vote = await browserWrite(maya, 'castVote', { participationId: slot.id, candidateVersionId: amendment.candidate.id,
      choice: 'approve' }, 200, { ballotId: ballot.id });
    const founderBallot = await browserRead(operator, 'getBallot', { path: { ballotId: ballot.id } });
    const founderSlot = founderBallot.slots.find(item => item.class === 'growers');
    assert.ok(founderSlot);
    await browserWrite(operator, 'castVote', { participationId: founderSlot.id, candidateVersionId: amendment.candidate.id,
      choice: 'approve' }, 200, { ballotId: ballot.id });
    // The two removal reviews start without unrelated notices from the preceding scenario.
    sql(markExistingRead(identity.participantId));
    const mayaHoldingPath = mayaHolding.path.split('?')[0];
    await capture('end-membership', mayaHoldingPath + '?view=end-membership', 'End membership', 'Confirm basis and check the frozen ballot', async view => {
      await view.getByLabel('Basis').selectOption('resignation');
      await view.getByLabel('Evidence reference').fill('Maya Ortiz resignation notice, Dec 9, 2026');
      await view.getByLabel('Private reason').fill('Received and verified the member’s written resignation.');
      await view.getByLabel('Message to member (optional)').fill('We recorded your resignation from Local shops.');
      await expect(view.getByRole('link', { name: /candidate v2/ })).toBeVisible();
    });
    const memberReview = '/admin/memberships/' + mayaHolding.membership.id;
    const revoke = { decision: 'revoke', expectedRevision: mayaHolding.membership.revision, reason: 'Verified resignation.' };
    await write(memberReview + '/decision', revoke, 422);
    const ended = await write(memberReview + '/decision', { ...revoke, endMembershipEvidence: { basis: 'resignation', reference: 'Signed resignation' } }, 200);
    assert.equal(ended.state, 'revoked');
    const pinnedReceipt = '/ballots/' + ballot.id + '/receipts/' + vote.id;
    assert.deepEqual(await json(maya.request.get(api + pinnedReceipt)), vote);
    await json(maya.request.get(api + '/ballots/' + ballot.id), 403);

    const organizationPath = orgMembership.path.split('?')[0];
    const endPath = organizationPath + '?view=end-representation&representationId=' + robin.id;
    sql(markExistingRead(identity.participantId));
    await capture('end-representation', endPath, 'End representation', 'End the named grant while retaining the holding and other representatives', async view => {
      await view.getByLabel('Private reason').fill('Northline withdrew Robin’s authorization for this chamber.');
      await expect(view.getByText('Avery Chen', { exact: true })).toBeVisible();
      await expect(view.getByRole('link', { name: 'Notices', exact: true })).toBeVisible();
    });
    const revoked = await write('/admin/representations/' + robin.id + '/revoke', { expectedRevision: robin.revision, reason: 'Authorization ended.' }, 200);
    assert.equal(revoked.state, 'revoked');
    const retained = await adminRead('/admin/memberships/' + orgMembership.membership.id);
    assert.equal(retained.state, 'active');
    assert.equal(retained.reviewContext.people.find(person => person.representationId === avery.id).capacity, 'authorized_representative');
    const former = retained.reviewContext.people.find(person => person.representationId === robin.id);
    assert.ok(revoked.revokedAt);
    assert.equal(former.representationEndedAt, revoked.revokedAt);
    assert.ok(!Object.hasOwn(avery, 'revokedAt'));
    assert.equal((await adminRead('/admin/memberships/' + mayaHolding.membership.id)).reviewContext.endedMembershipBasis, 'resignation');

    const outside = await configure('outside', '2.4', true, true);
    const competing = { ...admission, chamberId: outside.id, expectedChamberRevision: outside.revision };
    const headers = { Origin: origin!, 'X-CSRF-Token': await csrf(operator) };
    const submissions = await Promise.all([identity.participantId, 'person_robin'].map(holderId =>
      operator.request.post(api + direct, { data: { ...competing, holderId }, headers: { ...headers, 'Idempotency-Key': randomUUID() } })));
    assert.deepEqual(submissions.map(reply => reply.status()).sort(), [201, 409]);
    const first = await submissions.find(reply => reply.status() === 201)!.json();
    await write('/admin/memberships/' + first.membership.id + '/decision', { ...revoke, expectedRevision: first.membership.revision,
      endMembershipEvidence: { basis: 'resignation', reference: 'Signed resignation' } }, 200);
    const outsideOptions = (await adminRead(prefix + '/individual/person_avery/admission-options')).items.find(item => item.chamberId === outside.id);
    assert.deepEqual(outsideOptions.modes, ['binding_decision']);

    const formerOutcome = await browserRead(maya, 'getMembershipOutcome', {
      path: { membershipId: mayaHolding.membership.id, outcomeId: mayaHolding.outcomeId },
    });
    assert.ok(!Object.hasOwn(formerOutcome, 'admissionBylaw'), 'a holder without bylaw access sees no citation metadata');
    const founderOutcome = { membershipId: admitted.membership.id, outcomeId: admitted.outcomeId };
    const accountOutcome = await browserRead(operator, 'getMembershipOutcome', { path: founderOutcome });
    assert.equal(accountOutcome.admissionBylaw.editionNumber, 1);
    await page.goto(origin + accountOutcome.path);
    await expect(page.getByRole('link', { name: 'Bylaws v1 · §2.6 Founding admissions' })).toHaveAttribute('href', recorded.bylaw.path);

    await withReferenceTime(closesAt, async () => {
      const adoption = await browserWrite(operator, 'finalizeBallot', { candidateVersionId: amendment.candidate.id,
        policyVersionId: amendment.preview.policy.id }, 200, { ballotId: ballot.id });
      assert.equal(adoption.adoptedVersionId, amendment.candidate.id);
      const receipt = (await adminRead(admittedPath)).reviewContext.directAdmissionAuthority;
      assert.deepEqual(receipt, recorded, 'the receipt still cites the version that authorized the admission');
    });

    await write('/agent-grants', { agentId: 'sponsored-drafter', scopes: ['knowledge:read'],
      targetIds: [receipt.bylaws.documentId], expiresAt: new Date(Date.now() + 300000).toISOString() }, 201);
    const { client, transport } = sandboxMcpClient(await provisionNeutralMcpToken(), new URL(origin + '/mcp'));
    try {
      await client.connect(transport);
      const catalog = await client.listTools();
      assert.ok(catalog.tools.some(item => item.name === 'teamseed_get_document_version'));
      assert.ok(!catalog.tools.some(item => /membership_subject|direct_admission|admit_existing/.test(item.name)));
    } finally { await client.close(); }
  } finally {
    await browser.close();
    await writeFile(captureRoot + 'report.json', JSON.stringify(proof, null, 2) + '\n');
    console.log(`${proof.filter(row => row.matches).length}/${selectedStates.length * values.length} exact visual matches. Evidence: ${captureRoot}report.json`);
  }
  assert.equal(proof.length, selectedStates.length * values.length, 'all approved references captured');
  assert.deepEqual(proof.filter(row => !row.matches).map(row => [row.state, row.viewport, row.changed]), [], 'the strict visual gate requires zero changed pixels');
});
