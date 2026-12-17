import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { recordEditionEvidence, recordEffectiveEvidence } from './edition-evidence.ts';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { votingChamberKeys, type VotingRules } from '../../governance/src/voting-rules.ts';
import type { RatifiedDocument, FoundingEdition } from '../../founding/src/model.ts';
import type { DocumentLink, EditionContent } from './books.ts';

export async function recordFoundingEdition(publishing: Pick<PublishingDataAccess, 'versions'>, db: PoolClient, workspaceId: string, actorId: string, at: Date,
  type: 'policy' | 'bylaw' | 'purpose' | 'objective', source: RatifiedDocument, votingRules?: VotingRules,
  links: DocumentLink[] = []): Promise<FoundingEdition> {
  const documentId = `doc_${randomUUID()}`;
  const versionId = `ver_${randomUUID()}`;
  const sourceId = `ratification_${randomUUID()}`;
  const { title, summary, bodyMarkdown, ratifiedOn, ratificationReference } = source;
  const content: EditionContent = { title, summary, bodyMarkdown, links, measureTargets: [], ...(votingRules ? { votingRules } : {}) };
  const labels = votingRules ? await chamberLabelsAt(db, workspaceId, votingChamberKeys(votingRules), at) : null;
  const versions = publishing.versions;
  await versions.insertDocument(db, { id: documentId, workspaceId, kind: type, title, visibility: 'organization' });
  await versions.insertEdition(db, { id: versionId, documentId, authorId: actorId, now: at, content });
  if (labels !== null) await recordEditionEvidence(db, versionId, { chamberLabels: labels });
  await db.query(`INSERT INTO founding_ratifications (id, workspace_id, version_id, recorded_by, recorded_at,
    ratified_on, reference, source_document_kind, source_draft_id, source_configuration_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [sourceId, workspaceId, versionId, actorId, at, ratifiedOn, ratificationReference,
    source.sourceDraftId ? type === 'bylaw' ? 'bylaws' : 'voting_policy' : null, source.sourceDraftId ?? null, source.sourceConfigurationId ?? null]);
  await versions.recordEffectiveEdition(db, { documentId, versionId, effectiveAt: at });
  await recordEffectiveEvidence(db, versionId, { ratificationId: sourceId });
  return { documentId, versionId, editionNumber: 1, title, path: sitePath('document-version', { documentId, versionId }), ratifiedOn, ratificationReference,
    sourceDraftId: source.sourceDraftId, sourceDraftNumber: source.sourceDraftNumber, sourceDraftPath: source.sourceDraftPath };
}
