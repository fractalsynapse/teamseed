import type { Pool } from 'pg';
import { digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import type { FoundingRecord } from './model.ts';
import type { FoundingProof } from './proof.ts';

export type FoundingDb = Pick<Pool, 'query'>;
export const sameOwner = (record: FoundingRecord, proof: FoundingProof | null) =>
  Boolean(proof && record.issuer === proof.issuer && record.subject === proof.subject);
export const founderActor = (proof: FoundingProof) => digestJson([proof.issuer, proof.subject]);
export const forbiddenClaim = () => new OperationProblem(403, 'not_authorized', 'This setup claim is unavailable.');

export async function readFoundingRecord(db: FoundingDb, workspaceId: string, lock = false) {
  const { rows: [record] } = await db.query<FoundingRecord>(`SELECT * FROM installation_founding WHERE workspace_id = $1${lock ? ' FOR UPDATE' : ''}`, [workspaceId]);
  if (!record) throw new OperationProblem(503, 'unavailable', 'The installation setup is temporarily unavailable.');
  return record;
}

export async function requireClaim(db: FoundingDb, workspaceId: string, proof: FoundingProof | null, options: {
  lock?: boolean; completedParticipant?: string; allowCompleted?: boolean;
} = {}) {
  const record = await readFoundingRecord(db, workspaceId, options.lock);
  if (record.state === 'claimed' && sameOwner(record, proof)) return record;
  if (options.allowCompleted && record.state === 'completed' &&
    (sameOwner(record, proof) || (options.completedParticipant && record.receipt?.recordedById === options.completedParticipant))) return record;
  if (!proof && !options.completedParticipant) throw new OperationProblem(401, 'unauthenticated', 'Verify your bundled Teamseed account.');
  throw unavailableRecord();
}

export function checkFoundingRevision(record: FoundingRecord, expected: number) {
  if (record.revision !== expected) throw new OperationProblem(409, 'version_conflict', 'A newer setup draft was saved.', { currentRevision: record.revision });
}
