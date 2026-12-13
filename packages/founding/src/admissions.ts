import { createHash } from 'node:crypto';
import { citeBylaw, type RecordedAdmission } from '../../access/src/membership/admission-policy.ts';
import type { FoundingChamber, FoundingDocument, FoundingEdition } from './model.ts';

export const bylawDigest = (markdown: string) => createHash('sha256').update(markdown, 'utf8').digest('hex');

export function foundAdmission(chamber: FoundingChamber, text: FoundingDocument, edition: FoundingEdition,
  founder: string, anchor?: string): RecordedAdmission | null {
  const choice = chamber.admission;
  if (!choice || !anchor) return chamber.admissionMode ? null : { state: 'unconfigured' };
  const bylaw = citeBylaw({ documentId: edition.documentId, versionId: edition.versionId, sectionId: anchor }, text.bodyMarkdown);
  return choice.kind === 'human_review'
    ? { state: 'human_review', bylaw, reviewerIds: [founder], authorityLabel: choice.authorityLabel, requiresDecision: choice.requiresDecision }
    : { state: 'connection_required', bylaw, sourceLabel: choice.sourceLabel };
}
