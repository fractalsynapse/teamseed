import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { loadContracts } from '../../../packages/runtime/src/product-catalog.ts';
import { origin, sandboxMcpClient, sandboxToken, sponsoredToken } from '../../acceptance/live-clients.ts';
import { session } from './governance-fixture.mts';
import { visualEnvironment } from '../session.mts';

visualEnvironment();
const { tools, resources, operations, bundle } = loadContracts();
const browser = await chromium.launch();
const { client: sponsorClient, transport: sponsorTransport } = sandboxMcpClient(await sponsoredToken('mcp'));
const { client: sandboxClient, transport: sandboxTransport } = sandboxMcpClient(await sandboxToken('mcp'));

try {
  const author = await session(browser, 'operator');
  const member = await session(browser, 'supplier');
  const document = await author.write('createDocument', { type: 'guide', title: 'Exact draft handoff audit' }, {}, 201);
  const capability = (operation) => operations.get(operation).operation['x-policy'].capability;
  const scopes = [...new Set([...Object.values(tools).map((tool) => tool.policy.capability),
    ...Object.values(resources).map(({ operationId }) => capability(operationId))])];
  const grant = await author.write('createAgentGrant', { agentId: 'sponsored-drafter',
    scopes, expiresAt: new Date(Date.now() + 5 * 60_000).toISOString() }, {}, 201);

  try {
    await sponsorClient.connect(sponsorTransport);
    const advertised = (await sponsorClient.listTools()).tools;
    assert.deepEqual(advertised.map(({ name }) => name).sort(), Object.keys(tools).sort());
    for (const tool of advertised) {
      const expected = tools[tool.name];
      assert.deepEqual(tool.inputSchema, bundle(expected.inputSchema));
      assert.deepEqual(tool.outputSchema, bundle(expected.outputSchema));
    }
    const templates = (await sponsorClient.listResourceTemplates()).resourceTemplates;
    assert.deepEqual(templates.map(({ uriTemplate }) => uriTemplate).sort(),
      Object.values(resources).map(({ uriTemplate }) => uriTemplate).sort());

    const args = { documentId: document.id, baseVersionId: null, title: document.title,
      summary: 'Clarify the exact handoff.', bodyMarkdown: '## Scope\n\nRecord the reviewed candidate.',
      links: [], idempotencyKey: randomUUID() };
    const first = await sponsorClient.callTool({ name: 'teamseed_draft_version', arguments: args });
    assert.equal(first.structuredContent?.ok, true);
    const replay = await sponsorClient.callTool({ name: 'teamseed_draft_version', arguments: args });
    assert.deepEqual(replay.structuredContent, first.structuredContent);
    const { result: candidate } = first.structuredContent;
    const handoff = await sponsorClient.callTool({ name: 'teamseed_draft_proposal', arguments: {
      documentId: document.id, baseVersionId: null, candidateVersionId: candidate.id, title: document.title,
      rationale: 'Give the sponsor the exact saved edition to review.', idempotencyKey: randomUUID(),
    } });
    assert.equal(handoff.structuredContent?.ok, true);
    const { result: proposal } = handoff.structuredContent;
    assert.equal(proposal.candidateVersionId, candidate.id);
    await author.page.goto(proposal.reviewPath);
    await expect(author.page.getByRole('heading', { name: 'Check agent draft' })).toBeVisible();
    assert.equal((await member.page.request.get('/api/v1/proposals/' + proposal.id)).status(), 404);

    await sandboxClient.connect(sandboxTransport);
    await assert.rejects(sandboxClient.readResource({ uri: `teamseed://documents/${document.id}/versions/${candidate.id}` }));
    const exportResult = await sandboxClient.callTool({ name: 'teamseed_export_knowledge', arguments: { idempotencyKey: randomUUID() } });
    assert.equal(exportResult.structuredContent?.ok, true);
    const { result: receipt } = exportResult.structuredContent;
    const [resource] = (await sandboxClient.readResource({ uri: receipt.resourceUri })).contents;
    const snapshot = JSON.parse(resource.text);
    assert.equal(snapshot.editions.length, receipt.documentCount);
    const download = await fetch(new URL(receipt.downloadPath, origin), { headers: { Authorization: 'Bearer ' + await sandboxToken('api') } });
    assert.equal(download.status, 200);
    const bytes = new Uint8Array(await download.arrayBuffer());
    assert.equal(createHash('sha256').update(bytes).digest('hex'), receipt.sha256);
    assert.equal(Buffer.from(bytes).toString(), snapshot.markdown);
    console.log('Live discovery, draft access denial, exact handoff, retry and streamed export passed.');
  } finally {
    await author.write('revokeAgentGrant', { expectedRevision: grant.revision, reason: 'Conclude the visual audit.' }, { grantId: grant.id });
  }
} finally {
  await Promise.all([sponsorClient.close(), sandboxClient.close(), browser.close()]);
}
