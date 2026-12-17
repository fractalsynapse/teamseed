import type { AmendmentScenario, VotingRules } from '../../governance/src/voting-rules.ts';
import type { ChamberTallyInput } from '../../governance/src/voting-tally.ts';
import type { DraftSection } from './draft-model.ts';

export type EntryKind = 'preamble' | 'article' | 'section' | 'notes' | 'unclassified';
export type BookSection = DraftSection & { entryKind: EntryKind; title: string | null; displayNumber: string | null };
export type FoundingBook = { title: string; bodyMarkdown: string; sections: BookSection[] };
export type PurposeAndObjectives = { bodyMarkdown: string; objectives: { id: string; title: string; bodyMarkdown: string }[] };
export type SectionLink = { bylawsDraftId: string; sectionId: string };
export type ChamberLinkIssue = { class: string; reason: 'section_changed' | 'section_removed'; savedLink: SectionLink; currentLink?: SectionLink };
export type ImportInput = { expectedRevision: number; bodyMarkdown: string; title?: string; sourceDraftNumber?: number };
export type ImportPreview = { expectedRevision: number; existingDraftId: string | null; matchesCurrent: boolean; candidate: FoundingBook;
  sourceDraftNumber?: number; issues: { code: 'no_recognized_articles' | 'ambiguous_boundary' | 'review_preamble' | 'review_drafting_notes'; sectionId: string | null }[] };

type Aggregation = VotingRules['aggregation'];
type Weighted = Extract<Aggregation, { method: 'weighted_class_share' }>;
export type ConfigurationChamber = Partial<Omit<VotingRules['chambers'][number], 'class'>> & {
  class: string; participation?: 'included' | 'excluded'; relativeWeight?: string; consentRequired?: boolean };
export type Configuration = Partial<Omit<VotingRules, 'chambers' | 'aggregation'>> & {
  method?: Aggregation['method']; chambers: ConfigurationChamber[]; approval?: Weighted['approval']; requireAllClassQuorums?: boolean;
  separateApprovalSections?: SectionLink[] };
export type ConfigurationBase = { configurationId: string | null; chamberRegistrySha256: string };
export type ConfigurationSave = { base: ConfigurationBase; configuration: Configuration; sourceSuggestionId?: string };
export type ConfigurationApproval = { configurationId: string; approvedOn: string; approvalReference: string };
export type ConfigurationSnapshot = { id: string; number: number; parentId: string | null; savedAt: string; savedBy: string;
  chamberRegistrySha256: string; configuration: Configuration; rules: VotingRules | null; missingFields: string[]; sourceSuggestionId?: string; path: string };
export type SandboxInput = { expectedRevision: number; chamberRegistrySha256: string; configuration: Configuration; chambers: ChamberTallyInput[];
  amendmentScenario?: AmendmentScenario };
export type ExactCompletion = { expectedRevision: number; purposeAndObjectivesSha256: string; bylawsDraftId: string;
  chamberRegistrySha256: string; votingConfigurationId: string; confirmRatified: true };
export type RecordedEdition = { documentId: string; versionId: string; path: string };
export type RecordedInputs = { purposeAndObjectivesSha256: string; chamberRegistrySha256: string; purpose: RecordedEdition;
  objectives: { objectiveId: string; edition: RecordedEdition }[]; chambers: { chamberId: string; class: string; name: string;
    sections: { sectionId: string; path: string }[] }[]; configurationId: string; configurationPath: string };
