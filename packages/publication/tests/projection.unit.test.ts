import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publicationSnapshot, publicEditionPaths, type PublishedEntry, type PublicTarget } from '../src/editions.ts';
import { hasWorkspaceMarkdownLinks } from '../src/projection.ts';

const parent: PublicTarget = { kind: 'document', id: 'goal-book', versionId: 'goal-v1' };

function entry(slug: string, id: string, version: string, type: 'goal' | 'strategy', parent?: PublicTarget): PublishedEntry {
  return {
    id: version, source: { kind: 'document', documentId: id, versionId: version }, withdrawn: false, publishedAt: '2026-12-05T12:00:00Z',
    edition: { kind: 'document', slug, versionId: version, editionNumber: 1, title: id, summary: 'Public summary', documentType: type,
      bodyMarkdown: 'Approved text', ...publicEditionPaths(slug, version) }, targets: [], ...(parent ? { parent } : {}),
  };
}

test('public current links follow the present book and exact links follow saved pins', () => {
  const goal1 = entry('goal', 'goal-book', 'goal-v1', 'goal');
  const goal2 = entry('goal', 'goal-book', 'goal-v2', 'goal');
  const strategy1 = entry('strategy', 'strategy-book', 'strategy-v1', 'strategy', parent);
  strategy1.targets.push(parent);
  const strategy2 = entry('strategy', 'strategy-book', 'strategy-v2', 'strategy', { ...parent, versionId: 'goal-v2' });
  const snapshot = publicationSnapshot([strategy2, goal2, strategy1, goal1]);
  assert.equal(snapshot.project(strategy1, false).ogsm?.parent?.versionId, 'goal-v2');
  assert.deepEqual(snapshot.project(strategy1, false).links, []);
  assert.deepEqual(snapshot.project(strategy1, true).ogsm?.parent, {
    slug: 'goal', title: 'goal-book', path: '/record/goal/versions/goal-v1', documentType: 'goal', versionId: 'goal-v1',
  });
  assert.deepEqual(snapshot.project(goal1, true).ogsm?.children.map(({ versionId }) => versionId), ['strategy-v1']);
  assert.deepEqual(snapshot.project(goal2, false).ogsm?.children.map(({ versionId }) => versionId), ['strategy-v2']);

  const withdrawn = publicationSnapshot([strategy2, { ...goal2, withdrawn: true }, strategy1, goal1]);
  assert.equal(withdrawn.project(strategy2, false).ogsm?.parent, null);
  assert.equal(withdrawn.project(strategy2, true).ogsm?.parent, null);
  assert.equal(withdrawn.project(strategy1, true).ogsm?.parent?.versionId, 'goal-v1');
  assert.equal(withdrawn.current.get('goal')?.withdrawn, true);
});

test('publication identifies inline, reference, autolink, and image destinations outside the public projection', () => {
  for (const text of ['[read](/work/internal)', '[read][x]\n\n[x]: /record/private', '<teamseed://documents/private>', '![private](../media/private.png)']) {
    assert.equal(hasWorkspaceMarkdownLinks(text), true, text);
  }
  for (const text of ['[section](#scope)', '[link](https://example.com)', '`[example](/work/internal)`']) {
    assert.equal(hasWorkspaceMarkdownLinks(text), false, text);
  }
});
