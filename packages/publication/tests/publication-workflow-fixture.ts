import type { Pool } from 'pg';
import { recordPublication } from '@fractalsynapse/treeseed/publishing/record-publication';
import type { Principal } from '../../access/src/principal.ts';
import type { Executor, PageInput } from '../../access/src/membership/records.ts';
import type { PublicationCandidate } from '../src/editions.ts';
import { cooperativePublicationPolicy, type PublicationData } from '../src/cooperative-publication.ts';

function cooperativePublication(data: PublicationData, pool: Pool) {
  return recordPublication(data, pool, data.releases, cooperativePublicationPolicy(data));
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
