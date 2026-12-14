import { pollTask } from '../../../runtime/src/poll-task.ts';
import { historicalBackups } from './historical-backups.ts';
import { historicalFiles } from './historical-files.ts';
import type { Context } from 'cordis';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import type { Principal } from '../../../access/src/principal.ts';
import type { OperationInput, OperationChannel } from '../../../runtime/src/operations.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { PublicShelf } from '../../../publication/src/shelves.ts';
import { localArtifacts } from '../artifacts.ts';
import { templatesXml } from './templates.ts';
import { currentXml } from './current.ts';
import { publicCurrentXml } from './public.ts';
import { downloadSnapshot, fetchSeries, fetchSnapshot, seriesMetadata, snapshotMetadata, type XmlSnapshot } from './snapshots.ts';

export const knowledgeXmlPlugin = {
  inject: ['teamseedOperations', 'teamseedPool', 'teamseedPrincipals', 'teamseedInstallation'],
  async apply(ctx: Context, config: LocalConfig) {
    const { teamseedOperations: ops, teamseedPool: pool, teamseedPrincipals, teamseedInstallation } = ctx;
    const directory = process.env.TEAMSEED_EXPORT_DIRECTORY ?? '.teamseed/exports';
    const files = await historicalFiles(directory);
    const artifacts = localArtifacts(directory, 'xml');
    const origin = config.origin;
    const current = currentXml({ pool, artifacts, origin, owner: teamseedPrincipals.knowledgeXmlOwner });
    const publicXml = publicCurrentXml(pool, teamseedInstallation.workspaceId, config, artifacts);
    const backup = historicalBackups(pool, teamseedInstallation.workspaceId, origin, files);
    ctx.effect(() => pollTask(backup.tick, () => console.error('The Historical knowledge worker could not run.')));
    const templates = templatesXml(pool, config, artifacts);
    const register = (id: string, handler: (input: OperationInput, actor: Principal, channel: OperationChannel) => unknown) =>
      ctx.effect(() => ops.register(id, (input, actor, channel) => {
        if (!actor) throw unavailableRecord();
        return handler(input, actor, channel);
      }));
    const download = (row: XmlSnapshot, { header, query }: OperationInput) =>
      downloadSnapshot(artifacts, row, query.attachment === true, header['If-None-Match'] as string | undefined);
    const seriesScope = (actor: Principal, input: OperationInput) => fetchSeries(pool, actor.workspaceId, String(input.path.seriesId));
    async function privateHead(actor: Principal, input: OperationInput, channel: OperationChannel) {
      const series = await seriesScope(actor, input);
      if (series.profile === 'current_edition') return current.refresh(actor, series.id);
      if (channel !== 'api') throw unavailableRecord();
      return { series, row: await (series.profile === 'historical_knowledge' ? backup.head(actor, series) : templates.privateSeries(actor, series)) };
    }
    async function privateExact(actor: Principal, input: OperationInput, channel: OperationChannel) {
      const row = await fetchSnapshot(pool, actor.workspaceId, String(input.path.snapshotId));
      const series = await fetchSeries(pool, actor.workspaceId, row.series_id);
      if (series.profile === 'current_edition') return current.exact(actor, row.id);
      if (channel !== 'api') throw unavailableRecord();
      await (series.profile === 'historical_knowledge' ? backup.head(actor, series) : templates.privateSeries(actor, series));
      return { series, row };
    }
    register('createCurrentKnowledgeXml', ({ body, header }, actor) =>
      current.create(actor, (body as { documentIds?: string[] }).documentIds, String(header['Idempotency-Key'])));
    register('startKnowledgeXmlBackup', ({ header }, actor, channel) => {
      if (channel !== 'api') throw unavailableRecord();
      return backup.start(actor, String(header['Idempotency-Key']));
    });
    register('getKnowledgeXmlBackup', ({ path }, actor, channel) => {
      if (channel !== 'api') throw unavailableRecord();
      return backup.status(actor, String(path.backupId));
    });
    register('listKnowledgeXmlSeries', async ({ query }, actor, channel) => {
      const cursor = query.cursor as string | undefined;
      const mayBackUp = channel === 'api' && (actor.workspaceCapabilities ?? actor.capabilities).includes('knowledge:backup_read');
      if (query.profile === 'template') return templates.listPrivate(actor, cursor);
      if (query.profile === 'historical_knowledge') {
        if (channel !== 'api') throw unavailableRecord();
        return backup.list(actor, cursor);
      }
      if (query.profile === 'current_edition') return current.list(actor, cursor);
      const empty = { items: [], nextCursor: null };
      const pages = await Promise.all([actor.capabilities.includes('knowledge:export') ? current.list(actor, cursor) : empty,
        actor.capabilities.includes('knowledge:template_manage') ? templates.listPrivate(actor, cursor) : empty,
        mayBackUp ? backup.list(actor, cursor) : empty]);
      const items = pages.flatMap(page => page.items).sort((a, b) => a.seriesId.localeCompare(b.seriesId, 'en'));
      const next = pages.flatMap(page => page.nextCursor ? [page.nextCursor] : []).sort()[0] ?? null;
      return { items: items.slice(0, 25), nextCursor: items.length > 25 ? items[24].seriesId : next };
    });
    register('getKnowledgeXmlSeries', async (input, actor, channel) => {
      const { series, row } = await privateHead(actor, input, channel);
      return seriesMetadata(series, row, origin);
    });
    register('downloadKnowledgeXmlSeries', async (input, actor, channel) => {
      const { row } = await privateHead(actor, input, channel);
      if (!row) throw unavailableRecord();
      return download(row, input);
    });
    register('listKnowledgeXmlSnapshots', async (input, actor, channel) => {
      const series = await seriesScope(actor, input);
      const cursor = input.query.cursor as string | undefined;
      if (series.profile === 'historical_knowledge') {
        if (channel !== 'api') throw unavailableRecord();
        return backup.history(actor, series, cursor);
      }
      return series.profile === 'current_edition' ? current.history(actor, series.id, cursor) : templates.history(actor, series, cursor);
    });
    register('getKnowledgeXmlSnapshot', async (input, actor, channel) => {
      const { series, row } = await privateExact(actor, input, channel);
      return snapshotMetadata(series, row, origin);
    });
    register('downloadKnowledgeXmlSnapshot', async (input, actor, channel) => download((await privateExact(actor, input, channel)).row, input));
    register('createKnowledgeXmlTemplate', ({ body, header }, actor) =>
      templates.create(actor, body as Parameters<typeof templates.create>[1], String(header['Idempotency-Key'])));
    register('getKnowledgeXmlTemplate', ({ path }, actor) => templates.get(actor, String(path.templateId)));
    register('reviseKnowledgeXmlTemplate', ({ path, body, header }, actor) =>
      templates.revise(actor, String(path.templateId), body as Parameters<typeof templates.revise>[2], String(header['Idempotency-Key'])));
    register('previewKnowledgeXmlTemplatePublication', ({ path, body, header }, actor) =>
      templates.preview(actor, String(path.templateId), body as Parameters<typeof templates.preview>[2], String(header['Idempotency-Key'])));
    register('setKnowledgeXmlTemplatePublication', ({ path, body, header }, actor) =>
      templates.publication(actor, String(path.templateId), body as Parameters<typeof templates.publication>[2], String(header['Idempotency-Key'])));
    ctx.effect(() => ops.register('previewPublicKnowledgeXml', async ({ query }) =>
      (await publicXml.refresh(query.shelves as PublicShelf[] | undefined)).metadata));
    ctx.effect(() => ops.register('downloadPublicKnowledgeXml', async input =>
      download((await publicXml.refresh(input.query.shelves as PublicShelf[] | undefined)).row, input)));
    ctx.effect(() => ops.register('listPublicKnowledgeXmlTemplates', ({ query }) =>
      templates.listPublic(teamseedInstallation.workspaceId, query.cursor as string | undefined)));
    ctx.effect(() => ops.register('downloadPublicKnowledgeXmlTemplate', async input =>
      download(await templates.publicDownload(teamseedInstallation.workspaceId, String(input.path.templateId)), input)));
    ctx.effect(() => ops.register('downloadPublicKnowledgeXmlSnapshot', async input => {
      const id = String(input.path.snapshotId);
      const row = await fetchSnapshot(pool, teamseedInstallation.workspaceId, id);
      const series = await fetchSeries(pool, row.workspace_id, row.series_id);
      return download(series.profile === 'template' ? await templates.publicExact(row.workspace_id, id) : await publicXml.exact(id), input);
    }));
  },
};
