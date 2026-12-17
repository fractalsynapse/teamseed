import type { PoolClient } from 'pg';

type Database = Pick<PoolClient, 'query'>;

export async function recordDocumentAuthority(db: Database, document: string, grant?: string, sponsor?: string) {
  if (grant || sponsor) await db.query(
    'INSERT INTO document_authority (document_id, grant_id, sponsor_id) VALUES ($1,$2,$3)', [document, grant ?? null, sponsor ?? null]);
}

export async function recordEditionEvidence(db: Database, edition: string, evidence: {
  grant?: string | null; sponsor?: string | null; chamberLabels?: unknown;
}) {
  if (evidence.grant || evidence.sponsor || evidence.chamberLabels) await db.query(
    'INSERT INTO edition_evidence (version_id, grant_id, sponsor_id, chamber_labels) VALUES ($1,$2,$3,$4)',
    [edition, evidence.grant ?? null, evidence.sponsor ?? null,
      evidence.chamberLabels == null ? null : JSON.stringify(evidence.chamberLabels)]);
}

export async function recordEffectiveEvidence(db: Database, edition: string, source: { decisionId: string } | { ratificationId: string }) {
  await db.query('INSERT INTO edition_effective_evidence (version_id, decision_id, ratification_id) VALUES ($1,$2,$3)',
    [edition, 'decisionId' in source ? source.decisionId : null, 'ratificationId' in source ? source.ratificationId : null]);
}
