import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { isFoundingReference, isFoundingReceiptReference, isFoundingRedesignReference, isProjectReference, isPeopleMembershipReference, readCatalog } from './catalog.mts';
import { compareImages } from './images.mts';
import { commandsFor, fixtureParent, pagesFor } from './plan.mts';
import { evaluatePage, type CaptureEvidence, type VisualException } from './report.mts';

const mockup = 'docs/mockups/example.png';
const page = { id: 'example', path: '/example', screens: [{ file: mockup, digest: 'approved-reference' }] };
const compared = { mockup, state: 'saved', role: 'operator', fixture: 'saved-edition', path: '/example',
  viewport: { width: 390, height: 844 }, actual: 'fresh-capture.png', referenceDigest: 'approved-reference', comparison: { matches: true } };

test('founding references stay indexed and use the fresh-installation audit', async () => {
  const catalog = await readCatalog();
  assert.deepEqual(catalog.flatMap(({ id, screens }) => {
    const count = screens.filter(isFoundingReference).length;
    return count ? [[id, count]] : [];
  }), [['founding-setup', 14], ['provider-required-action', 4], ['proposal-review', 2]]);
  assert.ok(catalog.find(({ id }) => id === 'proposal-review')?.screens.some(screen => !isFoundingReference(screen)));
});

test('the redesigned founding setup indexes all approved states in both viewports', async () => {
  const page = (await readCatalog()).find(({ id }) => id === 'founding-setup')!;
  const references = page.screens.filter(isFoundingRedesignReference);
  assert.equal(references.length, 28);
  for (const screens of Map.groupBy(references, screen => screen.state).values()) {
    assert.deepEqual(screens.map(screen => screen.viewport), ['Desktop', 'Mobile']);
  }
});

test('the completed founding receipt indexes three states at both widths', async () => {
  const page = (await readCatalog()).find(({ id }) => id === 'founding-setup')!;
  const references = page.screens.filter(isFoundingReceiptReference);
  assert.equal(references.length, 6);
  for (const screens of Map.groupBy(references, screen => screen.state).values()) {
    assert.deepEqual(screens.map(screen => screen.viewport), ['Desktop', 'Mobile']);
  }
});

test('project integration references stay indexed on their six affected pages', async () => {
  const catalog = await readCatalog();
  assert.deepEqual(catalog.flatMap(({ id, screens }) => {
    const count = screens.filter(isProjectReference).length;
    return count ? [[id, count]] : [];
  }), [['progress', 2], ['measures', 4], ['strategy-progress', 26], ['projects', 8], ['project-new', 4], ['project', 22]]);
});

test('People and memberships references cover the five affected pages and both viewports', async () => {
  const catalog = await readCatalog();
  const affected = catalog.flatMap(({ id, screens }) => {
    const count = screens.filter(isPeopleMembershipReference).length;
    return count ? [[id, count]] : [];
  });
  assert.deepEqual(affected, [['workspace', 4], ['admin-membership-subject', 6], ['admin-chamber', 2],
    ['admin-memberships', 4], ['admin-member', 6]]);
});

test('Knowledge XML references cover the four affected pages in both viewports', async () => {
  const catalog = await readCatalog();
  const affected = catalog.flatMap(({ id, screens }) => {
    const references = screens.filter(screen => screen.file.startsWith('docs/knowledge-xml-mockups/'));
    for (const pairs of Map.groupBy(references, screen => screen.state).values()) {
      assert.deepEqual(pairs.map(screen => screen.viewport), ['Desktop', 'Mobile']);
    }
    return references.length ? [[id, references.length]] : [];
  });
  assert.deepEqual(affected, [['public-record', 14], ['founding-setup', 22], ['knowledge-xml', 20], ['knowledge-xml-admin', 30]]);
});

test('every indexed state, interaction, reference revision and fresh comparison must pass to close a page', () => {
  assert.equal(evaluatePage(page, [compared], true, []).closes, true);
  assert.equal(evaluatePage(page, [], true, []).closes, false);
  assert.equal(evaluatePage(page, [compared], false, []).closes, false);
  assert.equal(evaluatePage(page, [{ ...compared, actual: undefined }], true, []).results[0].status, 'missing capture');
  assert.equal(evaluatePage(page, [{ ...compared, role: undefined }], true, []).results[0].status, 'missing scenario metadata');
  assert.equal(evaluatePage(page, [{ ...compared, error: 'save did not finish' }], true, []).closes, false);
  assert.equal(evaluatePage(page, [{ ...compared, referenceDigest: 'older-reference' }], true, []).closes, false);
  assert.equal(evaluatePage(page, [{ ...compared, comparison: { matches: false } }], true, []).closes, false);
  assert.equal(evaluatePage(page, [compared, { ...compared, mockup: 'docs/mockups/unindexed.png' }], true, []).closes, false);
  assert.equal(evaluatePage(page, [], false, [], false).results[0].status, 'not run');
});

test('a focused run includes the required page fixtures in catalog order', () => {
  const catalog = ['home', 'invitations', 'invitation', 'membership-request', 'account'].map((id) => ({ id }));
  assert.deepEqual(pagesFor(catalog, ['membership-request']).map(({ id }) => id), ['invitations', 'invitation', 'membership-request']);
  assert.throws(() => pagesFor(catalog, ['missing']), /Unknown page/);
  assert.equal(fixtureParent('membership-request'), 'invitation');
  assert.equal(fixtureParent('account'), undefined);
  assert.equal(fixtureParent('decisions'), 'ballots');
  assert.equal(fixtureParent('vote-receipt'), 'ballot');
});

test('the website owns acceptance for the prospectus download', () => {
  assert.deepEqual(commandsFor('investor-prospectus'), []);
});

test('an approved exception requires its exact reference and successful associated checks', () => {
  const exception = { page: page.id, mockup, digest: 'approved-reference', approval: 'maintainer decision' };
  assert.equal(evaluatePage(page, [], true, [exception]).closes, true);
  assert.equal(evaluatePage(page, [], false, [exception]).closes, false);
  assert.equal(evaluatePage(page, [], true, [{ ...exception, digest: 'older-reference' }]).closes, false);
  assert.equal(evaluatePage(page, [], true, [{ ...exception, approval: '' }]).closes, false);
});

test('a rendering exception requires the exact fresh capture and its approved browser scenario', () => {
  const exception = { page: page.id, mockup, digest: page.screens[0].digest, approval: 'maintainer decision',
    capture: { digests: ['approved-pixels', 'approved-alternate'], role: compared.role, fixture: compared.fixture,
      state: compared.state, viewport: compared.viewport } };
  const captured = { ...compared, comparison: { matches: false, changed: 2, captureDigest: 'approved-pixels' } };
  const review = (rows: CaptureEvidence[], entry: VisualException = exception, succeeded = true) => evaluatePage(page, rows, succeeded, [entry]);
  assert.equal(review([compared]).results[0].status, 'passed');
  assert.equal(review([captured]).results[0].status, 'approved exception');
  assert.equal(review([captured]).closes, true);
  assert.equal(review([{ ...captured, comparison: { ...captured.comparison, captureDigest: 'approved-alternate' } }]).closes, true);
  assert.equal(review([]).closes, false);
  assert.equal(review([], { ...exception, capture: null }).closes, false);
  assert.equal(review([captured], { ...exception, capture: undefined }).closes, false);
  assert.equal(review([captured], { ...exception, digest: 'older-reference' }).closes, false);
  assert.equal(review([captured], exception, false).closes, false);
  assert.equal(review([{ ...captured, comparison: { ...captured.comparison, captureDigest: 'other-pixels' } }]).closes, false);
  assert.equal(review([{ ...captured, role: 'supplier' }]).closes, false);
  assert.equal(review([{ ...captured, fixture: 'earlier-edition' }]).closes, false);
  assert.equal(review([{ ...captured, state: 'loading' }]).closes, false);
  assert.equal(review([{ ...captured, viewport: { ...captured.viewport, height: 850 } }]).closes, false);
  assert.equal(review([{ ...captured, error: 'save did not finish' }]).closes, false);
});

test('the comparator catches a single changed pixel and a full-page crop', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'teamseed-visual-'));
  const file = (name: string) => join(folder, name + '.png');
  try {
    const image = (pixels: number[], width: number, name: string) => sharp(Buffer.from(pixels), { raw: { width, height: 1, channels: 3 } }).png().toFile(file(name));
    await image([8, 45, 32, 250, 249, 244], 2, 'reference');
    await image([8, 45, 32, 250, 249, 244], 2, 'same');
    await image([8, 45, 32, 250, 248, 244], 2, 'one-pixel');
    await image([8, 44, 32, 250, 249, 244], 2, 'other-pixel');
    await image([8, 45, 32], 1, 'short');
    const compare = (name: string) => compareImages(file('reference'), file(name), file('difference'));
    const identical = await compare('same');
    const changed = await compare('one-pixel');
    const other = await compare('other-pixel');
    assert.equal(identical.matches, true);
    assert.equal(changed.changed, 1);
    assert.equal(other.changed, 1);
    assert.notEqual(identical.captureDigest, changed.captureDigest);
    assert.notEqual(changed.captureDigest, other.captureDigest);
    assert.equal((await compare('short')).matches, false);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
