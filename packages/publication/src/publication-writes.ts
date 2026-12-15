import { reviewDigest } from '@fractalsynapse/treeseed/editions';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { conflict, membershipPage, requireReason, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import { commitIntent, type Json } from '../../runtime/src/idempotency.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord, type PublicationReviewReason } from '../../runtime/src/problem.ts';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { type ExpiredPublicationPreview, type PreviewSourceDetails, type ProjectionInput, type PublicationCandidate, type PublicationListEntry,
  type PublicationPreview, type PublicationWithdrawalReceipt, type PublishedRecord, type PublicTarget, type SavedPublicationPreview, sourceTarget } from './editions.ts';
import { readPublicSnapshot } from './public-records.ts';
import { renderPublicationSource } from './projection.ts';

const previewLifetime = 30 * 60 * 1000;
type PreviewRow = { preview: SavedPublicationPreview; expires_at: Date };
type PublicationRow = { id: string; payload: ProjectionInput; created_at: Date; withdrawn_at: Date | null };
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

async function lockPublication(db: PoolClient, actor: Principal) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify(['publication', actor.workspaceId])]);
}

async function transactionTime(db: Executor, at = visualReferenceTime()) {
  if (at) return at;
  const { rows: [row] } = await db.query<{ time: Date }>('SELECT clock_timestamp() AS time');
  return row.time;
}

async function review(db: Executor, actor: Principal, input: PublicationCandidate, rendered: Awaited<ReturnType<typeof renderPublicationSource>>) {
  const { projection, blockers, sourceDetails } = rendered;
  const source = sourceTarget(input.source);
  const { rows } = await db.query<{ slug: string; source_kind: string; source_id: string; edition_recorded: boolean }>(`
    SELECT s.slug, s.source_kind, s.source_id, EXISTS (
      SELECT 1 FROM publications p WHERE p.workspace_id = s.workspace_id AND p.slug = s.slug
        AND p.version_id IS NOT DISTINCT FROM $5
    ) AS edition_recorded
    FROM publication_series s
    WHERE s.workspace_id = $1 AND (s.slug = $2 OR (s.source_kind, s.source_id) = ($3, $4))
    UNION ALL SELECT slug, 'imported', id, false FROM imported_public_editions WHERE workspace_id = $1 AND slug = $2
  `, [actor.workspaceId, input.slug, source.kind, source.id, source.versionId ?? null]);
  if (rows.some((row) => row.slug === input.slug && (row.source_kind !== source.kind || row.source_id !== source.id))) {
    blockers.push('This public address is already assigned. Choose another address.');
  } else if (rows.some((row) => row.slug !== input.slug)) {
    blockers.push('This record already has a public address. Use its existing address for the next edition.');
  } else if (rows.some((row) => row.edition_recorded)) {
    blockers.push('This exact edition already has a publication record.');
  }
  const snapshot = await readPublicSnapshot(db, actor.workspaceId);
  const edition = { ...snapshot.project(projection, true), publishedAt: null };
  const digest = reviewDigest({ projection, edition, blockers } as Json, 'sha256:');
  return { projection, edition, digest, blockers, sourceDetails: projectSourceDetails(sourceDetails, snapshot, edition, projection.targets[0]) };
}

async function savedPreview(db: Executor, actor: Principal, id: string) {
  allowPublisher(actor, 'publication:manage');
  const { rows: [row] } = await db.query<PreviewRow>(`SELECT preview, expires_at FROM publication_previews
    WHERE workspace_id = $1 AND creator_id = $2 AND id = $3`, [actor.workspaceId, actor.id, id]);
  if (!row) throw unavailableRecord();
  return row;
}

async function resolvePreview(db: Executor, actor: Principal, id: string, at?: Date) {
  const row = await savedPreview(db, actor, id);
  const now = await transactionTime(db, at);
  const { sourceDetails, projection } = await renderPublicationSource(db, actor, { slug: row.preview.edition.slug, source: row.preview.source }, now, true);
  return { ...row, sourceDetails, adopted: projection.source.kind === 'decision' ? projection.targets[0] : undefined, expired: row.expires_at <= now };
}

async function publishedFromPreview(db: Executor, workspace: string, previewId: string) {
  const { rows: [row] } = await db.query<PublicationRow>(`SELECT * FROM publications
    WHERE workspace_id = $1 AND preview_id = $2 AND withdrawn_at IS NULL`, [workspace, previewId]);
  return row ? projectRecord(await readPublicSnapshot(db, workspace), row) : null;
}

async function projectPreview(db: Executor, workspace: string, { preview, sourceDetails, adopted }: Awaited<ReturnType<typeof resolvePreview>>): Promise<PublicationPreview> {
  const { rows: [row] } = await db.query<PublicationRow>(`SELECT * FROM publications
    WHERE workspace_id = $1 AND preview_id = $2`, [workspace, preview.id]);
  const snapshot = await readPublicSnapshot(db, workspace);
  const publication = row && !row.withdrawn_at && snapshot.eligible.some(({ id }) => id === row.id) ? projectRecord(snapshot, row) : null;
  const publicSeriesState = publication ? (snapshot.current.get(publication.edition.slug)?.id === publication.id ? 'current' as const : 'earlier' as const) : undefined;
  return { ...preview, sourceDetails: projectSourceDetails(sourceDetails, snapshot, preview.edition, adopted), publication,
    ...(publicSeriesState && { publicSeriesState }), canPublish: !row && preview.canPublish,
    blockers: row?.withdrawn_at ? [...preview.blockers, 'This exact edition was withdrawn.'] : preview.blockers };
}

export async function getPublicationPreview(db: Executor, actor: Principal, id: string, at?: Date) {
  const resolved = await resolvePreview(db, actor, id, at);
  if (resolved.expired) {
    const { source, expiresAt, edition: { title, editionNumber, slug, editionPath } } = resolved.preview;
    const recovery: ExpiredPublicationPreview = { id, source, expiresAt, title, editionNumber, slug, editionPath, sourceDetails: resolved.sourceDetails };
    throw new ExpiredRecord(recovery);
  }
  return projectPreview(db, actor.workspaceId, resolved);
}

export function createPublicationPreview(pool: Pool, actor: Principal, input: PublicationCandidate, key: string, at?: Date) {
  const source = sourceTarget(input.source);
  return commitIntent<PublicationPreview>(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: source.id, operationId: 'createPublicationPreview', idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize() { allowPublisher(actor, 'publication:manage'); },
    async replay(db, result) {
      const resolved = await resolvePreview(db, actor, result.id, at);
      if (resolved.expired) throw reviewConflict('preview_expired', 'This preview expired. Create a fresh preview to review the edition.');
      return projectPreview(db, actor.workspaceId, resolved);
    },
    async execute(db) {
      await lockPublication(db, actor);
      const now = await transactionTime(db, at);
      const { edition, digest, blockers, sourceDetails } = await review(db, actor, input, await renderPublicationSource(db, actor, input, now, true));
      const expiresAt = new Date(now.getTime() + previewLifetime).toISOString();
      const preview: SavedPublicationPreview = { id: `preview_${randomUUID()}`, source: input.source, edition, digest,
        createdAt: now.toISOString(), expiresAt, canPublish: blockers.length === 0, blockers };
      await db.query('INSERT INTO publication_previews (id, workspace_id, creator_id, preview, expires_at) VALUES ($1,$2,$3,$4,$5)',
        [preview.id, actor.workspaceId, actor.id, JSON.stringify(preview), expiresAt]);
      return { ...preview, sourceDetails, publication: null };
    },
  });
}

function projectRecord(snapshot: Snapshot, row: PublicationRow): PublishedRecord {
  return { id: row.id, source: row.payload.source, edition: { ...snapshot.project(row.payload, true), publishedAt: row.created_at.toISOString() },
    state: row.withdrawn_at ? 'withdrawn' : 'published' };
}

async function audit(db: Executor, actor: Principal, id: string, operation: 'published' | 'withdrawn', now: Date, reason?: string) {
  await db.query('INSERT INTO publication_audit (id, publication_id, operation, actor_id, recorded_at, reason) VALUES ($1,$2,$3,$4,$5,$6)',
    [`audit_${randomUUID()}`, id, operation, actor.id, now, reason ?? null]);
}

export function publishEdition(pool: Pool, actor: Principal, previewId: string, input: { digest: string }, key: string, at?: Date) {
  return commitIntent<PublishedRecord>(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: previewId, operationId: 'publishEdition', idempotencyKey: key, normalizedInput: input,
  }, {
    async authorize(db, replay) {
      const { preview } = await savedPreview(db, actor, previewId);
      if (replay) await renderPublicationSource(db, actor, { slug: preview.edition.slug, source: preview.source }, await transactionTime(db, at));
    },
    async execute(db) {
      await lockPublication(db, actor);
      const { preview, expires_at } = await savedPreview(db, actor, previewId);
      const { slug, versionId } = preview.edition;
      const target = sourceTarget(preview.source);
      if (target.kind === 'document') {
        // Binding adoption acquires the same book row lock before applying the governing version.
        await db.query('SELECT id FROM governance_books WHERE id = $1 AND workspace_id = $2 FOR UPDATE', [target.id, actor.workspaceId]);
      }
      const now = await transactionTime(db, at);
      const source = preview.source;
      const rendered = await renderPublicationSource(db, actor, { slug, source }, now);
      if (expires_at <= now) throw reviewConflict('preview_expired', 'This preview expired. Create a fresh preview to review the edition.');
      if (preview.digest !== input.digest || !preview.canPublish) {
        throw reviewConflict('review_required', 'Review a fresh preview before publishing this edition.');
      }
      const existing = await publishedFromPreview(db, actor.workspaceId, previewId);
      if (existing) return existing;
      const { projection, digest, blockers } = await review(db, actor, { source, slug }, rendered);
      if (digest !== preview.digest) throw reviewConflict('projection_changed', 'The public projection changed. Review a fresh preview before publishing.');
      if (blockers.length) throw reviewConflict('review_required', 'Resolve the blockers and review a fresh preview before publishing.');
      await db.query(`INSERT INTO publication_series (workspace_id, slug, source_kind, source_id) VALUES ($1,$2,$3,$4)
        ON CONFLICT (workspace_id, slug) DO NOTHING`, [actor.workspaceId, slug, target.kind, target.id]);
      const { rows: [saved] } = await db.query<PublicationRow>(`INSERT INTO publications
        (id, workspace_id, slug, version_id, preview_id, payload, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [`publication_${randomUUID()}`, actor.workspaceId, slug, versionId, previewId, JSON.stringify(projection), now]);
      await audit(db, actor, saved.id, 'published', now);
      const record = projectRecord(await readPublicSnapshot(db, actor.workspaceId), saved);
      if (source.kind === 'document') await appendWorkEvent(db, actor.workspaceId, actor.id, {
        event: 'publication.published', result: 'published', documentId: source.documentId,
        target: { kind: 'publication', id: record.id, versionId: source.versionId },
        notice: { topic: 'publication', title: record.edition.title,
          path: sitePath('document-version', { documentId: source.documentId, versionId: source.versionId }), capability: 'knowledge:read' },
      });
      return record;
    },
  });
}

export function listPublications(pool: Pool, actor: Principal, input: PageInput) {
  allowPublisher(actor, 'publication:manage');
  return inTransaction(pool, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    return membershipPage<PublicationListEntry>(db, actor, input, ['publications'], async (after, limit) => {
      const { rows } = await db.query<PublicationRow>(`SELECT p.* FROM publications p
        LEFT JOIN publications previous ON previous.id = $2 AND previous.workspace_id = $1
        WHERE p.workspace_id = $1 AND (previous.id IS NULL OR p.publication_sequence < previous.publication_sequence)
        ORDER BY p.publication_sequence DESC LIMIT $3`, [actor.workspaceId, after, limit]);
      const snapshot = await readPublicSnapshot(db, actor.workspaceId);
      return rows.map((row) => ({
        ...projectRecord(snapshot, row),
        publicSeriesState: row.withdrawn_at ? 'withdrawn' : snapshot.current.get(row.payload.edition.slug)?.id === row.id ? 'current' : 'earlier',
        withdrawnAt: row.withdrawn_at?.toISOString() ?? null,
      }));
    });
  });
}

export function withdrawEdition(pool: Pool, actor: Principal, id: string, input: { versionId: string | null; reason: string }, key: string, at?: Date) {
  const reason = requireReason(input.reason);
  return commitIntent<PublicationWithdrawalReceipt>(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: id, operationId: 'withdrawEdition', idempotencyKey: key,
    normalizedInput: { ...input, reason },
  }, {
    async authorize() { allowPublisher(actor, 'publication:withdraw'); },
    async replay(db, receipt) {
      if (receipt.withdrawnAt) return receipt;
      const { rows: [row] } = await db.query<{ withdrawn_at: Date }>(
        'SELECT withdrawn_at FROM publications WHERE id = $1 AND workspace_id = $2', [id, actor.workspaceId]);
      if (!row?.withdrawn_at) throw unavailableRecord();
      return { ...receipt, withdrawnAt: row.withdrawn_at.toISOString() };
    },
    async execute(db) {
      await lockPublication(db, actor);
      const { rows: [row] } = await db.query<PublicationRow>('SELECT * FROM publications WHERE id = $1 AND workspace_id = $2', [id, actor.workspaceId]);
      if (!row) throw unavailableRecord();
      if (row.payload.edition.versionId !== input.versionId || row.withdrawn_at) throw conflict('Reopen Publications and review the exact published edition.');
      const now = await transactionTime(db, at);
      const { rows: [updated] } = await db.query<PublicationRow>('UPDATE publications SET withdrawn_at = $2 WHERE id = $1 RETURNING *', [id, now]);
      await audit(db, actor, id, 'withdrawn', now, reason);
      return { ...projectRecord(await readPublicSnapshot(db, actor.workspaceId), updated), state: 'withdrawn', withdrawnAt: now.toISOString() };
    },
  });
}
