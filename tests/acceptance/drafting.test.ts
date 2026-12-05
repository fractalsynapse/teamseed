import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { MeasureTarget } from '../../packages/contracts/src/measure-target.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

test('a scoped MCP target change saves wording and the structured target in one immutable candidate', async () => {
  const documentId = 'doc_supplier_onboarding';
  const measureId = 'measure_supplier_review_duration';
  const baseVersionId = 'ver_supplier_onboarding_3';
  const documentUrl = new URL(`/api/v1/documents/${documentId}`, origin);
  const headers = { Authorization: `Bearer ${await sandboxToken('api')}` };
  const source = (await (await fetch(documentUrl, { headers })).json()).effectiveVersion;
  const key = randomUUID();
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const args = {
      documentId, baseVersionId, title: source.title, idempotencyKey: key,
      bodyMarkdown: `${source.bodyMarkdown}\n\n## Follow-up\n\nRecord which next step was offered.`,
      links: source.links, measureTargetChanges: [{ measureId, target: '10' }],
      summary: 'Change the review target and record follow-up.',
    };
    const first = await client.callTool({ name: 'teamseed_draft_version', arguments: args });
    const created = first.structuredContent as { ok: boolean; result: { id: string; status: string; bodyMarkdown: string; measureTargets: MeasureTarget[] } };
    assert.equal(created.ok, true);
    const candidate = created.result;
    assert.equal(candidate.status, 'draft');
    assert.deepEqual(candidate.measureTargets.find((target) => target.measureId === measureId),
      { measureId, target: '10', comparison: 'at_most' });
    assert.match(candidate.bodyMarkdown, /10 business days/);
    assert.match(candidate.bodyMarkdown, /## Follow-up/);
    assert.doesNotMatch(candidate.bodyMarkdown, /15 business days/);
    const repeated = await client.callTool({ name: 'teamseed_draft_version', arguments: {
      ...args, measureTargetChanges: [{ measureId, target: '10', comparison: 'at_most' }],
    } });
    assert.deepEqual(repeated.structuredContent, first.structuredContent);

    const comparison = await fetch(new URL(`${documentUrl}/versions/${candidate.id}/comparison`), { headers });
    assert.equal(comparison.status, 200);
    const diff = await comparison.json();
    assert.match(diff.baseVersion.bodyMarkdown, /15 business days/);
    assert.deepEqual(diff.candidateVersion, candidate);
    const current = await (await fetch(documentUrl, { headers })).json();
    assert.equal(current.effectiveVersion.id, baseVersionId);

    const stale = await client.callTool({ name: 'teamseed_draft_version', arguments: {
      ...args, baseVersionId: 'ver_supplier_onboarding_2', idempotencyKey: randomUUID(),
    } });
    assert.equal(stale.isError, true);
    assert.equal((stale.structuredContent as { problem: { code: string } }).problem.code, 'version_conflict');
  } finally {
    await client.close();
  }
});
