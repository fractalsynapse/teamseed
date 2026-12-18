import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { ArtifactStore } from '@fractalsynapse/treeseed/artifacts';
import * as snapshots from '@fractalsynapse/treeseed/xml/snapshots';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { format } from './format.ts';

export type { XmlScope, XmlSeries, XmlPin, XmlGraph, XmlSnapshot } from '@fractalsynapse/treeseed/xml/snapshots';
export { xmlId } from '@fractalsynapse/treeseed/xml/snapshots';

type Database = Pick<PoolClient, 'query'>;
export const insertSeries = (publishing: Pick<PublishingDataAccess, 'xml'>, db: Database, row: Omit<snapshots.XmlSeries, 'head_id'>) => publishing.xml.insertSeries(db, row);
export function xmlTransaction<T>(publishing: Pick<PublishingDataAccess, 'xml'>, pool: Pool, work: (db: PoolClient) => Promise<T>) {
  return publishing.xml.xmlTransaction(pool, work);
}

export const xmlApiBase = '/api/v1/knowledge-xml/';
export const fileAddress = snapshots.fileAddress.bind(null, xmlApiBase);
export const fetchSeries = (publishing: Pick<PublishingDataAccess, 'xml'>, db: Database, workspace: string, id: string, forUpdate?: boolean) =>
  publishing.xml.fetchSeries(unavailableRecord, db, workspace, id, forUpdate);
export const fetchSnapshot = (publishing: Pick<PublishingDataAccess, 'xml'>, db: Database, workspace: string, id: string) =>
  publishing.xml.fetchSnapshot(unavailableRecord, db, workspace, id);
export const snapshotMetadata = snapshots.snapshotMetadata.bind(null, format.version, xmlApiBase);
export const seriesMetadata = snapshots.seriesMetadata.bind(null, format.version, xmlApiBase);
export function storeHead(publishing: Pick<PublishingDataAccess, 'xml'>, db: Database, artifacts: ArtifactStore, series: snapshots.XmlSeries, graph: snapshots.XmlGraph, cutoff: Date, advance?: boolean) {
  return publishing.xml.storeHead(format, unavailableRecord, db, artifacts, series, graph, cutoff, advance);
}
export const downloadSnapshot = snapshots.downloadSnapshot.bind(null, 'Teamseed');
