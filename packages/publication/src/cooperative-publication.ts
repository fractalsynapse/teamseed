import type { Pool, PoolClient } from 'pg';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { ReleaseService } from '@fractalsynapse/treeseed/publishing/release-service';
import { recordPublication } from '@fractalsynapse/treeseed/publishing/record-publication';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { conflict, membershipPageErrors, requireReason, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { type PreviewSourceDetails, type ProjectionInput, type PublicationCandidate, type PublicationSource, type PublicBook,
  type PublishedRecord, type PublicTarget, type SavedPublicationPreview, sourceTarget } from './editions.ts';
import { readPublicSnapshot } from './public-records.ts';
import { renderPublicationSource } from './projection.ts';

type Snapshot = Awaited<ReturnType<typeof readPublicSnapshot>>;
type Reader = {
  snapshot: Snapshot;
  project(projection: ProjectionInput): Omit<PublicBook, 'publishedAt'>;
  eligible(id: string): boolean;
  current(slug: string): string | undefined;
};

function sourceDetails(details: PreviewSourceDetails, snapshot: Snapshot, edition: Pick<SavedPublicationPreview['edition'], 'links'>, adopted?: PublicTarget) {
  const linked = details.decisionRecordedAt && adopted && snapshot.resolve(adopted, true);
  if (!linked || !linked.edition.documentType || !linked.edition.editionNumber
    || !edition.links.some(({ path }) => path === linked.edition.editionPath)) return details;
  return { ...details, adoptedPublicEdition: { documentType: linked.edition.documentType,
    editionNumber: linked.edition.editionNumber, path: linked.edition.editionPath } };
}

type PublicationData = Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'reader' | 'releases' | 'versions' | 'workspaces'>;

export function cooperativePublication(data: PublicationData, pool: Pool, releases: ReleaseService = data.releases, create = recordPublication) {
  return create<Principal, PublicationSource, Omit<PublicBook, 'publishedAt'>, ProjectionInput, PreviewSourceDetails, Reader>(data, pool, releases, {
    series(source, slug) {
      const target = sourceTarget(source);
      return { kind: target.kind, id: target.id, slug, versionId: target.versionId ?? null };
    },
    authorize(actor, action) {
      const capability = action === 'withdraw' ? 'publication:withdraw' : 'publication:manage';
      if (actor.kind !== 'human' || !scopedCapability(actor, capability, null)) throw unavailableRecord();
    },
    render: (db, actor, input, at, preview) => renderPublicationSource(data, db, actor, input, at, preview),
    async reader(db, workspace) {
      const snapshot = await readPublicSnapshot(data, db, workspace);
      return { snapshot, project: projection => snapshot.project(projection, true),
        eligible: id => snapshot.eligible.some(entry => entry.id === id),
        current: slug => snapshot.current.get(slug)?.id };
    },
    sourceDetails(details, { snapshot }, edition, projection) {
      return sourceDetails(details, snapshot, edition, projection.targets[0]);
    },
    async onPublish(db: PoolClient, actor, record: PublishedRecord) {
      const { source } = record;
      if (source.kind !== 'document') return;
      await appendWorkEvent(db, actor.workspaceId, actor.id, {
        event: 'publication.published', result: 'published', documentId: source.documentId,
        target: { kind: 'publication', id: record.id, versionId: source.versionId },
        notice: { topic: 'publication', title: record.edition.title,
          path: sitePath('document-version', { documentId: source.documentId, versionId: source.versionId }), capability: 'knowledge:read' },
      });
    },
    referenceTime: visualReferenceTime,
    requireReason,
    unavailable: unavailableRecord,
    expired: recovery => new ExpiredRecord(recovery),
    reviewConflict: (reason, message) => new OperationProblem(409, 'transition_conflict', message, { publicationReviewReason: reason }),
    withdrawalConflict: () => conflict('Reopen Publications and review the exact published edition.'),
    idempotencyConflict: message => new IdempotencyConflict(message),
    pageErrors: membershipPageErrors,
  });
}

export function createPublicationPreview(data: PublicationData, pool: Pool, actor: Principal, input: PublicationCandidate, key: string, at?: Date) {
  return cooperativePublication(data, pool).stage(actor, input, key, at);
}

export function getPublicationPreview(data: PublicationData, db: Executor, actor: Principal, id: string, at?: Date) {
  // Preview only reads through its supplied transaction.
  return cooperativePublication(data, db as Pool).preview(db, actor, id, at);
}

export function publishEdition(data: PublicationData, pool: Pool, actor: Principal, id: string, input: { digest: string }, key: string, at?: Date) {
  return cooperativePublication(data, pool).publish(actor, id, input, key, at);
}

export function listPublications(data: PublicationData, pool: Pool, actor: Principal, input: PageInput) {
  return cooperativePublication(data, pool).history(actor, input);
}

export function withdrawEdition(data: PublicationData, pool: Pool, actor: Principal, id: string, input: { versionId: string | null; reason: string }, key: string, at?: Date) {
  return cooperativePublication(data, pool).withdraw(actor, id, input, key, at);
}
