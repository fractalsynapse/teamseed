import { digestJson } from '../../runtime/src/idempotency.ts';
import { bylawDigest } from './admissions.ts';
import { completeBook } from './book-records.ts';
import { linkIssues } from './chapter-links.ts';
import { exactConfiguration, readiness, registryDigest } from './configuration-records.ts';
import type { FoundingRecord, SetupEditing, SetupStep } from './model.ts';
import type { FoundingDb } from './records.ts';

export async function editingValues(db: FoundingDb, workspace: string, record: FoundingRecord): Promise<Omit<SetupEditing, 'accountLabel' | 'csrfToken'>> {
  const { draft } = record;
  const votingConfiguration = record.configuration_id ? await exactConfiguration(db, workspace, record.configuration_id) : null;
  const chamberLinkIssues = linkIssues(draft.chambers, draft.bylaws, record.document_drafts.bylaws);
  let nextStep: SetupStep = 'review';
  if (!draft.organizationName || !draft.purposeAndObjectives) nextStep = 'purpose-objectives';
  else if (!draft.bylaws || !completeBook(draft.bylaws)) nextStep = 'bylaws';
  else if (!draft.chambers.length || chamberLinkIssues.length || draft.chambers.some(chamber => !chamber.bylawSections?.length)) nextStep = 'chambers';
  else if (!readiness(votingConfiguration, draft.chambers, draft.bylaws, record.document_drafts.bylaws)) nextStep = 'voting-policy';
  return { state: 'editing', revision: record.revision, savedAt: record.saved_at.toISOString(), nextStep, draft,
    documentDrafts: record.document_drafts, ratifications: record.ratifications,
    chamberRegistrySha256: registryDigest(draft.chambers), votingConfiguration, configurationApproval: record.configuration_approval,
    chamberLinkIssues, ...(draft.purposeAndObjectives && { purposeAndObjectivesSha256: digestJson(draft.purposeAndObjectives) }),
    ...(draft.bylaws && { bylawBodySha256: bylawDigest(draft.bylaws.bodyMarkdown) }) };
}
