import type { VotingRules } from '../../contracts/src/voting-rules.ts';

export type FoundingDocument = { title: string; summary: string; bodyMarkdown: string; ratifiedOn: string; ratificationReference: string };
export type FoundingChamber = { class: string; name: string; admissionMode: 'administrator_review' | 'recorded_governance_decision' };
export type FoundingPolicy = { document: FoundingDocument; rules: VotingRules };
export type FoundingDraft = { organizationName?: string; chambers: FoundingChamber[]; bylaws?: FoundingDocument; policy?: FoundingPolicy };
export type CompleteDraft = { organizationName: string; chambers: FoundingChamber[]; bylaws: FoundingDocument; policy: FoundingPolicy };
export type FoundingEdition = { documentId: string; versionId: string; editionNumber: 1; title: string; path: string;
  ratifiedOn: string; ratificationReference: string };
export type FoundingReceipt = { id: string; organizationName: string; recordedAt: string; recordedById: string; recordedBy: string;
  workspacePath: string; invitationPath: string; bylaws: FoundingEdition; policy: FoundingEdition };

export type SetupEditing = { state: 'editing'; accountLabel: string; csrfToken: string; revision: number; savedAt: string;
  nextStep: ReturnType<typeof nextStep>; draft: FoundingDraft };
export type SetupState = SetupEditing | { state: 'sign_in' | 'unavailable'; signInPath: string }
  | { state: 'claim'; accountLabel: string; csrfToken: string }
  | { state: 'completed'; receipt: FoundingReceipt } | { state: 'configured'; workspacePath: string };

export type FoundingRecord = {
  state: 'legacy' | 'unclaimed' | 'claimed' | 'completed'; issuer: string | null; subject: string | null;
  revision: number; saved_at: Date; draft: FoundingDraft; credential_digest: string | null; credential_expires_at: Date | null;
  receipt: FoundingReceipt | null; founder_identity_id: string | null;
};

export function nextStep(draft: FoundingDraft) {
  if (!draft.organizationName) return 'organization';
  if (!draft.chambers.length) return 'chambers';
  if (!draft.bylaws || !draft.policy) return 'documents';
  return 'review';
}
