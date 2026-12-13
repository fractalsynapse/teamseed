import type { Context } from 'cordis';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { mkdir } from 'node:fs/promises';
import { expandPath } from '../../contracts/src/path.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { readBooks } from './books.ts';
import { pageBooks } from './library.ts';
import { createBook, createEdition } from './drafting.ts';
import { compareEditions, readHistory } from './history.ts';
import { localArtifacts } from './artifacts.ts';
import { createExports } from './exports.ts';
import { projectBook, projectEdition, projectRelationships } from './projection.ts';
import { readableDraftReview } from './draft-review.ts';

export const knowledgePlugin = {
  inject: ['teamseedOperations', 'teamseedPool', 'teamseedAuthorizeDraftReview', 'teamseedReadDraftProposalHandoff', 'teamseedInstallation'],
  async apply(ctx: Context, config: LocalConfig) {
    const operations = ctx.teamseedOperations;
    const pool = ctx.teamseedPool;
    const directory = process.env.TEAMSEED_EXPORT_DIRECTORY ?? '.teamseed/exports';
    await mkdir(directory, { recursive: true });
    const download = operations.contracts.operations.get('downloadKnowledgeExport');
    const template = operations.contracts.resources.knowledge_export.uriTemplate;
    if (!download) throw new Error('The approved knowledge export download is missing.');
    const exports = createExports(pool, localArtifacts(directory), (exportId) => ({
      downloadPath: `/api/v1${expandPath(download.path, { exportId })}`,
      resourceUri: expandPath(template, { exportId }),
    }), config.knowledgeExportFilenamePrefix);
    ctx.effect(() => operations.register('createKnowledgeExport', async ({ body, header }, principal, channel) => {
      if (!principal) throw unavailableRecord();
      return exports.create(principal, (body as { documentIds?: string[] }).documentIds, String(header['Idempotency-Key']), channel);
    }));
    ctx.effect(() => operations.register('getKnowledgeExport', async ({ path }, principal) => {
      if (!principal) throw unavailableRecord();
      return exports.read(principal, String(path.exportId));
    }));
    ctx.effect(() => operations.register('downloadKnowledgeExport', async ({ path }, principal) => {
      if (!principal) throw unavailableRecord();
      return exports.download(principal, String(path.exportId));
    }));
    ctx.effect(() => operations.register('listDocuments', async ({ query }, principal) => {
      if (!principal) throw unavailableRecord();
      return pageBooks(pool, principal, query, visualReferenceTime() ?? new Date());
    }));
    ctx.effect(() => operations.register('createDocument', async ({ body, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return createBook(pool, principal, body as Parameters<typeof createBook>[2], String(header['Idempotency-Key']));
    }));
    ctx.effect(() => operations.register('createDocumentVersion', async ({ path, body, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return createEdition(pool, principal, String(path.documentId), body as Parameters<typeof createEdition>[3], String(header['Idempotency-Key']),
        ctx.teamseedAuthorizeDraftReview);
    }));
    ctx.effect(() => operations.register('listDocumentVersions', async ({ path, query }, principal) => {
      if (!principal) throw unavailableRecord();
      return readHistory(pool, principal, String(path.documentId), Number(query.limit ?? 30), typeof query.cursor === 'string' ? query.cursor : undefined);
    }));
    ctx.effect(() => operations.register('compareDocumentVersions', async ({ path, query }, principal) => {
      if (!principal) throw unavailableRecord();
      return compareEditions(pool, principal, String(path.documentId), String(path.versionId), typeof query.baseVersionId === 'string' ? query.baseVersionId : undefined);
    }));
    ctx.effect(() => operations.register('getDocumentVersion', async ({ path }, principal, channel) => {
      if (!principal) throw unavailableRecord();
      const snapshot = await readBooks(pool, principal, visualReferenceTime() ?? new Date());
      const book = snapshot.book(String(path.documentId));
      const edition = snapshot.exact(book.id, String(path.versionId));
      if (!edition) throw unavailableRecord();
      const draftReviewContext = await readableDraftReview(pool, principal, edition, ctx.teamseedAuthorizeDraftReview);
      const draftProposalHandoff = channel === 'api'
        ? await ctx.teamseedReadDraftProposalHandoff(pool, principal, snapshot, book, edition) : undefined;
      return { ...projectEdition(snapshot, book, edition), ...(draftReviewContext && { draftReviewContext }),
        ...(draftProposalHandoff && { draftProposalHandoff }) };
    }));
    ctx.effect(() => operations.register('getDocument', async ({ path, query }, principal) => {
      if (!principal) throw unavailableRecord();
      const snapshot = await readBooks(pool, principal, visualReferenceTime() ?? new Date());
      const book = snapshot.book(String(path.documentId));
      const effective = snapshot.effective(book.id);
      const requested = query.versionId ? snapshot.exact(book.id, String(query.versionId)) : undefined;
      if (query.versionId && !requested) throw unavailableRecord();
      const selected = requested ?? effective;
      const selectedVersion = selected ? projectEdition(snapshot, book, selected) : null;
      const mode = requested ? 'exact' : 'current';
      return {
        document: projectBook(snapshot, book, selected, mode),
        effectiveVersion: effective ? projectEdition(snapshot, book, effective) : null,
        selectedVersion, links: selectedVersion?.links ?? [], openProposalIds: [], actions: [],
        ...(selected && selectedVersion?.ogsm ? { ogsm: projectRelationships(snapshot, selected, mode) } : {}),
      };
    }));
  },
};
