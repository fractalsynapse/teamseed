import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../../access/src/principal.ts';
import { commitIntent, type Json } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { ArtifactStore } from '@fractalsynapse/treeseed/artifacts';
import { readBooks, type Edition } from '../books.ts';
import { projectEditionSummary } from '../projection.ts';
import { xmlKey, type XmlField, type XmlRecord } from './format.ts';
import { fetchSeries, fetchSnapshot, insertSeries, seriesMetadata, snapshotMetadata, storeHead, xmlId, xmlTransaction,
  type XmlGraph, type XmlPin, type XmlSeries, type XmlSnapshot } from './snapshots.ts';

export type ExportOwner = (kind: 'human' | 'agent', id: string) => Promise<Principal | null>;
type XmlContext = { pool: Pool; artifacts: ArtifactStore; origin: URL; owner: ExportOwner };
const exportPrincipal = (principal: Principal) => ({ ...principal, operationCapability: 'knowledge:export' });
function requireExport(principal: Principal) {
  if (!principal.capabilities.includes('knowledge:export') || !principal.capabilities.includes('knowledge:read')) throw unavailableRecord();
}

async function assertPins(publishing: Pick<PublishingDataAccess, 'versions'>, db: PoolClient, principal: Principal, pins: XmlPin[], at: Date) {
  requireExport(principal);
  const visible = await readBooks(publishing, db, exportPrincipal(principal), at);
  if (pins.some(pin => !visible.exact(pin.documentId, pin.versionId))) throw unavailableRecord();
}

function editionFields(edition: Edition): XmlField[] {
  const { summary, successCriterion, votingRules, measureTargets } = edition.content;
  return [
    { name: 'number', value: edition.number },
    { name: 'effective_at', value: edition.effectiveAt!.toISOString() },
    { name: 'summary', value: summary },
    ...(successCriterion ? [{ name: 'success_criterion', value: successCriterion }] : []),
    ...(votingRules ? [{ name: 'voting_rules', value: votingRules as Json }] : []),
    ...(measureTargets?.length ? [{ name: 'measure_targets', value: measureTargets as Json }] : []),
  ];
}

export async function readCurrentKnowledgeGraph(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: PoolClient, producer: Principal, series: XmlSeries, cutoff: Date): Promise<XmlGraph> {
  requireExport(producer);
  const snapshot = await readBooks(publishing, db, exportPrincipal(producer), cutoff);
  const selected = series.scope.documentIds ?? [...snapshot.books.keys()];
  const candidates = selected.flatMap(documentId => {
    const edition = snapshot.effective(documentId);
    return edition ? [{ book: snapshot.book(documentId), edition }] : [];
  });
  if (series.scope.documentIds && candidates.length !== selected.length) throw unavailableRecord();
  const versions = new Map(candidates.map(({ book, edition }) => [book.id, edition.id]));
  const { rows: measures } = await db.query<{ id: string; document_id: string; title: string; unit: string }>(
    'SELECT id, document_id, title, unit FROM strategy_measures WHERE id=ANY($1::text[]) AND document_id=ANY($2::text[]) ORDER BY id',
    [candidates.flatMap(({ edition }) => edition.content.measureTargets?.map(target => target.measureId) ?? []), [...versions.keys()]]);
  const measureKeys = new Map(measures.map(measure => [measure.id, xmlKey('measure', measure.id)]));
  const records: XmlRecord[] = candidates.map(({ book, edition }) => {
    const links = edition.content.links.flatMap(({ relation, target }, ordinal) => {
      if (target.type === 'measure' && measureKeys.has(target.id)) return [{ relation, target: measureKeys.get(target.id)!, ordinal }];
      const version = target.type === 'document' ? versions.get(target.id) : undefined;
      return version && (!target.versionId || target.versionId === version) ? [{ relation, target: xmlKey('edition', version), ordinal }] : [];
    });
    for (const { measureId } of edition.content.measureTargets ?? []) {
      const target = measureKeys.get(measureId);
      if (target && !links.some(link => link.target === target)) links.push({ relation: 'sets_target', target, ordinal: links.length });
    }
    return { key: xmlKey('document', book.id), kind: 'document', id: book.id, title: edition.content.title,
      fields: [{ name: 'document_type', value: book.document_type }],
      children: [{ key: xmlKey('edition', edition.id), kind: 'edition', id: edition.id,
        markdown: edition.content.bodyMarkdown, fields: editionFields(edition), links, citation: projectEditionSummary(snapshot, book, edition).citationUri }],
    };
  });
  for (const measure of measures) {
    records.push({ key: measureKeys.get(measure.id)!, id: measure.id, kind: 'measure', title: measure.title,
      fields: [{ name: 'unit', value: measure.unit }], links: [{ relation: 'measures', target: xmlKey('document', measure.document_id) }] });
  }
  const workspace = await publishing.workspaces.readWorkspace(db, producer.workspaceId);
  if (!workspace) throw unavailableRecord();
  const pins = candidates.map(({ book, edition }) => ({ documentId: book.id, versionId: edition.id }));
  return { source: workspace.name, records, pins };
}

export function currentXml(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'workspaces' | 'xml'>, context: XmlContext) {
  const { pool, artifacts, origin, owner } = context;
  async function authorize(db: PoolClient, actor: Principal, series: XmlSeries, pins: XmlPin[], at: Date) {
    if (series.audience !== 'authenticated' || series.profile !== 'current_edition' || !series.owner_kind || !series.owner_id) {
      throw unavailableRecord();
    }
    const producer = actor.id === series.owner_id && actor.kind === series.owner_kind ? actor : await owner(series.owner_kind, series.owner_id);
    if (!producer) throw unavailableRecord();
    await assertPins(publishing, db, producer, pins, at);
    if (producer !== actor) await assertPins(publishing, db, actor, pins, at);
    return producer;
  }
  async function refresh(actor: Principal, id: string) {
    return xmlTransaction(publishing, pool, async db => {
      const at = visualReferenceTime() ?? new Date();
      const series = await fetchSeries(publishing, db, actor.workspaceId, id, true);
      const producer = await authorize(db, actor, series, [], at);
      const graph = await readCurrentKnowledgeGraph(publishing, db, producer, series, at);
      if (producer !== actor) await assertPins(publishing, db, actor, graph.pins, at);
      return { series, row: await storeHead(publishing, db, artifacts, series, graph, at) };
    });
  }
  async function exact(actor: Principal, id: string) {
    return xmlTransaction(publishing, pool, async db => {
      const row = await fetchSnapshot(publishing, db, actor.workspaceId, id);
      const series = await fetchSeries(publishing, db, actor.workspaceId, row.series_id);
      await authorize(db, actor, series, row.pins, visualReferenceTime() ?? new Date());
      return { series, row };
    });
  }
  return {
    refresh,
    exact,
    async create(actor: Principal, documentIds: string[] | undefined, key: string) {
      const selection = documentIds ? [...documentIds].sort() : undefined;
      if (actor.kind === 'integration') throw unavailableRecord();
      const ownerKind = actor.kind;
      const id = await commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id,
        operationId: 'createCurrentKnowledgeXml', targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: selection ?? null }, {
        async authorize(db) {
          requireExport(actor);
          if (!selection) return;
          const at = visualReferenceTime() ?? new Date();
          const snapshot = await readBooks(publishing, db, exportPrincipal(actor), at);
          if (selection.some(documentId => !snapshot.effective(documentId))) {
            throw new OperationProblem(422, 'invalid_input', 'Choose readable documents with editions in force.');
          }
        },
        async execute(db) {
          const id = xmlId('series');
          await insertSeries(publishing, db, { id, workspace_id: actor.workspaceId, profile: 'current_edition', audience: 'authenticated',
            scope: selection ? { mode: 'selected_documents', documentIds: selection } : { mode: 'all_authorized' },
            owner_id: actor.id, owner_kind: ownerKind });
          return id;
        },
      });
      const { series, row } = await refresh(actor, id);
      return seriesMetadata(series, row, origin);
    },
    async list(actor: Principal, cursor: string | undefined) {
      return xmlTransaction(publishing, pool, async db => {
        const rows = await publishing.xml.listSeries(db, actor.workspaceId, 'current_edition', 'authenticated', cursor ?? '', 26);
        const items = await Promise.all(rows.slice(0, 25).map(async series => {
          if (!series.head_id) return null;
          const row = await fetchSnapshot(publishing, db, actor.workspaceId, series.head_id);
          try { await authorize(db, actor, series, row.pins, visualReferenceTime() ?? new Date()); }
          catch (error) { if (error instanceof OperationProblem && error.status === 404) return null; throw error; }
          return seriesMetadata(series, row, origin);
        }));
        return { items: items.filter(item => item !== null), nextCursor: rows.length > 25 ? rows[24].id : null };
      });
    },
    async history(actor: Principal, id: string, cursor: string | undefined) {
      return xmlTransaction(publishing, pool, async db => {
        const series = await fetchSeries(publishing, db, actor.workspaceId, id);
        await authorize(db, actor, series, [], visualReferenceTime() ?? new Date());
        const after = cursor ? await fetchSnapshot(publishing, db, actor.workspaceId, cursor) : null;
        if (after && after.series_id !== id) throw unavailableRecord();
        const rows = await publishing.xml.listSnapshots(db, actor.workspaceId, id, cursor, 26);
        const items = await Promise.all(rows.slice(0, 25).map(async row => {
          try { await authorize(db, actor, series, row.pins, visualReferenceTime() ?? new Date()); }
          catch (error) { if (error instanceof OperationProblem && error.status === 404) return null; throw error; }
          return snapshotMetadata(series, row, origin);
        }));
        return { items: items.filter(item => item !== null), nextCursor: rows.length > 25 ? rows[24].id : null };
      });
    },
  };
}
