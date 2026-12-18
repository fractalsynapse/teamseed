import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { publicCurrentXml as publicSnapshots } from '@fractalsynapse/treeseed/xml/export-workflow';
import type { Pool, PoolClient } from 'pg';
import { publicShelves, type PublicShelf } from '../../../publication/src/shelves.ts';
import { readPublicSnapshot, readPublishedBody } from '../../../publication/src/public-records.ts';
import { readPublicProfile } from '../../../runtime/src/installation.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Book, DocumentType } from '../books.ts';
import type { ArtifactStore } from '@fractalsynapse/treeseed/artifacts';
import { xmlKey, type XmlRecord } from './format.ts';
import { seriesMetadata, storeHead, type XmlGraph } from './snapshots.ts';

type PublicationSnapshot = Awaited<ReturnType<typeof readPublicSnapshot>>;

const publicPath = (origin: URL, destination: string) => new URL('/api/v1/public/knowledge-xml/' + destination, origin).href;
export function publicXmlLinks(origin: URL, shelves: readonly PublicShelf[], snapshotId: string) {
  const stable = new URL(publicPath(origin, 'current/file'));
  for (const shelf of shelves) stable.searchParams.append('shelves', shelf);
  return { stable: stable.href, exact: publicPath(origin, `snapshots/${snapshotId}/file`) };
}

async function readPublicXmlGraph(publishing: Pick<PublishingDataAccess, 'reader'>, db: PoolClient, workspace: string, shelves: PublicShelf[], origin: string, source: string, snapshot: PublicationSnapshot): Promise<XmlGraph> {
  const types = new Set<DocumentType>(publicShelves.filter(shelf => shelves.includes(shelf.id)).flatMap(shelf => [...shelf.types]));
  const visible = [...snapshot.current.values()].filter(entry =>
    !entry.withdrawn && entry.source.kind === 'document' && entry.edition.documentType && types.has(entry.edition.documentType));
  visible.sort((left, right) => left.edition.slug.localeCompare(right.edition.slug, 'en'));
  const byPath = new Map(visible.flatMap(({ edition }) => {
    const key = xmlKey('edition', edition.versionId!);
    return [[edition.editionPath, key], [edition.publicPath, key]] as const;
  }));
  const records: XmlRecord[] = [];
  const pins: XmlGraph['pins'] = [];
  for (const entry of visible) {
    if (entry.source.kind !== 'document') continue;
    const edition = snapshot.project(entry, true);
    const relations = [
      ...edition.links.map(link => ({ path: link.path, relation: 'related_document' })),
      ...(edition.ogsm?.parent ? [{ path: edition.ogsm.parent.path, relation: edition.documentType === 'strategy' ? 'serves_goal' : 'serves_objective' }] : []),
    ];
    const links = relations.flatMap(({ path, relation }) => {
      const target = byPath.get(path);
      return target ? [{ target, relation }] : [];
    });
    const version = entry.source.versionId;
    records.push({ key: xmlKey('document', edition.slug), kind: 'document', id: edition.slug, title: edition.title,
      fields: [{ name: 'document_type', value: edition.documentType as Book['document_type'] }],
      children: [{ key: xmlKey('edition', version), kind: 'edition', id: version,
        markdown: await readPublishedBody(publishing, db, workspace, entry.id), links,
        citation: new URL(edition.editionPath, origin).href, fields: [
          { name: 'edition_number', value: edition.editionNumber },
          { name: 'published_at', value: entry.publishedAt },
          ...(edition.successCriterion ? [{ name: 'success_criterion', value: edition.successCriterion }] : []),
        ],
      }],
    });
    pins.push({ documentId: entry.source.documentId, versionId: version, publicationId: entry.id });
  }
  return { source, records, pins };
}

export function publicCurrentXml(publishing: Pick<PublishingDataAccess, 'reader' | 'workspaces' | 'xml'>, pool: Pool, workspace: string, config: LocalConfig, artifacts: ArtifactStore, create: typeof publicSnapshots) {
  const lifecycle = create(publishing.xml, pool, workspace, {
    shelves: publicShelves.map(shelf => shelf.id),
    unavailable: unavailableRecord,
    context: db => readPublicProfile(publishing, db, config),
    async generate(db, series, ordered, profile) {
      const snapshot = await readPublicSnapshot(publishing, db, workspace);
      const at = visualReferenceTime() ?? new Date();
      const graph = await readPublicXmlGraph(publishing, db, workspace, ordered, profile.publicRecordOrigin, profile.name, snapshot);
      return storeHead(publishing, db, artifacts, series, graph, at);
    },
    async visiblePublications(db) {
      return new Set((await readPublicSnapshot(publishing, db, workspace)).eligible.map(entry => entry.id));
    },
  });
  return {
    async refresh(selection: PublicShelf[] | undefined) {
      const { series, ordered, context: profile, row } = await lifecycle.refresh(selection);
      const origin = new URL(profile.publicRecordOrigin);
      return { row, metadata: seriesMetadata(series, row, origin, publicXmlLinks(origin, ordered, row.id)) };
    },
    exact: lifecycle.exact,
  };
}
