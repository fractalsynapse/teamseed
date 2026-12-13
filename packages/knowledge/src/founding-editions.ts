import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { votingChamberKeys, type VotingRules } from '../../contracts/src/voting-rules.ts';
import type { RatifiedDocument, FoundingEdition } from '../../founding/src/model.ts';
import type { DocumentLink, EditionContent } from './books.ts';

export async function recordFoundingEdition(db: PoolClient, workspaceId: string, actorId: string, at: Date,
  type: 'policy' | 'bylaw' | 'purpose' | 'objective', source: RatifiedDocument, votingRules?: VotingRules,
  links: DocumentLink[] = []): Promise<FoundingEdition> {
  const documentId = `doc_${randomUUID()}`;
  const versionId = `ver_${randomUUID()}`;
  const sourceId = `ratification_${randomUUID()}`;
  const { title, summary, bodyMarkdown, ratifiedOn, ratificationReference } = source;
  const content: EditionContent = { title, summary, bodyMarkdown, links, measureTargets: [], ...(votingRules ? { votingRules } : {}) };
  const labels = votingRules ? await chamberLabelsAt(db, workspaceId, votingChamberKeys(votingRules), at) : null;
  await db.query(`INSERT INTO governance_books (id, workspace_id, document_type, title, visibility)
    VALUES ($1,$2,$3,$4,'organization')`, [documentId, workspaceId, type, title]);
  await db.query(`INSERT INTO governance_editions (id, document_id, number, author_id, created_at, content, chamber_labels)
    VALUES ($1,$2,1,$3,$4,$5,$6)`, [versionId, documentId, actorId, at, content, labels && JSON.stringify(labels)]);
  await db.query(`INSERT INTO founding_ratifications (id, workspace_id, version_id, recorded_by, recorded_at,
    ratified_on, reference, source_document_kind, source_draft_id, source_configuration_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [sourceId, workspaceId, versionId, actorId, at, ratifiedOn, ratificationReference,
    source.sourceDraftId ? type === 'bylaw' ? 'bylaws' : 'voting_policy' : null, source.sourceDraftId ?? null, source.sourceConfigurationId ?? null]);
  await db.query(`INSERT INTO governance_adoptions (document_id, version_id, founding_source_id, effective_at)
    VALUES ($1,$2,$3,$4)`, [documentId, versionId, sourceId, at]);
  return { documentId, versionId, editionNumber: 1, title, path: sitePath('document-version', { documentId, versionId }), ratifiedOn, ratificationReference,
    sourceDraftId: source.sourceDraftId, sourceDraftNumber: source.sourceDraftNumber, sourceDraftPath: source.sourceDraftPath };
}
