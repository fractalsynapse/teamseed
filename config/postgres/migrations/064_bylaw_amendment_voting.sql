ALTER TABLE ballots ADD COLUMN uses_bylaw_amendment boolean NOT NULL DEFAULT false;
ALTER TABLE ballots ADD COLUMN amendment_consent jsonb;
ALTER TABLE governance_decisions ADD COLUMN bylaw_approval_evidence jsonb;

CREATE TABLE bylaw_caretaker_commencement (
  workspace_id text PRIMARY KEY REFERENCES installation_founding(workspace_id),
  policy_version_id text NOT NULL REFERENCES governance_editions(id),
  commenced_at timestamptz NOT NULL,
  reference text NOT NULL,
  recorded_by text NOT NULL,
  recorded_at timestamptz NOT NULL,
  CHECK (commenced_at <= recorded_at)
);

CREATE TABLE bylaw_caretaker_activations (
  workspace_id text NOT NULL REFERENCES installation_founding(workspace_id),
  class text NOT NULL,
  activated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, class)
);

-- Preserve eligibility periods across repeat admissions. A later revocation or
-- readmission must not rewrite the electorate at a previous effective instant.
CREATE TABLE voting_membership_periods (
  membership_id text NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  PRIMARY KEY (membership_id, starts_at)
);
INSERT INTO voting_membership_periods
SELECT id, effective_at, CASE WHEN state = 'revoked' THEN updated_at END
FROM memberships WHERE effective_at IS NOT NULL AND state IN ('active', 'revoked');

CREATE FUNCTION retain_voting_membership_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.state = 'active' THEN
    IF NEW.state <> 'active' OR OLD.effective_at IS DISTINCT FROM NEW.effective_at THEN
      UPDATE voting_membership_periods
      SET ends_at = COALESCE(NEW.updated_at, clock_timestamp())
      WHERE membership_id = OLD.id AND ends_at IS NULL;
    ELSE
      RETURN NEW;
    END IF;
  END IF;
  IF NEW.state = 'active' THEN
    INSERT INTO voting_membership_periods (membership_id, starts_at)
    VALUES (NEW.id, CASE WHEN TG_OP = 'UPDATE' AND OLD.effective_at IS NOT DISTINCT FROM NEW.effective_at
      THEN GREATEST(NEW.effective_at, NEW.updated_at) ELSE NEW.effective_at END)
    ON CONFLICT (membership_id, starts_at) DO UPDATE SET ends_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER track_voting_membership AFTER INSERT OR UPDATE OF state, effective_at ON memberships
FOR EACH ROW EXECUTE FUNCTION retain_voting_membership_period();

CREATE TABLE voting_affiliation_history (
  organization_id text NOT NULL REFERENCES membership_organizations(id) ON DELETE CASCADE,
  participant_id text NOT NULL,
  verified_source text NOT NULL,
  verified_at timestamptz NOT NULL,
  revoked_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, participant_id, verified_source, verified_at)
);

CREATE FUNCTION retain_voting_affiliation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'managed_organization_affiliations' THEN
    IF OLD.revoked_at IS NOT NULL AND (NEW.revoked_at IS NULL OR OLD.verified_at IS DISTINCT FROM NEW.verified_at) THEN
      INSERT INTO voting_affiliation_history
      SELECT OLD.organization_id, OLD.participant_id, source, OLD.verified_at, OLD.revoked_at
      FROM unnest(ARRAY['teamseed_invitation', 'connected_system']) AS source
      ON CONFLICT DO NOTHING;
    END IF;
  ELSE
    IF OLD.verified_source IS NOT NULL AND (OLD.verified_source IS DISTINCT FROM NEW.verified_source
      OR OLD.verified_at IS DISTINCT FROM NEW.verified_at OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL)) THEN
      INSERT INTO voting_affiliation_history VALUES (OLD.organization_id, OLD.participant_id, OLD.verified_source,
        OLD.verified_at, COALESCE(OLD.revoked_at, clock_timestamp()))
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER track_managed_voting_affiliation AFTER UPDATE ON managed_organization_affiliations
FOR EACH ROW EXECUTE FUNCTION retain_voting_affiliation();
CREATE TRIGGER track_external_voting_affiliation AFTER UPDATE ON verified_organization_roles
FOR EACH ROW EXECUTE FUNCTION retain_voting_affiliation();

CREATE VIEW voting_affiliation_periods AS
SELECT organization_id, participant_id, verified_source, verified_at, revoked_at FROM organization_affiliation_evidence
UNION ALL SELECT * FROM voting_affiliation_history;

CREATE FUNCTION amendment_voting_members(workspace text, at_instant timestamptz, chamber text, weight_by text)
RETURNS TABLE (membership_id text, organization_name text, participants text[], weight numeric)
LANGUAGE sql STABLE AS $$
  SELECT id, organization_name, participants, weight
  FROM (
    SELECT m.id, org.name AS organization_name,
      CASE WHEN m.organization_id IS NULL THEN ARRAY[m.participant_id] ELSE ARRAY(
        SELECT DISTINCT r.participant_id FROM membership_representations r
        JOIN voting_affiliation_periods v ON v.organization_id = r.organization_id AND v.participant_id = r.participant_id
        WHERE r.membership_id = m.id AND r.organization_id = m.organization_id
          AND r.created_at <= at_instant AND (r.revoked_at IS NULL OR r.revoked_at > at_instant)
          AND v.verified_source = m.source AND v.verified_at <= at_instant AND (v.revoked_at IS NULL OR v.revoked_at > at_instant)
        ORDER BY r.participant_id) END AS participants,
      CASE WHEN weight_by = 'eligible_member' THEN 1 ELSE (
        SELECT interest.weight FROM membership_capital_interests interest WHERE interest.membership_id = m.id
          AND interest.effective_at <= at_instant ORDER BY interest.effective_at DESC LIMIT 1) END AS weight
    FROM memberships m LEFT JOIN membership_organizations org ON org.id = m.organization_id
    WHERE m.workspace_id = workspace AND m.class = chamber AND EXISTS (
      SELECT 1 FROM voting_membership_periods period WHERE period.membership_id = m.id
        AND period.starts_at <= at_instant AND (period.ends_at IS NULL OR period.ends_at > at_instant))
  ) eligible
  WHERE cardinality(participants) > 0 AND weight > 0;
$$;
