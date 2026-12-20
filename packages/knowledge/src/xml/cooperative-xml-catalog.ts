import type { Context } from 'cordis';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { KnowledgeXmlPolicy } from '@fractalsynapse/treeseed/xml/knowledge-operations';
import type { Principal } from '../../../access/src/principal.ts';
import type { OperationChannel } from '../../../runtime/src/operations.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { PublicShelf } from '../../../publication/src/shelves.ts';
import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import { templatesXml } from './templates.ts';
import { currentXml } from './current.ts';
import { publicCurrentXml } from './public.ts';
import { format } from './format.ts';
import { xmlApiBase } from './snapshots.ts';

function knowledgeXmlPolicy(ctx: Context): KnowledgeXmlPolicy<Principal> {
  const { publishingDatabase: pool, teamseedPrincipals, teamseedInstallation: { workspaceId }, teamseedConfig: config,
    publishingDataAccess: data, publishingWorkflows } = ctx;
  const artifacts = ctx.publishingExportStorage.xml;
  const origin = config.origin;
  const current = currentXml(data, { pool, artifacts, origin, owner: teamseedPrincipals.knowledgeXmlOwner }, publishingWorkflows.workspaceCurrentXml);
  const publicXml = publicCurrentXml(data, pool, workspaceId, config, artifacts, publishingWorkflows.publicCurrentXml);
  const templates = templatesXml(data, pool, config, artifacts, publishingWorkflows.workspaceTemplates);
  function requireApi(channel: OperationChannel) { if (channel !== 'api') throw unavailableRecord(); }
  return {
    workspaceId, origin, base: xmlApiBase, version: format.version, product: 'Teamseed',
    unavailable: unavailableRecord,
    mayListCurrent: actor => actor.capabilities.includes('knowledge:export'),
    mayListTemplates: actor => actor.capabilities.includes('knowledge:template_manage'),
    mayListHistorical: (actor, channel) => channel === 'api' && (actor.workspaceCapabilities ?? actor.capabilities).includes('knowledge:backup_read'),
    authorizeHistoricalChannel: requireApi,
    authorizePrivateRead: (_actor, _profile, channel) => requireApi(channel),
    current,
    templates: {
      ...templates,
      create: (actor, input, key) => templates.create(actor, input as Parameters<typeof templates.create>[1], key),
      revise: (actor, id, input, key) => templates.revise(actor, id, input as Parameters<typeof templates.revise>[2], key),
      preview: (actor, id, input, key) => templates.preview(actor, id, input as Parameters<typeof templates.preview>[2], key),
      publication: (actor, id, input, key) => templates.publication(actor, id, input as Parameters<typeof templates.publication>[2], key),
    },
    publicXml: { exact: publicXml.exact, refresh: shelves => publicXml.refresh(shelves as PublicShelf[] | undefined) },
  };
}

export default definePlugin({
  provides: ['knowledgeXmlPolicy'],
  inject: ['publishingDatabase', 'teamseedPrincipals', 'teamseedInstallation', 'teamseedConfig', 'publishingDataAccess', 'publishingExportStorage', 'publishingWorkflows'],
  apply(ctx) { ctx.provide('knowledgeXmlPolicy', knowledgeXmlPolicy(ctx)); },
});
