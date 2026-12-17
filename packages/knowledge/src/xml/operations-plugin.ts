import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../../access/src/principal.ts';
import { participantOperation, type OperationInput, type OperationChannel } from '../../../runtime/src/operations.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { PublicShelf } from '../../../publication/src/shelves.ts';
import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import { templatesXml } from './templates.ts';
import { currentXml } from './current.ts';
import { publicCurrentXml } from './public.ts';
import { downloadSnapshot, fetchSeries, fetchSnapshot, seriesMetadata, snapshotMetadata, type XmlSnapshot } from './snapshots.ts';

export default definePlugin({
  inject: ['teamseedConfig','teamseedPool','teamseedPrincipals','teamseedInstallation','teamseedKnowledgeBackups','publishingExportStorage','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const { teamseedPool: pool, teamseedPrincipals, teamseedInstallation, teamseedKnowledgeBackups: backup } = ctx;
    const config = ctx.teamseedConfig;
    const artifacts = ctx.publishingExportStorage.xml;
    const origin = config.origin;
    const current = currentXml(ctx.publishingDataAccess, { pool, artifacts, origin, owner: teamseedPrincipals.knowledgeXmlOwner });
    const publicXml = publicCurrentXml(ctx.publishingDataAccess, pool, teamseedInstallation.workspaceId, config, artifacts);
    const templates = templatesXml(ctx.publishingDataAccess, pool, config, artifacts);
    const download = (row: XmlSnapshot, { header, query }: OperationInput) =>
      downloadSnapshot(artifacts, row, query.attachment === true, header['If-None-Match'] as string | undefined);
    const seriesScope = (actor: Principal, input: OperationInput) => fetchSeries(ctx.publishingDataAccess, pool, actor.workspaceId, String(input.path.seriesId));
    async function privateHead(actor: Principal, input: OperationInput, channel: OperationChannel) {
      const series = await seriesScope(actor, input);
      if (series.profile === 'current_edition') return current.refresh(actor, series.id);
      if (channel !== 'api') throw unavailableRecord();
      return { series, row: await (series.profile === 'historical_knowledge' ? backup.head(actor, series) : templates.privateSeries(actor, series)) };
    }
    async function privateExact(actor: Principal, input: OperationInput, channel: OperationChannel) {
      const row = await fetchSnapshot(ctx.publishingDataAccess, pool, actor.workspaceId, String(input.path.snapshotId));
      const series = await fetchSeries(ctx.publishingDataAccess, pool, actor.workspaceId, row.series_id);
      if (series.profile === 'current_edition') return current.exact(actor, row.id);
      if (channel !== 'api') throw unavailableRecord();
      await (series.profile === 'historical_knowledge' ? backup.head(actor, series) : templates.privateSeries(actor, series));
      return { series, row };
    }
    return { ctx, pool, teamseedPrincipals, teamseedInstallation, backup, config, artifacts, origin, current, publicXml, templates, download, seriesScope, privateHead, privateExact };
  }, {
      createCurrentKnowledgeXml: ({ current }) => participantOperation(({ body, header }, actor) =>
          current.create(actor, (body as { documentIds?: string[] }).documentIds, String(header['Idempotency-Key']))),
      listKnowledgeXmlSeries: ({ backup, current, templates }) => participantOperation(async ({ query }, actor, _key, channel) => {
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
      }),
      getKnowledgeXmlSeries: ({ origin, privateHead }) => participantOperation(async (input, actor, _key, channel) => {
          const { series, row } = await privateHead(actor, input, channel);
          return seriesMetadata(series, row, origin);
      }),
      downloadKnowledgeXmlSeries: ({ download, privateHead }) => participantOperation(async (input, actor, _key, channel) => {
          const { row } = await privateHead(actor, input, channel);
          if (!row) throw unavailableRecord();
          return download(row, input);
      }),
      listKnowledgeXmlSnapshots: ({ backup, current, templates, seriesScope }) => participantOperation(async (input, actor, _key, channel) => {
          const series = await seriesScope(actor, input);
          const cursor = input.query.cursor as string | undefined;
          if (series.profile === 'historical_knowledge') {
            if (channel !== 'api') throw unavailableRecord();
            return backup.history(actor, series, cursor);
          }
          return series.profile === 'current_edition' ? current.history(actor, series.id, cursor) : templates.history(actor, series, cursor);
      }),
      getKnowledgeXmlSnapshot: ({ origin, privateExact }) => participantOperation(async (input, actor, _key, channel) => {
          const { series, row } = await privateExact(actor, input, channel);
          return snapshotMetadata(series, row, origin);
      }),
      downloadKnowledgeXmlSnapshot: ({ download, privateExact }) => participantOperation(async (input, actor, _key, channel) => download((await privateExact(actor, input, channel)).row, input)),
      createKnowledgeXmlTemplate: ({ templates }) => participantOperation(({ body, header }, actor) =>
          templates.create(actor, body as Parameters<typeof templates.create>[1], String(header['Idempotency-Key']))),
      getKnowledgeXmlTemplate: ({ templates }) => participantOperation(({ path }, actor) => templates.get(actor, String(path.templateId))),
      reviseKnowledgeXmlTemplate: ({ templates }) => participantOperation(({ path, body, header }, actor) =>
          templates.revise(actor, String(path.templateId), body as Parameters<typeof templates.revise>[2], String(header['Idempotency-Key']))),
      previewKnowledgeXmlTemplatePublication: ({ templates }) => participantOperation(({ path, body, header }, actor) =>
          templates.preview(actor, String(path.templateId), body as Parameters<typeof templates.preview>[2], String(header['Idempotency-Key']))),
      setKnowledgeXmlTemplatePublication: ({ templates }) => participantOperation(({ path, body, header }, actor) =>
          templates.publication(actor, String(path.templateId), body as Parameters<typeof templates.publication>[2], String(header['Idempotency-Key']))),
      previewPublicKnowledgeXml: ({ publicXml }) => async ({ query }) =>
          (await publicXml.refresh(query.shelves as PublicShelf[] | undefined)).metadata,
      downloadPublicKnowledgeXml: ({ publicXml, download }) => async input =>
          download((await publicXml.refresh(input.query.shelves as PublicShelf[] | undefined)).row, input),
      listPublicKnowledgeXmlTemplates: ({ teamseedInstallation, templates }) => ({ query }) =>
          templates.listPublic(teamseedInstallation.workspaceId, query.cursor as string | undefined),
      downloadPublicKnowledgeXmlTemplate: ({ teamseedInstallation, templates, download }) => async input =>
          download(await templates.publicDownload(teamseedInstallation.workspaceId, String(input.path.templateId)), input),
      downloadPublicKnowledgeXmlSnapshot: ({ ctx, pool, teamseedInstallation, publicXml, templates, download }) => async input => {
          const id = String(input.path.snapshotId);
          const row = await fetchSnapshot(ctx.publishingDataAccess, pool, teamseedInstallation.workspaceId, id);
          const series = await fetchSeries(ctx.publishingDataAccess, pool, row.workspace_id, row.series_id);
          return download(series.profile === 'template' ? await templates.publicExact(row.workspace_id, id) : await publicXml.exact(id), input);
      },
    }),
});
