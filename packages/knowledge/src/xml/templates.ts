import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { KnowledgeXmlPolicy } from '@fractalsynapse/treeseed/xml/knowledge-operations';
import type { Principal } from '../../../access/src/principal.ts';
import { scopedCapability } from '../../../access/src/authority.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { IdempotencyConflict } from '../../../runtime/src/idempotency.ts';
import { hasWorkspaceMarkdownLinks } from '../../../publication/src/projection.ts';
import { readPublicProfile } from '../../../runtime/src/installation.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import { templateGraph, type TemplateInput } from './template-graph.ts';
import { xmlApiBase } from './snapshots.ts';
import { format } from './format.ts';

export function templatesXmlPolicy(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces' | 'identityConnections'>,
  config: LocalConfig): KnowledgeXmlPolicy<Principal>['templates'] {
  return {
    format, origin: config.origin, issuerOrigin: config.issuer.origin, apiBase: xmlApiBase, publicBase: '/api/v1/public/knowledge-xml/',
    referenceTime: () => visualReferenceTime() ?? new Date(),
    unavailable: unavailableRecord,
    problem: (status, code, message) => new OperationProblem(status, code, message),
    idempotencyConflict: message => new IdempotencyConflict(message),
    authorize(actor, publishing) {
      if (actor.kind !== 'human' || !scopedCapability(actor, 'authority:admin', null) ||
        (publishing && !scopedCapability(actor, 'publication:manage', null))) throw unavailableRecord();
    },
    graph: (db, actor, draft, at) => templateGraph(publishing, db, actor, draft as TemplateInput, at),
    publicOrigin: async db => (await readPublicProfile(publishing, db, config)).publicRecordOrigin,
    internalLink: markdown => hasWorkspaceMarkdownLinks(markdown) || markdown.includes('teamseed://'),
  };
}
