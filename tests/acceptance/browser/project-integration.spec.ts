import assert from 'node:assert/strict';
import { expect, test, type Page } from '@playwright/test';
import { csrfForRequest, sessionCookie } from '../../../packages/access/src/browser-sessions.ts';
import type { Project } from '../../../packages/progress/src/project-records.ts';
import { sandboxMcpClient, sandboxToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

async function csrfForPage(page: Page) {
  const session = (await page.context().cookies()).find(cookie => cookie.name === sessionCookie);
  assert(session);
  return csrfForRequest(new Request(page.url(), { headers: { Cookie: session.name + '=' + session.value } }))!;
}

test('a manager creates a Markdown project, links it, and reopens an attributed report', async ({ page, request }, info) => {
  const title = `Supplier intake ${info.project.name}`;
  const strategy = 'doc_supplier_onboarding';
  const strategyProgress = `/work/knowledge/${strategy}/progress`;
  await signIn(page, '/work/progress', 'operator');
  await page.getByRole('navigation', { name: 'Progress pages' }).getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'New project' }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(title);
  await page.getByRole('textbox', { name: 'What does this project deliver?' }).fill('Route complete supplier applications.');
  await page.getByRole('textbox', { name: 'Project tracker URL' }).fill('http://example.invalid/review');
  const markdown = page.locator('.project-overview-editor [contenteditable=true]');
  await markdown.fill('Intake routes complete applications to reviewers.');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('alert')).toContainText('starts with https://');
  await expect(markdown).toHaveText('Intake routes complete applications to reviewers.');
  await page.getByRole('textbox', { name: 'Project tracker URL' }).fill('https://example.invalid/review');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Project overview' })).toContainText('Intake routes complete applications to reviewers.');
  const projectPath = new URL(page.url()).pathname;
  const projectId = projectPath.split('/').at(-1)!;
  const apiProject = `/api/v1/projects/${projectId}`;

  await page.getByRole('link', { name: 'Edit project' }).click();
  await expect(markdown).toContainText('Intake routes complete applications to reviewers.');
  const csrf = await csrfForPage(page);
  const patch = await page.request.patch(apiProject, {
    headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': crypto.randomUUID() },
    data: { summary: 'An outside editor updated the summary.', expectedRevision: 1 },
  });
  expect(patch.status()).toBe(200);
  await markdown.fill('Keep this draft during review.');
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('alert')).toContainText('changed while you were editing');
  await expect(markdown).toHaveText('Keep this draft during review.');
  await page.getByRole('button', { name: 'Review latest profile' }).click();
  await expect(page.getByText('An outside editor updated the summary.')).toBeVisible();
  await page.getByRole('button', { name: 'Keep my edits' }).click();
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page).toHaveURL(projectPath + '?saved=updated');
  await expect(page.getByRole('region', { name: 'Project overview' })).toContainText('Keep this draft during review.');
  await expect(page.getByText('An outside editor updated the summary.')).toBeVisible();

  await page.goto(strategyProgress + '?tab=projects');
  await page.getByRole('link', { name: 'Link project', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search existing projects' }).fill(title);
  await page.getByRole('radio', { name: title }).check();
  await page.getByRole('textbox', { name: 'How does this project support the strategy?' }).fill('Route applications to a named reviewer.');
  await page.getByRole('button', { name: 'Link project' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Project linked' })).toBeVisible();
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', projectPath);

  const headers = { Authorization: `Bearer ${await sandboxToken('api')}` };
  const forbidden = await request.post('/api/v1/projects', { headers: { ...headers, 'Idempotency-Key': crypto.randomUUID() },
    data: { title: 'Agent attempt', summary: 'Browser operation', trackerUrl: 'https://example.invalid' } });
  expect(forbidden.status()).toBe(403);
  const detail = await page.request.get(`/api/v1/documents/${strategy}`);
  const versionId = (await detail.json()).effectiveVersion.id;
  const grantProject = await request.get(apiProject, { headers });
  expect(grantProject.status()).toBe(200);
  const project: Project = await grantProject.json();
  expect(project.overviewMarkdown).toContain('Keep this draft');
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    expect(tools.map(tool => tool.name)).toEqual(expect.arrayContaining(['teamseed_list_projects','teamseed_get_project','teamseed_list_project_strategies']));
    expect(tools.some(tool => tool.name.includes('save_strategy_project_link'))).toBe(false);
    const read = await client.callTool({ name: 'teamseed_get_project', arguments: { projectId } });
    expect(read.structuredContent).toEqual({ ok: true, result: project });
    const listed = await client.callTool({ name: 'teamseed_list_projects', arguments: { strategyId: strategy, query: title, order: 'link_added' } });
    expect(listed.structuredContent).toMatchObject({ ok:true, result: { items:[{ project: { id:projectId }, link: { strategyId:strategy } }] } });
    const links = await client.callTool({ name: 'teamseed_list_project_strategies', arguments: { projectId, order: 'link_added' } });
    expect(links.structuredContent).toMatchObject({ ok: true, result: { items: [{ link: { projectId, strategyId: strategy } }] } });
    const resource = await client.readResource({ uri: `teamseed://projects/${projectId}` });
    const content = resource.contents[0];
    assert('text' in content);
    expect(JSON.parse(content.text)).toEqual(project);

    const arguments_ = { documentId: strategy, versionId, projectId, title: 'Project intake pilot', note: 'Twelve applications were routed.', evidence: [] };
    const key = crypto.randomUUID();
    const saved = await client.callTool({ name: 'teamseed_record_progress_update', arguments: { ...arguments_, idempotencyKey: key } });
    expect(saved.structuredContent).toMatchObject({ ok: true, result: { versionId, recordedVia: 'mcp', sourceProject: { projectId, recordedTitle: title } } });
    const result = (saved.structuredContent as { result: { path: string; id: string } }).result;
    const { documentId: _documentId, ...httpInput } = arguments_;
    const replay = await request.post(`/api/v1/documents/${strategy}/progress-updates`, {
      headers: { ...headers, 'Idempotency-Key': key }, data:httpInput,
    });
    expect(replay.status()).toBe(201);
    expect(await replay.json()).toEqual(result);
    const exact = await request.get(`/api/v1/documents/${strategy}/progress-updates/${result.id}`, { headers });
    expect(await exact.json()).toEqual(result);
    const filter = await client.callTool({ name: 'teamseed_list_progress_updates', arguments: { documentId: strategy, projectId } });
    expect(filter.structuredContent).toMatchObject({ ok: true, result: { items: [result] } });
    await page.goto(result.path);
    await expect(page.getByRole('article', { name: 'Cited update' }).getByRole('link', { name: title, exact: true })).toHaveAttribute('href', projectPath);
    await page.goto(projectPath);
    await page.getByRole('link', { name: 'Archive project', exact: true }).click();
    await page.getByRole('button', { name: 'Archive project', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Project archived' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Project intake pilot' })).toBeVisible();
    await page.getByRole('button', { name: 'Restore project', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Project restored' })).toBeVisible();
    await page.getByRole('link', { name: 'Edit project' }).click();
    await markdown.click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Backspace');
    await expect(markdown).toHaveText('');
    await page.getByRole('button', { name: 'Save project' }).click();
    await expect(page).toHaveURL(projectPath + '?saved=updated');
    await expect(page.getByRole('region', { name: 'Project overview' })).toHaveCount(0);

    await page.goto(strategyProgress + '?tab=projects');
    await page.getByRole('link', { name: 'Manage link for ' + title, exact:true }).click();
    await page.getByRole('link', { name: 'Review unlink' }).click();
    await page.getByRole('button', { name: 'Unlink project', exact:true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Project unlinked' })).toBeVisible();
    await page.goto(result.path);
    await expect(page.getByRole('article', { name: 'Cited update' })).toBeFocused();
  } finally {
    await client.close();
  }
});
