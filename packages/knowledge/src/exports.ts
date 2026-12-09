import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { targetText } from '../../contracts/src/measure-target.ts';
import { sitePath } from '../../contracts/src/site.ts';
import type { OperationChannel } from '../../runtime/src/operations.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { ArtifactStore } from './artifacts.ts';
import { readBooks, type BookSnapshot, type Edition } from './books.ts';
import { authoredParent, projectEditionSummary } from './projection.ts';

type EditionEntry = { documentId: string; versionId: string; title: string; effectiveAt: string; citationUri: string };
export type ExportReceipt = { exportId: string; asOf: string; documentCount: number; filename: string; sha256: string;
  previewPath: string; downloadPath: string; resourceUri: string; selection?: 'all_authorized' | 'selected_documents'; origin?: OperationChannel };
type StoredExport = { receipt: ExportReceipt; editions: EditionEntry[] };
export type KnowledgeExport = StoredExport & { markdown: string };

function allowExport(principal: Principal) {
  if (!principal.capabilities.includes('knowledge:read') || !principal.capabilities.includes('knowledge:export')) {
    throw new OperationProblem(403, 'not_authorized', 'You need read and export access to create or open packs.');
  }
}

async function getSavedExport(pool: Pool | PoolClient, principal: Principal, id: string) {
  allowExport(principal);
  const { rows: [record] } = await pool.query<StoredExport>('SELECT receipt, editions FROM knowledge_exports WHERE id=$1 AND workspace_id=$2', [id, principal.workspaceId]);
  if (!record) throw unavailableRecord();
  const current = await readBooks(pool, principal, new Date());
  if (record.editions.some(({ documentId, versionId }) => !current.exact(documentId, versionId))) throw unavailableRecord();
  return record;
}

function selectEditions(snapshot: BookSnapshot, requested: string[] | undefined) {
  const ids = requested ?? Array.from(snapshot.books.keys());
  const editions = ids.flatMap((id) => {
    const book = snapshot.book(id);
    const edition = snapshot.effective(id);
    if (!edition) {
      if (requested) throw new OperationProblem(422, 'invalid_input', 'A selected document has no approved edition in force.');
      return [];
    }
    const rendered = projectEditionSummary(snapshot, book, edition);
    return [{ edition, entry: { documentId: id, versionId: edition.id, title: rendered.title, effectiveAt: edition.effectiveAt!.toISOString(), citationUri: rendered.citationUri } }];
  });
  if (!editions.length) throw new OperationProblem(422, 'invalid_input', 'There are no approved editions to export.');
  editions.sort((left, right) => left.entry.title.localeCompare(right.entry.title, 'en') || left.entry.documentId.localeCompare(right.entry.documentId, 'en'));
  return editions;
}

type MeasureDefinition = { id: string; title: string; unit: string };
const singleLine = (value: string) => value.replace(/[\r\n]+/g, ' ');

function* markdown(snapshot: BookSnapshot, entries: { entry: EditionEntry; edition: Edition }[],
  definitions: Map<string, MeasureDefinition>, organizationName: string) {
  const included = new Map(entries.map(({ entry }) => [entry.documentId, entry]));
  const children = new Map<string, EditionEntry[]>();
  for (const { entry, edition } of entries) {
    const parent = authoredParent(edition);
    if (!parent || !included.has(parent.id)) continue;
    const related = children.get(parent.id) ?? [];
    related.push(entry);
    children.set(parent.id, related);
  }
  yield `# ${singleLine(organizationName)} knowledge pack\n\nApproved workspace editions in force as of ${snapshot.at.toISOString()}.\n\n`;
  for (const { entry, edition } of entries) {
    yield `## ${entry.title.replace(/[\r\n]+/g, ' ')}\n\nEdition ${edition.number} · Effective ${entry.effectiveAt}\n\nCitation: ${entry.citationUri}\n\n`;
    if (edition.content.successCriterion) yield `### Success criterion\n\n${edition.content.successCriterion}\n\n`;
    if (edition.content.measureTargets.length) {
      yield '### Measure targets\n\n';
      for (const target of edition.content.measureTargets) {
        const measure = definitions.get(target.measureId);
        yield `- ${singleLine(measure?.title ?? target.measureId)} · ${targetText(target.target, target.comparison, measure && singleLine(measure.unit))}\n`;
      }
      yield '\n';
    }
    const pin = authoredParent(edition);
    const parent = pin ? included.get(pin.id) : undefined;
    if (parent) yield `Supports: ${parent.citationUri}\n\n`;
    const supporting = children.get(entry.documentId);
    if (supporting?.length) yield `Supporting books:\n${supporting.map((related) => `- ${related.citationUri}`).join('\n')}\n\n`;
    yield edition.content.bodyMarkdown;
    yield '\n\n---\n\n';
  }
}

export function createExports(pool: Pool, artifacts: ArtifactStore, locations: (id: string) => Pick<ExportReceipt, 'downloadPath' | 'resourceUri'>,
  fractalSynapseCompatibility = false) {
  return {
    create(principal: Principal, selected: string[] | undefined, idempotencyKey: string, origin?: OperationChannel) {
      const selection = selected ? [...selected].sort() : undefined;
      return commitIntent<ExportReceipt>(pool, {
        workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'createKnowledgeExport', targetId: principal.workspaceId,
        idempotencyKey, normalizedInput: { documentIds: selection ?? null },
      }, {
        async authorize(transaction, replay) {
          allowExport(principal);
          if (replay && typeof replay === 'object' && !Array.isArray(replay) && typeof replay.exportId === 'string') {
            await getSavedExport(transaction, principal, replay.exportId);
          }
        },
        async execute(transaction) {
          const cutoff = visualReferenceTime() ?? new Date();
          const { rows: [workspace] } = await transaction.query<{ name: string }>('SELECT name FROM workspaces WHERE id=$1', [principal.workspaceId]);
          if (!workspace) throw unavailableRecord();
          const snapshot = await readBooks(transaction, principal, cutoff);
          const eligible = selectEditions(snapshot, selection);
          const editions = eligible.map(({ entry }) => entry);
          const exportId = `pack_${randomUUID()}`;
          const asOf = cutoff.toISOString();
          const ids = eligible.flatMap(({ edition }) => edition.content.measureTargets.map(({ measureId }) => measureId));
          const { rows: definitions } = await transaction.query<MeasureDefinition>(
            'SELECT id, title, unit FROM strategy_measures WHERE id = ANY($1::text[]) AND document_id = ANY($2::text[])',
            [ids, editions.map(({ documentId }) => documentId)]);
          const sha256 = await artifacts.write(exportId, markdown(snapshot, eligible, new Map(definitions.map((measure) => [measure.id, measure])), workspace.name));
          const prefix = fractalSynapseCompatibility ? 'fractalsynapse' : 'teamseed';
          const receipt: ExportReceipt = {
            exportId, asOf, documentCount: editions.length, filename: `${prefix}-knowledge-${asOf.slice(0, 10)}.md`, sha256,
            selection: selection ? 'selected_documents' : 'all_authorized', ...(origin ? { origin } : {}),
            previewPath: `${sitePath('knowledge')}?${new URLSearchParams({ export: exportId })}`, ...locations(exportId),
          };
          // A receipt becomes addressable only after the immutable artifact is durable and the database commits.
          await transaction.query('INSERT INTO knowledge_exports (id, workspace_id, receipt, editions) VALUES ($1,$2,$3,$4::jsonb)',
            [exportId, principal.workspaceId, receipt, JSON.stringify(editions)]);
          return receipt;
        },
      });
    },
    async read(principal: Principal, id: string): Promise<KnowledgeExport> {
      const saved = await getSavedExport(pool, principal, id);
      return { ...saved, markdown: await artifacts.read(id) };
    },
    async download(principal: Principal, id: string) {
      const { receipt } = await getSavedExport(pool, principal, id);
      const { size, stream } = await artifacts.download(id);
      return new Response(stream, { headers: {
        'Content-Type': 'text/markdown; charset=utf-8', 'Content-Length': String(size),
        'Content-Disposition': `attachment; filename="${receipt.filename}"`,
      } });
    },
  };
}
