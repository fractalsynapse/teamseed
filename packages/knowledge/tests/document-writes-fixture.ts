import type { Pool } from 'pg';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { createWorkspaceDocument, reviseWorkspaceDocument } from '@fractalsynapse/treeseed/knowledge/document-workflow';
import type { Principal } from '../../access/src/principal.ts';
import { documentCreationPolicy, documentRevisionPolicy, type NewBook, type DraftVersion } from '../src/drafting.ts';
import type { AuthorizeDraftReview } from '../src/draft-review.ts';

export function createBook(publishing: PublishingDataAccess, pool: Pool, actor: Principal, input: NewBook, key: string) {
  return createWorkspaceDocument(publishing, pool, { actorId: actor.id, workspaceId: actor.workspaceId }, input, key,
    documentCreationPolicy(publishing, actor, input));
}

export function createEdition(publishing: PublishingDataAccess, pool: Pool, actor: Principal, id: string, input: DraftVersion, key: string,
  authorizeDraftReview?: AuthorizeDraftReview) {
  return reviseWorkspaceDocument(publishing, publishing.versions, pool,
    { actorId: actor.id, workspaceId: actor.workspaceId, teams: actor.teamIds }, id, input, key,
    documentRevisionPolicy(publishing, actor, id, input, authorizeDraftReview));
}
