import type { Context } from 'cordis';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { KnowledgeXmlPolicy } from '@fractalsynapse/treeseed/xml/knowledge-operations';
import type { Principal } from '../../../access/src/principal.ts';
import type { OperationChannel } from '../../../runtime/src/operations.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { templatesXmlPolicy } from './templates.ts';
import { currentXmlPolicy } from './current.ts';
import { publicCurrentXmlPolicy } from './public.ts';
import { format } from './format.ts';
import { xmlApiBase } from './snapshots.ts';

function knowledgeXmlPolicy(ctx: Context): KnowledgeXmlPolicy<Principal> {
  const { teamseedPrincipals, teamseedInstallation: { workspaceId }, teamseedConfig: config, publishingDataAccess: data } = ctx;
  function requireApi(channel: OperationChannel) { if (channel !== 'api') throw unavailableRecord(); }
  return {
    workspaceId, origin: config.origin, format, base: xmlApiBase, version: format.version, product: 'Teamseed',
    unavailable: unavailableRecord,
    mayListCurrent: actor => actor.capabilities.includes('knowledge:export'),
    mayListTemplates: actor => actor.capabilities.includes('knowledge:template_manage'),
    mayListHistorical: (actor, channel) => channel === 'api' && (actor.workspaceCapabilities ?? actor.capabilities).includes('knowledge:backup_read'),
    authorizeHistoricalChannel: requireApi,
    authorizePrivateRead: (_actor, _profile, channel) => requireApi(channel),
    current: currentXmlPolicy(data, teamseedPrincipals.knowledgeXmlOwner),
    templates: templatesXmlPolicy(data, config),
    publicXml: publicCurrentXmlPolicy(data, workspaceId, config),
  };
}

export default definePlugin({
  provides: ['knowledgeXmlPolicy'],
  inject: ['teamseedPrincipals', 'teamseedInstallation', 'teamseedConfig', 'publishingDataAccess'],
  apply(ctx) { ctx.provide('knowledgeXmlPolicy', knowledgeXmlPolicy(ctx)); },
});
