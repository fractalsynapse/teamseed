import { digestJson } from '../../runtime/src/idempotency.ts';
import { bylawDigest } from './admissions.ts';
import { asBook, completeBook } from './book-records.ts';
import { linkIssues } from './chapter-links.ts';
import { configurationFromRules } from './configuration-rules.ts';
import { exactConfiguration, readiness, registryDigest, saveConfiguration } from './configuration-records.ts';
import { exactDraft, migrateLegacyDraft } from './draft-history.ts';
import type { FoundingAdmission, FoundingDraft, FoundingRecord, SetupEditing, SetupStep } from './model.ts';
import type { FoundingProof } from './proof.ts';
import { renderBookMarkdown } from '../../knowledge/src/reader-markdown.ts';
import type { FoundingDb } from './records.ts';

export async function prepareRedesign(db: FoundingDb, workspace: string, input: FoundingRecord, proof: FoundingProof) {
  if (input.redesigned || input.state !== 'claimed') return input;
  const record = await migrateLegacyDraft(db, workspace, input, proof.display_name);
  const snapshot = record.document_drafts.bylaws ? await exactDraft(db, workspace, 'bylaws', record.document_drafts.bylaws) : null;
  const book = snapshot ? asBook(snapshot.document) : undefined;
  const { policy, bylaws: _, ...stored } = record.draft;
  const chambers = stored.chambers.map(chamber => {
    const { admission, ...base } = chamber;
    if (!admission || 'bylawSection' in admission) return chamber;
    const legacy = admission as FoundingAdmission & { sectionId: string; bylawBodySha256: string };
    if (!book || !snapshot || bylawDigest(book.bodyMarkdown) !== legacy.bylawBodySha256) return base;
    const heading = renderBookMarkdown(book.bodyMarkdown).headings.find(item => item.id === legacy.sectionId);
    const matches = book.sections.filter(section => section.label === heading?.title);
    if (matches.length !== 1) return base;
    const bylawSection = { bylawsDraftId: snapshot.draft.id, sectionId: matches[0].id };
    const { sectionId: _id, bylawBodySha256: _sha, ...choice } = legacy;
    return { ...base, bylawSections: [bylawSection], admission: { ...choice, bylawSection } };
  });
  const draft = { ...stored, chambers, ...(book && { bylaws: book }) };
  const configuration = policy && chambers.length ? await saveConfiguration(db, workspace, proof.display_name,
    { base: { configurationId: null, chamberRegistrySha256: registryDigest(chambers) },
      configuration: configurationFromRules(policy.rules, chambers) }, record, chambers, book, record.document_drafts.bylaws) : null;
  const ratifications = record.ratifications.bylaws ? { bylaws: record.ratifications.bylaws } : {};
  const { rows: [saved] } = await db.query<FoundingRecord>(`UPDATE installation_founding SET redesigned=true, draft=$2, configuration_id=$3,
    ratifications=$4, legacy_redesign=$5 WHERE workspace_id=$1 RETURNING *`,
    [workspace, draft, configuration?.id ?? null, ratifications, { draft: record.draft, ratifications: record.ratifications }]);
  return saved;
}

export async function editingValues(db: FoundingDb, workspace: string, record: FoundingRecord): Promise<Omit<SetupEditing, 'accountLabel' | 'csrfToken'>> {
  const { policy: _policy, bylaws, ...rest } = record.draft;
  const draft: FoundingDraft = { ...rest, ...(bylaws && 'sections' in bylaws && { bylaws }) };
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
