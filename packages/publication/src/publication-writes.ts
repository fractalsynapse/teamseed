import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { ReleaseRow, Series } from '@fractalsynapse/treeseed/publishing/releases';
import type { ReleaseService } from '@fractalsynapse/treeseed/publishing/release-service';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { conflict, membershipPage, requireReason, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import { commitIntent, type Json } from '../../runtime/src/idempotency.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord, type PublicationReviewReason } from '../../runtime/src/problem.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { type ExpiredPublicationPreview, type PreviewSourceDetails, type ProjectionInput, type PublicationCandidate, type PublicationListEntry,
  type PublicationPreview, type PublicationWithdrawalReceipt, type PublishedRecord, type PublicTarget, type SavedPublicationPreview, sourceTarget } from './editions.ts';
import { readPublicSnapshot } from './public-records.ts';
import { renderPublicationSource } from './projection.ts';

type PublicationRow = ReleaseRow<ProjectionInput>;
const scope = (actor: Principal) => ({ workspaceId: actor.workspaceId, actorId: actor.id });

function seriesFor(source: PublicationCandidate['source'], slug: string): Series {
  const target = sourceTarget(source);
  return { kind: target.kind, id: target.id, slug, versionId: target.versionId ?? null };
}

type Snapshot = Awaited<ReturnType<typeof readPublicSnapshot>>;
type Capability = 'publication:manage' | 'publication:withdraw';

function allowPublisher(actor: Principal, capability: Capability) {
  if (actor.kind !== 'human' || !scopedCapability(actor, capability, null)) throw unavailableRecord();
}

function reviewConflict(reason: PublicationReviewReason, message: string) {
  return new OperationProblem(409, 'transition_conflict', message, { publicationReviewReason: reason });
}

function projectSourceDetails(details: PreviewSourceDetails, snapshot: Snapshot, edition: SavedPublicationPreview['edition'], adopted?: PublicTarget) {
  const linked = details.decisionRecordedAt && adopted && snapshot.resolve(adopted, true);
  if (!linked || !linked.edition.documentType || !linked.edition.editionNumber
    || !edition.links.some(({ path }) => path === linked.edition.editionPath)) return details;
  return { ...details, adoptedPublicEdition: { documentType: linked.edition.documentType,
    editionNumber: linked.edition.editionNumber, path: linked.edition.editionPath } };
}

const transactionTime = (releases: ReleaseService, db: Executor, at = visualReferenceTime()) => releases.publicationTime(db, at);

async function review(publishing: Pick<PublishingDataAccess, 'reader'>, releases: ReleaseService, db: Executor, actor: Principal, input: PublicationCandidate, rendered: Awaited<ReturnType<typeof renderPublicationSource>>) {
  const { projection, blockers, sourceDetails } = rendered;
  const conflict = await releases.publicationAddressConflict(db, actor.workspaceId, seriesFor(input.source, input.slug));
  if (conflict === 'slug_assigned') blockers.push('This public address is already assigned. Choose another address.');
  else if (conflict === 'source_assigned') blockers.push('This record already has a public address. Use its existing address for the next edition.');
  else if (conflict === 'edition_recorded') blockers.push('This exact edition already has a publication record.');
  const snapshot = await readPublicSnapshot(publishing, db, actor.workspaceId);
  const edition = { ...snapshot.project(projection, true), publishedAt: null };
  const { digest } = releases.projectedReview({ projection, edition, blockers } as Json, blockers, 'sha256:');
  return { projection, edition, digest, blockers, sourceDetails: projectSourceDetails(sourceDetails, snapshot, edition, projection.targets[0]) };
}

async function savedPreview(releases: ReleaseService, db: Executor, actor: Principal, id: string) {
  allowPublisher(actor, 'publication:manage');
  const row = await releases.findReview<SavedPublicationPreview>(db, scope(actor), id);
  if (!row) throw unavailableRecord();
  return row;
}

async function resolvePreview(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces'>, releases: ReleaseService, db: Executor, actor: Principal, id: string, at?: Date) {
  const row = await savedPreview(releases, db, actor, id);
  const now = await transactionTime(releases, db, at);
  const { sourceDetails, projection } = await renderPublicationSource(publishing, db, actor, { slug: row.preview.edition.slug, source: row.preview.source }, now, true);
  return { ...row, sourceDetails, adopted: projection.source.kind === 'decision' ? projection.targets[0] : undefined, expired: row.expires_at <= now };
}

async function publishedFromPreview(publishing: Pick<PublishingDataAccess, 'reader'>, releases: ReleaseService, db: Executor, workspace: string, previewId: string) {
  const row = await releases.findReleaseFromReview<ProjectionInput>(db, workspace, previewId);
  return row && !row.withdrawn_at ? projectRecord(await readPublicSnapshot(publishing, db, workspace), row) : null;
}

async function projectPreview(publishing: Pick<PublishingDataAccess, 'reader'>, releases: ReleaseService, db: Executor, workspace: string, { preview, sourceDetails, adopted }: Awaited<ReturnType<typeof resolvePreview>>): Promise<PublicationPreview> {
  const row = await releases.findReleaseFromReview<ProjectionInput>(db, workspace, preview.id);
  const snapshot = await readPublicSnapshot(publishing, db, workspace);
  const publication = row && !row.withdrawn_at && snapshot.eligible.some(({ id }) => id === row.id) ? projectRecord(snapshot, row) : null;
  const publicSeriesState = publication ? (snapshot.current.get(publication.edition.slug)?.id === publication.id ? 'current' as const : 'earlier' as const) : undefined;
  return { ...preview, sourceDetails: projectSourceDetails(sourceDetails, snapshot, preview.edition, adopted), publication,
    ...(publicSeriesState && { publicSeriesState }), canPublish: !row && preview.canPublish,
    blockers: row?.withdrawn_at ? [...preview.blockers, 'This exact edition was withdrawn.'] : preview.blockers };
}

export async function getPublicationPreview(publishing: Pick<PublishingDataAccess, 'readProjection' | 'reader' | 'releases' | 'versions' | 'workspaces'>, db: Executor, actor: Principal, id: string, at?: Date, releases = publishing.releases) {
  const resolved = await resolvePreview(publishing, releases, db, actor, id, at);
  if (resolved.expired) {
    const { source, expiresAt, edition: { title, editionNumber, slug, editionPath } } = resolved.preview;
    const recovery: ExpiredPublicationPreview = { id, source, expiresAt, title, editionNumber, slug, editionPath, sourceDetails: resolved.sourceDetails };
    throw new ExpiredRecord(recovery);
  }
  return projectPreview(publishing, releases, db, actor.workspaceId, resolved);
}

export function createPublicationPreview(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'reader' | 'releases' | 'versions' | 'workspaces'>, pool: Pool, actor: Principal, input: PublicationCandidate, key: string, at?: Date, releases = publishing.releases) {
  const source = sourceTarget(input.source);
  return commitIntent<PublicationPreview>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: source.id, operationId: 'createPublicationPreview', idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize() { allowPublisher(actor, 'publication:manage'); },
    async replay(db, result) {
      const resolved = await resolvePreview(publishing, releases, db, actor, result.id, at);
      if (resolved.expired) throw reviewConflict('preview_expired', 'This preview expired. Create a fresh preview to review the edition.');
      return projectPreview(publishing, releases, db, actor.workspaceId, resolved);
    },
    execute(db) {
      return releases.stageReleaseReview(db, scope(actor), `preview_${randomUUID()}`, at ?? visualReferenceTime(), async ({ id, now, expiresAt }) => {
        const { edition, digest, blockers, sourceDetails } = await review(publishing, releases, db, actor, input,
          await renderPublicationSource(publishing, db, actor, input, now, true));
        const preview: SavedPublicationPreview = { id, source: input.source, edition, digest,
          createdAt: now.toISOString(), expiresAt: expiresAt.toISOString(), canPublish: blockers.length === 0, blockers };
        return { review: preview, result: { ...preview, sourceDetails, publication: null } };
      });
    },
  });
}

function projectRecord(snapshot: Snapshot, row: PublicationRow): PublishedRecord {
  return { id: row.id, source: row.payload.source, edition: { ...snapshot.project(row.payload, true), publishedAt: row.created_at.toISOString() },
    state: row.withdrawn_at ? 'withdrawn' : 'published' };
}

export function publishEdition(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'reader' | 'releases' | 'versions' | 'workspaces'>, pool: Pool, actor: Principal, previewId: string, input: { digest: string }, key: string, at?: Date, releases = publishing.releases) {
  return commitIntent<PublishedRecord>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: previewId, operationId: 'publishEdition', idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(db, replay) {
      const { preview } = await savedPreview(releases, db, actor, previewId);
      if (replay) await renderPublicationSource(publishing, db, actor, { slug: preview.edition.slug, source: preview.source }, await transactionTime(releases, db, at));
    },
    async execute(db) {
      await releases.lockReleases(db, actor.workspaceId);
      const { preview, expires_at } = await savedPreview(releases, db, actor, previewId);
      const { slug } = preview.edition;
      const target = sourceTarget(preview.source);
      if (target.kind === 'document') {
        // Binding adoption acquires the same book row lock before applying the governing version.
        await publishing.versions.lockWorkspaceDocument(db, actor.workspaceId, target.id);
      }
      const now = await transactionTime(releases, db, at);
      const source = preview.source;
      const rendered = await renderPublicationSource(publishing, db, actor, { slug, source }, now);
      return releases.confirmRelease({
        saved: preview, expiresAt: expires_at, now, digest: input.digest,
        async existing() { return await publishedFromPreview(publishing, releases, db, actor.workspaceId, previewId) ?? undefined; },
        project: () => review(publishing, releases, db, actor, { source, slug }, rendered),
        reject(reason, message) { throw reviewConflict(reason, message); },
        async commit(projection) {
          const saved = await releases.saveRelease(db, scope(actor), {
            id: `publication_${randomUUID()}`, series: seriesFor(source, slug), reviewId: previewId, projection, now,
          });
          const record = projectRecord(await readPublicSnapshot(publishing, db, actor.workspaceId), saved);
          if (source.kind === 'document') await appendWorkEvent(db, actor.workspaceId, actor.id, {
            event: 'publication.published', result: 'published', documentId: source.documentId,
            target: { kind: 'publication', id: record.id, versionId: source.versionId },
            notice: { topic: 'publication', title: record.edition.title,
              path: sitePath('document-version', { documentId: source.documentId, versionId: source.versionId }), capability: 'knowledge:read' },
          });
          return record;
        },
      });
    },
  });
}

export function listPublications(publishing: Pick<PublishingDataAccess, 'reader' | 'releases'>, pool: Pool, actor: Principal, input: PageInput, releases = publishing.releases) {
  allowPublisher(actor, 'publication:manage');
  return inTransaction(pool, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    return membershipPage<PublicationListEntry>(db, actor, input, ['publications'], async (after, limit) => {
      const rows = await releases.listReleases<ProjectionInput>(db, actor.workspaceId, { after: after ?? undefined, limit });
      const snapshot = await readPublicSnapshot(publishing, db, actor.workspaceId);
      return rows.map((row) => ({
        ...projectRecord(snapshot, row),
        publicSeriesState: row.withdrawn_at ? 'withdrawn' : snapshot.current.get(row.payload.edition.slug)?.id === row.id ? 'current' : 'earlier',
        withdrawnAt: row.withdrawn_at?.toISOString() ?? null,
      }));
    });
  });
}

export function withdrawEdition(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'reader' | 'releases'>, pool: Pool, actor: Principal, id: string, input: { versionId: string | null; reason: string }, key: string, at?: Date, releases = publishing.releases) {
  const reason = requireReason(input.reason);
  return commitIntent<PublicationWithdrawalReceipt>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: id, operationId: 'withdrawEdition', idempotencyKey: key,
    normalizedInput: { ...input, reason },
  }, {
    async authorize() { allowPublisher(actor, 'publication:withdraw'); },
    async replay(db, receipt) {
      if (receipt.withdrawnAt) return receipt;
      const row = await releases.findRelease(db, actor.workspaceId, id);
      if (!row?.withdrawn_at) throw unavailableRecord();
      return { ...receipt, withdrawnAt: row.withdrawn_at.toISOString() };
    },
    async execute(db) {
      await releases.lockReleases(db, actor.workspaceId);
      const row = await releases.findRelease<ProjectionInput>(db, actor.workspaceId, id);
      if (!row) throw unavailableRecord();
      if (row.payload.edition.versionId !== input.versionId || row.withdrawn_at) throw conflict('Reopen Publications and review the exact published edition.');
      const now = await transactionTime(releases, db, at);
      const updated = await releases.withdrawRelease<ProjectionInput>(db, scope(actor), id, now, reason);
      if (!updated) throw conflict('Reopen Publications and review the exact published edition.');
      return { ...projectRecord(await readPublicSnapshot(publishing, db, actor.workspaceId), updated), state: 'withdrawn', withdrawnAt: now.toISOString() };
    },
  });
}
