ALTER TABLE membership_decisions
  ADD COLUMN direct_admission_evidence jsonb,
  ADD COLUMN end_membership_evidence jsonb,
  ADD CHECK (direct_admission_evidence IS NULL OR decision = 'admit'),
  ADD CHECK (end_membership_evidence IS NULL OR decision = 'revoke');
