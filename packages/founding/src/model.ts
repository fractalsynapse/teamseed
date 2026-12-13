import type { VotingRules } from '../../contracts/src/voting-rules.ts';
import type { DraftEdits, DraftPointers, FoundingDocument, Ratifications } from './draft-model.ts';
import type { ChamberLinkIssue, ConfigurationApproval, ConfigurationSave, ConfigurationSnapshot, FoundingBook, PurposeAndObjectives,
  RecordedInputs, SectionLink } from './redesign-model.ts';
export type { FoundingDocument } from './draft-model.ts';

export type RatifiedDocument = FoundingDocument & { ratifiedOn: string; ratificationReference: string;
  sourceDraftId?: string; sourceDraftNumber?: number; sourceDraftPath?: string; sourceConfigurationId?: string };
export type FoundingAdmission = { bylawSection: SectionLink } & (
  { kind: 'human_review'; authorityLabel: string; initialReviewer: 'founding_administrator'; requiresDecision: boolean }
  | { kind: 'connected_system'; sourceLabel: string });
export type FoundingChamber = { class: string; name: string; admissionMode?: 'administrator_review' | 'recorded_governance_decision';
  bylawSections?: SectionLink[]; admission?: FoundingAdmission };
export type FoundingPolicy = { document: FoundingDocument; rules: VotingRules };
export type FoundingDraft = { organizationName?: string; chambers: FoundingChamber[]; purposeAndObjectives?: PurposeAndObjectives; bylaws?: FoundingBook };
export type StoredFoundingDraft = Omit<FoundingDraft, 'bylaws'> & { bylaws?: FoundingDocument | FoundingBook; policy?: FoundingPolicy };
export type CompleteDraft = { organizationName: string; chambers: FoundingChamber[]; bylaws: RatifiedDocument;
  book: FoundingBook; purpose: PurposeAndObjectives; purposeDigest: string; configuration: ConfigurationSnapshot;
  policy: { document: RatifiedDocument; rules: VotingRules } };
export type SaveSetupInput = { expectedRevision: number; draft: FoundingDraft; documentEdits?: DraftEdits; ratifications?: Ratifications;
  votingConfiguration?: ConfigurationSave; configurationApproval?: ConfigurationApproval | null };
export type FoundingEdition = { documentId: string; versionId: string; editionNumber: 1; title: string; path: string;
  ratifiedOn: string; ratificationReference: string; sourceDraftId?: string; sourceDraftNumber?: number; sourceDraftPath?: string };
export type FoundingReceipt = { id: string; organizationName: string; recordedAt: string; recordedById: string; recordedBy: string;
  workspacePath: string; invitationPath: string; bylaws: FoundingEdition; policy: FoundingEdition; recordedInputs?: RecordedInputs;
  chamberAdmissions?: { chamberId: string; name: string; state: 'unconfigured' | 'human_review' | 'connection_required'; path: string }[] };

export type SetupStep = 'purpose-objectives' | 'bylaws' | 'chambers' | 'voting-policy' | 'review';
export type SetupEditing = { state: 'editing'; accountLabel: string; csrfToken: string; revision: number; savedAt: string;
  nextStep: SetupStep; draft: FoundingDraft; documentDrafts: DraftPointers; ratifications: Ratifications;
  purposeAndObjectivesSha256?: string; chamberRegistrySha256: string; votingConfiguration: ConfigurationSnapshot | null;
  configurationApproval: ConfigurationApproval | null; chamberLinkIssues: ChamberLinkIssue[]; bylawBodySha256?: string };
export type SetupState = SetupEditing | { state: 'sign_in' | 'unavailable'; signInPath: string }
  | { state: 'claim'; accountLabel: string; csrfToken: string }
  | { state: 'completed'; receipt: FoundingReceipt } | { state: 'configured'; workspacePath: string };

export type FoundingRecord = {
  state: 'legacy' | 'unclaimed' | 'claimed' | 'completed'; issuer: string | null; subject: string | null;
  revision: number; saved_at: Date; draft: StoredFoundingDraft; credential_digest: string | null; credential_expires_at: Date | null;
  receipt: FoundingReceipt | null; founder_identity_id: string | null; document_drafts: DraftPointers; ratifications: Ratifications;
  configuration_id: string | null; configuration_approval: ConfigurationApproval | null; redesigned: boolean;
};
