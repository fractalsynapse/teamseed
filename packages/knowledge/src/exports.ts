import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { workspaceMarkdown, workspaceMarkdownExports, type MarkdownEdition } from '@fractalsynapse/treeseed/publishing/workspace-markdown';
import type { Principal } from '../../access/src/principal.ts';
import { targetText } from '../../progress/src/measure-target.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { OperationChannel } from '../../runtime/src/operations.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import type { ArtifactStore } from '@fractalsynapse/treeseed/artifacts';
import { readBooks, type BookSnapshot, type Edition } from './books.ts';
import { authoredParent, projectEditionSummary } from './projection.ts';

type EditionEntry = MarkdownEdition;
export type ExportReceipt = { exportId: string; asOf: string; documentCount: number; filename: string; sha256: string;
  previewPath: string; downloadPath: string; resourceUri: string; selection?: 'all_authorized' | 'selected_documents'; origin?: OperationChannel };


export type KnowledgeExport = Awaited<ReturnType<ReturnType<typeof createExports>['read']>>;

function allowExport(principal: Principal) {
  if (!principal.capabilities.includes('knowledge:read') || !principal.capabilities.includes('knowledge:export')) {
    throw new OperationProblem(403, 'not_authorized', 'You need read and export access to create or open packs.');
  }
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
  return editions;
}

type MeasureDefinition = { id: string; title: string; unit: string };
const singleLine = (value: string) => value.replace(/[\r\n]+/g, ' ');

function cooperativeMarkdown(snapshot: BookSnapshot, entries: { entry: EditionEntry; edition: Edition }[],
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

  function* details(entry: EditionEntry, edition: Edition) {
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
  }

  return workspaceMarkdown(organizationName, snapshot.at, entries.map(({ entry, edition }) => ({
    entry, number: edition.number, body: edition.content.bodyMarkdown, details: details(entry, edition),
  })));
}

export function createExports(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'exports' | 'versions' | 'workspaces'>, pool: Pool,
  artifacts: ArtifactStore, locations: (id: string) => Pick<ExportReceipt, 'downloadPath' | 'resourceUri'>,
  filenamePrefix = 'teamseed', create = workspaceMarkdownExports,
) {
  return create<Principal, ExportReceipt>(publishing, pool, artifacts, {
    authorize: allowExport,
    unavailable: unavailableRecord,
    idempotencyConflict: message => new IdempotencyConflict(message),
    referenceTime: visualReferenceTime,
    async visibleEditions(db, principal, editions) {
      const current = await readBooks(publishing, db, principal, new Date());
      return editions.every(({ documentId, versionId }) => Boolean(current.exact(documentId, versionId)));
    },
    async prepare(db, principal, cutoff, selection) {
      const workspace = await publishing.workspaces.readWorkspace(db, principal.workspaceId);
      if (!workspace) throw unavailableRecord();
      const snapshot = await readBooks(publishing, db, principal, cutoff);
      const eligible = publishing.exports.orderExportEditions(selectEditions(snapshot, selection));
      const editions = eligible.map(({ entry }) => entry);
      const ids = eligible.flatMap(({ edition }) => edition.content.measureTargets.map(({ measureId }) => measureId));
      const { rows: definitions } = await db.query<MeasureDefinition>(
        'SELECT id, title, unit FROM strategy_measures WHERE id = ANY($1::text[]) AND document_id = ANY($2::text[])',
        [ids, editions.map(({ documentId }) => documentId)]);
      return { editions, body: cooperativeMarkdown(snapshot, eligible, new Map(definitions.map((measure) => [measure.id, measure])), workspace.name) };
    },
    receipt(receipt, selected, origin) {
      return { ...receipt, selection: selected ? 'selected_documents' : 'all_authorized', ...(origin ? { origin: origin as OperationChannel } : {}),
        previewPath: `${sitePath('knowledge')}?${new URLSearchParams({ export: receipt.exportId })}`, ...locations(receipt.exportId) };
    },
  }, filenamePrefix);
}
