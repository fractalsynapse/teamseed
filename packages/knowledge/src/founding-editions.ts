import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';
import { sitePath } from '../../contracts/src/site.ts';
import type { VotingRules } from '../../contracts/src/voting-rules.ts';
import type { FoundingDocument, FoundingEdition } from '../../founding/src/model.ts';
import type { EditionContent } from './books.ts';

export async function recordFoundingEdition(db: PoolClient, workspaceId: string, actorId: string, at: Date,
  type: 'policy' | 'bylaw', source: FoundingDocument, votingRules?: VotingRules): Promise<FoundingEdition> {
  const documentId = `doc_${randomUUID()}`;
  const versionId = `ver_${randomUUID()}`;
  const sourceId = `ratification_${randomUUID()}`;
  const { title, summary, bodyMarkdown, ratifiedOn, ratificationReference } = source;
  const content: EditionContent = { title, summary, bodyMarkdown, links: [], measureTargets: [], ...(votingRules ? { votingRules } : {}) };
  const labels = votingRules ? await chamberLabelsAt(db, workspaceId, votingRules.chambers.map(rule => rule.class), at) : null;
  await db.query(`INSERT INTO governance_books (id, workspace_id, document_type, title, visibility)
    VALUES ($1,$2,$3,$4,'organization')`, [documentId, workspaceId, type, title]);
  await db.query(`INSERT INTO governance_editions (id, document_id, number, author_id, created_at, content, chamber_labels)
    VALUES ($1,$2,1,$3,$4,$5,$6)`, [versionId, documentId, actorId, at, content, labels && JSON.stringify(labels)]);
  await db.query(`INSERT INTO founding_ratifications (id, workspace_id, version_id, recorded_by, recorded_at, ratified_on, reference)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [sourceId, workspaceId, versionId, actorId, at, ratifiedOn, ratificationReference]);
  await db.query(`INSERT INTO governance_adoptions (document_id, version_id, founding_source_id, effective_at)
    VALUES ($1,$2,$3,$4)`, [documentId, versionId, sourceId, at]);
  return { documentId, versionId, editionNumber: 1, title, path: sitePath('document-version', { documentId, versionId }), ratifiedOn, ratificationReference };
}
