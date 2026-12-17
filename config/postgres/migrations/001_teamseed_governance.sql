-- Fresh TeamSeed governance schema. TreeSeed creates the shared publishing schema first.

SET LOCAL check_function_bodies = false;

CREATE FUNCTION public.amendment_voting_members(workspace text, at_instant timestamp with time zone, chamber text, weight_by text) RETURNS TABLE(membership_id text, organization_name text, participants text[], weight numeric)
    LANGUAGE sql STABLE
    AS $$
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

CREATE FUNCTION public.seed_example_chambers(workspace text) RETURNS void
    LANGUAGE sql
    AS $$
  WITH seeded AS (
    INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, legacy_position, updated_at)
    SELECT workspace, 'chamber_' || legacy.class, legacy.class, legacy.name, legacy.source, legacy.mode, legacy.position, '1970-01-01Z'
    FROM (VALUES
      ('employee', 'Employee chamber', 'employee_system', NULL, 1),
      ('customer', 'Customer chamber', 'platfolio', NULL, 2),
      ('supplier', 'Supplier chamber', 'platfolio', NULL, 3),
      ('investor', 'Investor chamber', 'investor_admission', 'administrator_review', 4)
    ) AS legacy(class, name, source, mode, position)
    ON CONFLICT (workspace_id, class) DO NOTHING
    RETURNING *
  )
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
  SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM seeded
$$;

CREATE FUNCTION public.retain_voting_affiliation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE FUNCTION public.retain_voting_membership_period() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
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

CREATE TABLE public.account_reauthentication_intents (
    id text NOT NULL,
    identity_id text NOT NULL,
    session_digest text NOT NULL,
    request_key text NOT NULL,
    editor text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    CONSTRAINT account_reauthentication_intents_editor_check CHECK ((editor = ANY (ARRAY['email'::text, 'password'::text])))
);

CREATE TABLE public.account_sign_in_changes (
    id text NOT NULL,
    identity_id text NOT NULL,
    session_digest text NOT NULL,
    start_key text NOT NULL,
    request_digest text NOT NULL,
    kind text NOT NULL,
    proposed_value text,
    provider_snapshot text NOT NULL,
    code_digest text,
    new_email_code_digest text,
    attempts integer DEFAULT 0 NOT NULL,
    state text NOT NULL,
    confirm_key text,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    saved_at timestamp with time zone,
    single_email_proof boolean DEFAULT false NOT NULL,
    CONSTRAINT account_sign_in_changes_attempts_check CHECK (((attempts >= 0) AND (attempts <= 5))),
    CONSTRAINT account_sign_in_changes_kind_check CHECK ((kind = ANY (ARRAY['username'::text, 'email'::text, 'password'::text]))),
    CONSTRAINT account_sign_in_changes_state_check CHECK ((state = ANY (ARRAY['sending'::text, 'pending'::text, 'delivery_failed'::text, 'replaced'::text, 'writing'::text, 'unconfirmed'::text, 'saved'::text])))
);

CREATE TABLE public.agent_grants (
    id text NOT NULL,
    workspace_id text NOT NULL,
    agent_id text NOT NULL,
    sponsor_id text NOT NULL,
    scopes text[] NOT NULL,
    team_id text,
    target_ids text[] NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    revoked_at timestamp with time zone,
    revoke_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT agent_grants_scopes_check CHECK ((cardinality(scopes) > 0))
);

CREATE TABLE public.authority_grants (
    id text NOT NULL,
    workspace_id text NOT NULL,
    participant_id text NOT NULL,
    team_id text,
    capabilities text[] NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    issued_by text NOT NULL,
    issued_at timestamp with time zone DEFAULT now() NOT NULL,
    reason text NOT NULL,
    revoked_by text,
    revoked_at timestamp with time zone,
    revoke_reason text,
    CONSTRAINT authority_grants_capabilities_check CHECK ((cardinality(capabilities) > 0))
);

CREATE TABLE public.ballot_participation (
    id text NOT NULL,
    ballot_id text NOT NULL,
    membership_id text NOT NULL,
    participant_id text NOT NULL
);

CREATE TABLE public.ballot_seats (
    ballot_id text NOT NULL,
    membership_id text NOT NULL,
    class text NOT NULL,
    represented_name text,
    weight numeric(27,9) NOT NULL,
    CONSTRAINT ballot_seats_class_check CHECK ((class ~ '^[a-z][a-z0-9_-]{0,63}$'::text)),
    CONSTRAINT ballot_seats_weight_check CHECK ((weight > (0)::numeric))
);

CREATE TABLE public.ballot_votes (
    id text NOT NULL,
    ballot_id text NOT NULL,
    membership_id text NOT NULL,
    participant_id text NOT NULL,
    participation_id text NOT NULL,
    entitlement text NOT NULL,
    choice text NOT NULL,
    received_at timestamp with time zone NOT NULL,
    CONSTRAINT ballot_votes_choice_check CHECK ((choice = ANY (ARRAY['approve'::text, 'reject'::text, 'abstain'::text])))
);

CREATE TABLE public.ballots (
    id text NOT NULL,
    document_id text NOT NULL,
    proposal_id text NOT NULL,
    candidate_version_id text NOT NULL,
    policy_version_id text NOT NULL,
    opens_at timestamp with time zone NOT NULL,
    closes_at timestamp with time zone NOT NULL,
    effective_at_if_adopted timestamp with time zone,
    terminal_state text,
    snapshot_recorded_at timestamp with time zone,
    mode text NOT NULL,
    created_at timestamp with time zone NOT NULL,
    created_by text NOT NULL,
    cancelled_at timestamp with time zone,
    cancelled_by text,
    cancel_reason text,
    decision_id text,
    chamber_labels jsonb,
    uses_bylaw_amendment boolean DEFAULT false NOT NULL,
    amendment_consent jsonb,
    CONSTRAINT ballots_check CHECK ((opens_at < closes_at)),
    CONSTRAINT ballots_check1 CHECK (((effective_at_if_adopted IS NULL) OR (effective_at_if_adopted >= closes_at))),
    CONSTRAINT ballots_check2 CHECK (((NOT (terminal_state IS DISTINCT FROM 'finalized'::text)) = (decision_id IS NOT NULL))),
    CONSTRAINT ballots_mode_check CHECK ((mode = ANY (ARRAY['sandbox'::text, 'binding'::text]))),
    CONSTRAINT ballots_terminal_state_check CHECK ((terminal_state = ANY (ARRAY['finalized'::text, 'cancelled'::text])))
);

CREATE TABLE public.browser_return_intents (
    id text NOT NULL,
    browser_digest text NOT NULL,
    destination text NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE TABLE public.bundled_verified_addresses (
    identity_id text NOT NULL,
    workspace_id text NOT NULL,
    email text NOT NULL,
    verified_at timestamp with time zone NOT NULL
);

CREATE TABLE public.bylaw_caretaker_activations (
    workspace_id text NOT NULL,
    class text NOT NULL,
    activated_at timestamp with time zone NOT NULL
);

CREATE TABLE public.bylaw_caretaker_commencement (
    workspace_id text NOT NULL,
    policy_version_id text NOT NULL,
    commenced_at timestamp with time zone NOT NULL,
    reference text NOT NULL,
    recorded_by text NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    CONSTRAINT bylaw_caretaker_commencement_check CHECK ((commenced_at <= recorded_at))
);

CREATE TABLE public.chamber_admission_holders (
    workspace_id text NOT NULL,
    chamber_id text NOT NULL,
    connection_id text NOT NULL,
    external_holder_id text NOT NULL,
    holder_kind text NOT NULL,
    holder_id text NOT NULL,
    evidence_ref text NOT NULL,
    verified_by text NOT NULL,
    verified_at timestamp with time zone NOT NULL,
    CONSTRAINT chamber_admission_holders_holder_kind_check CHECK ((holder_kind = ANY (ARRAY['individual'::text, 'organization'::text])))
);

CREATE TABLE public.chamber_eligibility_receipts (
    workspace_id text NOT NULL,
    chamber_id text NOT NULL,
    connection_id text NOT NULL,
    external_holder_id text NOT NULL,
    source_revision bigint NOT NULL,
    request_digest text NOT NULL,
    receipt jsonb NOT NULL,
    evidence_ref text NOT NULL,
    observed_at timestamp with time zone NOT NULL,
    admission_bylaw jsonb NOT NULL,
    actor_id text NOT NULL,
    CONSTRAINT chamber_eligibility_receipts_source_revision_check CHECK ((source_revision > 0))
);

CREATE TABLE public.chamber_revisions (
    workspace_id text NOT NULL,
    class text NOT NULL,
    revision integer NOT NULL,
    name text NOT NULL,
    state text NOT NULL,
    admission_mode text,
    actor_id text,
    recorded_at timestamp with time zone NOT NULL,
    admission jsonb
);

CREATE TABLE public.cooperative_voting_policies (
    workspace_id text NOT NULL,
    document_id text NOT NULL
);

CREATE TABLE public.founding_browser_sessions (
    identifier_digest text NOT NULL,
    workspace_id text NOT NULL,
    issuer text NOT NULL,
    subject text NOT NULL,
    display_name text NOT NULL,
    email text NOT NULL,
    logout_hint text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    absolute_expires_at timestamp with time zone NOT NULL
);

CREATE TABLE public.founding_document_drafts (
    workspace_id text NOT NULL,
    kind text NOT NULL,
    id text NOT NULL,
    draft_number integer NOT NULL,
    parent_draft_id text,
    snapshot jsonb NOT NULL,
    CONSTRAINT founding_document_drafts_draft_number_check CHECK ((draft_number > 0)),
    CONSTRAINT founding_document_drafts_kind_check CHECK ((kind = ANY (ARRAY['bylaws'::text, 'voting_policy'::text])))
);

CREATE TABLE public.founding_draft_events (
    id bigint NOT NULL,
    workspace_id text NOT NULL,
    event text NOT NULL,
    actor_id text NOT NULL,
    target_id text NOT NULL,
    recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

ALTER TABLE public.founding_draft_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.founding_draft_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.founding_draft_grants (
    workspace_id text NOT NULL,
    id text NOT NULL,
    agent_id text NOT NULL,
    issuer text NOT NULL,
    client_id text NOT NULL,
    subject text NOT NULL,
    issued_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    payload jsonb NOT NULL
);

CREATE TABLE public.founding_draft_suggestions (
    workspace_id text NOT NULL,
    grant_id text NOT NULL,
    id text NOT NULL,
    submitted_at timestamp with time zone NOT NULL,
    suggestion jsonb NOT NULL
);

CREATE TABLE public.founding_ratifications (
    id text NOT NULL,
    workspace_id text NOT NULL,
    version_id text NOT NULL,
    recorded_by text NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    ratified_on date NOT NULL,
    reference text NOT NULL,
    source_document_kind text,
    source_draft_id text,
    source_configuration_id text,
    CONSTRAINT founding_ratifications_check CHECK (((source_document_kind IS NULL) = (source_draft_id IS NULL)))
);

CREATE TABLE public.founding_voting_configurations (
    workspace_id text NOT NULL,
    id text NOT NULL,
    number integer NOT NULL,
    parent_id text,
    snapshot jsonb NOT NULL,
    CONSTRAINT founding_voting_configurations_number_check CHECK ((number > 0))
);

CREATE TABLE public.governance_decisions (
    id text NOT NULL,
    ballot_id text NOT NULL,
    outcome text NOT NULL,
    class_tallies jsonb NOT NULL,
    decided_at timestamp with time zone NOT NULL,
    decided_by text NOT NULL,
    effective_at timestamp with time zone,
    adopted_version_id text,
    bylaw_approval_evidence jsonb,
    CONSTRAINT governance_decisions_check CHECK (((effective_at IS NULL) = (adopted_version_id IS NULL))),
    CONSTRAINT governance_decisions_check1 CHECK (((effective_at IS NULL) OR ((effective_at >= decided_at) AND (outcome = 'adopted'::text)))),
    CONSTRAINT governance_decisions_outcome_check CHECK ((outcome = ANY (ARRAY['adopted'::text, 'rejected'::text, 'no_quorum'::text])))
);

CREATE TABLE public.identity_connections (
    id text NOT NULL,
    workspace_id text NOT NULL,
    provider text NOT NULL,
    issuer text NOT NULL,
    client_id text NOT NULL,
    credential_ref text NOT NULL,
    state text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    checked_at timestamp with time zone,
    check_revision integer,
    check_succeeded boolean,
    enabled boolean DEFAULT false NOT NULL,
    changed_by text,
    reason text,
    CONSTRAINT identity_connections_provider_check CHECK (((provider ~ '^[a-z][a-z0-9_-]{0,63}$'::text) AND (provider <> 'teamseed'::text))),
    CONSTRAINT identity_connections_state_check CHECK ((state = ANY (ARRAY['unconfigured'::text, 'configured'::text, 'verified'::text, 'failed'::text, 'disabled'::text])))
);

CREATE TABLE public.identity_link_intents (
    id text NOT NULL,
    participant_id text NOT NULL,
    session_proof text NOT NULL,
    provider text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    recovery_id text,
    CONSTRAINT identity_link_intents_provider_check CHECK ((provider ~ '^[a-z][a-z0-9_-]{0,63}$'::text))
);

CREATE TABLE public.identity_recovery_cases (
    id text NOT NULL,
    workspace_id text NOT NULL,
    participant_a text NOT NULL,
    participant_b text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    disposition jsonb,
    CONSTRAINT identity_recovery_cases_check CHECK ((participant_a <> participant_b))
);

CREATE TABLE public.identity_recovery_proofs (
    recovery_id text NOT NULL,
    participant_id text NOT NULL,
    identity_id text NOT NULL,
    verified_at timestamp with time zone,
    expires_at timestamp with time zone,
    CONSTRAINT identity_recovery_proofs_check CHECK (((verified_at IS NULL) = (expires_at IS NULL))),
    CONSTRAINT identity_recovery_proofs_check1 CHECK ((expires_at > verified_at))
);

CREATE TABLE public.installation_founding (
    workspace_id text NOT NULL,
    state text NOT NULL,
    credential_digest text,
    credential_expires_at timestamp with time zone,
    issuer text,
    subject text,
    revision integer DEFAULT 1 NOT NULL,
    saved_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    draft jsonb DEFAULT '{"chambers": []}'::jsonb NOT NULL,
    founder_identity_id text,
    receipt jsonb,
    document_drafts jsonb DEFAULT '{"bylaws": null, "voting_policy": null}'::jsonb NOT NULL,
    ratifications jsonb DEFAULT '{}'::jsonb NOT NULL,
    configuration_id text,
    configuration_approval jsonb,
    redesigned boolean DEFAULT false NOT NULL,
    legacy_redesign jsonb,
    CONSTRAINT installation_founding_check CHECK (((credential_digest IS NULL) = (credential_expires_at IS NULL))),
    CONSTRAINT installation_founding_check1 CHECK (((credential_digest IS NULL) OR (state = 'unclaimed'::text))),
    CONSTRAINT installation_founding_check2 CHECK ((((issuer IS NOT NULL) AND (subject IS NOT NULL)) = (state = ANY (ARRAY['claimed'::text, 'completed'::text])))),
    CONSTRAINT installation_founding_check3 CHECK ((((receipt IS NOT NULL) AND (founder_identity_id IS NOT NULL)) = (state = 'completed'::text))),
    CONSTRAINT installation_founding_revision_check CHECK ((revision > 0)),
    CONSTRAINT installation_founding_state_check CHECK ((state = ANY (ARRAY['legacy'::text, 'unclaimed'::text, 'claimed'::text, 'completed'::text])))
);

CREATE TABLE public.invitation_account_deliveries (
    invitation_id text NOT NULL,
    revision integer NOT NULL,
    status text NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT invitation_account_deliveries_revision_check CHECK ((revision > 0)),
    CONSTRAINT invitation_account_deliveries_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'dispatching'::text, 'complete'::text, 'needs_review'::text])))
);

CREATE TABLE public.knowledge_xml_backup_jobs (
    id text NOT NULL,
    workspace_id text NOT NULL,
    series_id text NOT NULL,
    requested_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    state text NOT NULL,
    started_at timestamp with time zone,
    snapshot_id text,
    problem jsonb,
    CONSTRAINT knowledge_xml_backup_jobs_check CHECK (((state = 'ready'::text) = (snapshot_id IS NOT NULL))),
    CONSTRAINT knowledge_xml_backup_jobs_check1 CHECK (((state = 'failed'::text) = (problem IS NOT NULL))),
    CONSTRAINT knowledge_xml_backup_jobs_state_check CHECK ((state = ANY (ARRAY['queued'::text, 'creating'::text, 'ready'::text, 'failed'::text])))
);

CREATE TABLE public.knowledge_xml_backup_recipes (
    snapshot_id text NOT NULL,
    prefix_digest text NOT NULL,
    blobs jsonb NOT NULL
);

CREATE TABLE public.knowledge_xml_imports (
    id text NOT NULL,
    workspace_id text NOT NULL,
    owner_digest text NOT NULL,
    file_sha256 text NOT NULL,
    review jsonb NOT NULL,
    payload jsonb,
    expires_at timestamp with time zone NOT NULL,
    receipt jsonb,
    bound_administrator_id text
);

CREATE TABLE public.knowledge_xml_restoration (
    workspace_id text NOT NULL,
    source_workspace_id text NOT NULL,
    import_id text NOT NULL,
    administrator_id text NOT NULL,
    mode text NOT NULL,
    integration_delivery_paused boolean DEFAULT true NOT NULL,
    identity_id text NOT NULL,
    CONSTRAINT knowledge_xml_restoration_mode_check CHECK ((mode = ANY (ARRAY['recovery'::text, 'test_copy'::text])))
);

CREATE TABLE public.knowledge_xml_template_releases (
    snapshot_id text NOT NULL,
    template_id text NOT NULL,
    title text NOT NULL,
    released_at timestamp with time zone NOT NULL,
    withdrawn_at timestamp with time zone
);

CREATE TABLE public.knowledge_xml_template_reviews (
    id text NOT NULL,
    template_id text NOT NULL,
    private_snapshot_id text NOT NULL,
    public_snapshot_id text NOT NULL,
    revision integer NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE TABLE public.knowledge_xml_templates (
    id text NOT NULL,
    workspace_id text NOT NULL,
    private_series_id text NOT NULL,
    public_series_id text NOT NULL,
    revision integer NOT NULL,
    draft jsonb NOT NULL,
    graph jsonb NOT NULL,
    state text NOT NULL,
    CONSTRAINT knowledge_xml_templates_revision_check CHECK ((revision > 0)),
    CONSTRAINT knowledge_xml_templates_state_check CHECK ((state = ANY (ARRAY['private'::text, 'published'::text, 'withdrawn'::text])))
);

CREATE TABLE public.library_cursor_keys (
    workspace_id text NOT NULL,
    signing_key text DEFAULT ((gen_random_uuid())::text || (gen_random_uuid())::text) NOT NULL
);

CREATE TABLE public.local_fixture_manifests (
    workspace_id text NOT NULL,
    manifest jsonb NOT NULL
);

CREATE TABLE public.local_sign_in_continuations (
    state text NOT NULL,
    browser_digest text NOT NULL,
    verifier text NOT NULL,
    nonce text NOT NULL,
    destination text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    provider text DEFAULT 'teamseed'::text NOT NULL,
    link_participant_id text,
    link_session_proof text,
    after_provider_logout boolean DEFAULT false NOT NULL,
    connection_check_id text,
    connection_check_revision integer,
    recovery_id text,
    reauthentication_identity_id text,
    CONSTRAINT local_sign_in_continuations_provider_check CHECK ((provider ~ '^[a-z][a-z0-9_-]{0,63}$'::text))
);

CREATE TABLE public.managed_admission_evidence (
    membership_id text NOT NULL,
    membership_revision integer NOT NULL,
    decision_id text NOT NULL,
    authorized_outcome text NOT NULL,
    verification_statement text NOT NULL,
    verified_by text NOT NULL,
    verified_at timestamp with time zone NOT NULL,
    CONSTRAINT managed_admission_evidence_authorized_outcome_check CHECK ((authorized_outcome = ANY (ARRAY['admit'::text, 'decline'::text])))
);

CREATE TABLE public.managed_organization_affiliations (
    organization_id text NOT NULL,
    participant_id text NOT NULL,
    evidence_reference text NOT NULL,
    verified_by text NOT NULL,
    verified_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone
);

CREATE TABLE public.membership_admission_evidence (
    membership_id text NOT NULL,
    decision_id text NOT NULL,
    verified_by text NOT NULL,
    verified_at timestamp with time zone NOT NULL
);

CREATE TABLE public.membership_capital_interests (
    membership_id text NOT NULL,
    effective_at timestamp with time zone NOT NULL,
    weight numeric(27,9) NOT NULL,
    evidence_ref text NOT NULL,
    CONSTRAINT membership_capital_interests_weight_check CHECK ((weight >= (0)::numeric))
);

CREATE TABLE public.membership_decisions (
    membership_id text NOT NULL,
    revision integer NOT NULL,
    actor_id text NOT NULL,
    decision text NOT NULL,
    reason text NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    member_summary text,
    chamber_name text,
    admission_bylaw jsonb,
    direct_admission_evidence jsonb,
    end_membership_evidence jsonb,
    CONSTRAINT membership_decisions_check CHECK (((direct_admission_evidence IS NULL) OR (decision = 'admit'::text))),
    CONSTRAINT membership_decisions_check1 CHECK (((end_membership_evidence IS NULL) OR (decision = 'revoke'::text))),
    CONSTRAINT membership_decisions_decision_check CHECK ((decision = ANY (ARRAY['admit'::text, 'decline'::text, 'revoke'::text])))
);

CREATE TABLE public.membership_invitations (
    id text NOT NULL,
    workspace_id text NOT NULL,
    email text NOT NULL,
    class text NOT NULL,
    organization_id text,
    issued_by text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    state text NOT NULL,
    accepted_membership_id text,
    reason text,
    recipient_display_name text,
    chamber_name text,
    affiliation_evidence text,
    account_setup text,
    enrollment_subject text,
    restore_detached boolean DEFAULT false NOT NULL,
    CONSTRAINT membership_invitations_account_setup_check CHECK ((account_setup = ANY (ARRAY['existing_account'::text, 'pending'::text, 'sent'::text, 'needs_review'::text]))),
    CONSTRAINT membership_invitations_check CHECK (((state = 'accepted'::text) = (accepted_membership_id IS NOT NULL))),
    CONSTRAINT membership_invitations_recipient_display_name_check CHECK (((char_length(recipient_display_name) >= 1) AND (char_length(recipient_display_name) <= 240))),
    CONSTRAINT membership_invitations_state_check CHECK ((state = ANY (ARRAY['pending'::text, 'accepted'::text, 'expired'::text, 'revoked'::text])))
);

CREATE TABLE public.membership_organizations (
    id text NOT NULL,
    workspace_id text NOT NULL,
    name text NOT NULL
);

CREATE TABLE public.membership_representations (
    id text NOT NULL,
    membership_id text NOT NULL,
    organization_id text NOT NULL,
    participant_id text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    created_by text NOT NULL,
    reason text NOT NULL,
    revoked_by text,
    revoke_reason text
);

CREATE TABLE public.membership_request_evidence (
    membership_id text NOT NULL,
    participant_id text NOT NULL,
    statement text NOT NULL,
    evidence jsonb NOT NULL,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.memberships (
    id text NOT NULL,
    workspace_id text NOT NULL,
    participant_id text NOT NULL,
    class text NOT NULL,
    organization_id text,
    state text NOT NULL,
    source text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    effective_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    pending_since timestamp with time zone,
    admission_mode text,
    admission_bylaw jsonb,
    admission_connection_id text,
    CONSTRAINT memberships_admission_mode_check CHECK ((admission_mode = ANY (ARRAY['administrator_review'::text, 'recorded_governance_decision'::text]))),
    CONSTRAINT memberships_check CHECK (((state <> 'active'::text) OR (effective_at IS NOT NULL))),
    CONSTRAINT memberships_check1 CHECK (((state <> 'pending'::text) OR (pending_since IS NOT NULL))),
    CONSTRAINT memberships_source_check CHECK ((source = ANY (ARRAY['employee_system'::text, 'platfolio'::text, 'investor_admission'::text, 'teamseed_invitation'::text, 'connected_system'::text]))),
    CONSTRAINT memberships_state_check CHECK ((state = ANY (ARRAY['pending'::text, 'active'::text, 'declined'::text, 'revoked'::text])))
);

CREATE TABLE public.notice_preferences (
    workspace_id text NOT NULL,
    participant_id text NOT NULL,
    enabled_topics text[] NOT NULL
);

CREATE TABLE public.notice_reads (
    event_id text NOT NULL,
    participant_id text NOT NULL,
    read_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

CREATE TABLE public.verified_organization_roles (
    organization_id text NOT NULL,
    participant_id text NOT NULL,
    evidence_ref text NOT NULL,
    verified_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    verified_source text,
    CONSTRAINT verified_organization_roles_verified_source_check CHECK ((verified_source = ANY (ARRAY['employee_system'::text, 'platfolio'::text, 'investor_admission'::text])))
);

CREATE VIEW public.organization_affiliation_evidence AS
 SELECT verified_organization_roles.organization_id,
    verified_organization_roles.participant_id,
    verified_organization_roles.evidence_ref,
    verified_organization_roles.verified_at,
    verified_organization_roles.revoked_at,
    verified_organization_roles.verified_source
   FROM public.verified_organization_roles
UNION ALL
 SELECT managed_organization_affiliations.organization_id,
    managed_organization_affiliations.participant_id,
    managed_organization_affiliations.evidence_reference AS evidence_ref,
    managed_organization_affiliations.verified_at,
    managed_organization_affiliations.revoked_at,
    'teamseed_invitation'::text AS verified_source
   FROM public.managed_organization_affiliations
UNION ALL
 SELECT managed_organization_affiliations.organization_id,
    managed_organization_affiliations.participant_id,
    managed_organization_affiliations.evidence_reference AS evidence_ref,
    managed_organization_affiliations.verified_at,
    managed_organization_affiliations.revoked_at,
    'connected_system'::text AS verified_source
   FROM public.managed_organization_affiliations;

CREATE TABLE public.organization_brand_assets (
    workspace_id text NOT NULL,
    asset text NOT NULL,
    digest text,
    image bytea,
    brightness real,
    contrast real,
    CONSTRAINT organization_brand_assets_asset_check CHECK ((asset = ANY (ARRAY['logo'::text, 'wordmark'::text, 'favicon'::text]))),
    CONSTRAINT organization_brand_assets_brightness_check CHECK (((brightness >= (0.1)::double precision) AND (brightness <= (4)::double precision))),
    CONSTRAINT organization_brand_assets_check CHECK (((digest IS NULL) = (image IS NULL))),
    CONSTRAINT organization_brand_assets_contrast_check CHECK (((contrast >= (0.1)::double precision) AND (contrast <= (4)::double precision))),
    CONSTRAINT organization_brand_assets_digest_check CHECK ((digest ~ '^[0-9a-f]{64}$'::text))
);

CREATE TABLE public.organization_presentation_events (
    workspace_id text NOT NULL,
    actor_id text NOT NULL,
    section text NOT NULL,
    revision integer NOT NULL,
    asset text,
    digest text,
    recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT organization_presentation_events_section_check CHECK ((section = ANY (ARRAY['branding'::text, 'sign_in'::text])))
);

CREATE TABLE public.organization_settings_events (
    workspace_id text NOT NULL,
    revision integer NOT NULL,
    actor_id text NOT NULL,
    name text NOT NULL,
    public_reader_mode text NOT NULL,
    recorded_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT organization_settings_events_public_reader_mode_check CHECK ((public_reader_mode = ANY (ARRAY['built_in'::text, 'external'::text]))),
    CONSTRAINT organization_settings_events_revision_check CHECK ((revision > 1))
);

CREATE TABLE public.organization_sign_in (
    workspace_id text NOT NULL,
    heading text,
    choices jsonb DEFAULT '[]'::jsonb NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    CONSTRAINT organization_sign_in_choices_check CHECK ((jsonb_typeof(choices) = 'array'::text)),
    CONSTRAINT organization_sign_in_heading_check CHECK (((char_length(heading) >= 1) AND (char_length(heading) <= 80))),
    CONSTRAINT organization_sign_in_revision_check CHECK ((revision > 0))
);

CREATE TABLE public.participant_identities (
    id text NOT NULL,
    participant_id text NOT NULL,
    provider text NOT NULL,
    issuer text NOT NULL,
    subject text NOT NULL,
    linked_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    restore_detached boolean DEFAULT false NOT NULL,
    CONSTRAINT participant_identities_provider_check CHECK ((provider ~ '^[a-z][a-z0-9_-]{0,63}$'::text))
);

CREATE TABLE public.platfolio_account_checks (
    workspace_id text NOT NULL,
    participant_id text NOT NULL,
    sync_state text NOT NULL,
    checked_at timestamp with time zone NOT NULL,
    verified_at timestamp with time zone,
    CONSTRAINT platfolio_account_checks_check CHECK ((verified_at <= checked_at)),
    CONSTRAINT platfolio_account_checks_sync_state_check CHECK ((sync_state = ANY (ARRAY['syncing'::text, 'current'::text, 'delayed'::text, 'verification_required'::text])))
);

CREATE TABLE public.platfolio_activity_authorizations (
    membership_id text NOT NULL,
    participant_id text NOT NULL,
    authorized boolean NOT NULL,
    checked_at timestamp with time zone NOT NULL,
    evidence_ref text NOT NULL,
    CONSTRAINT platfolio_activity_authorizations_evidence_ref_check CHECK ((length(TRIM(BOTH FROM evidence_ref)) > 0))
);

CREATE TABLE public.platfolio_membership_activity (
    membership_id text NOT NULL,
    sync_state text NOT NULL,
    checked_at timestamp with time zone NOT NULL,
    as_of timestamp with time zone,
    snapshot jsonb,
    CONSTRAINT platfolio_membership_activity_check CHECK (((as_of IS NULL) = (snapshot IS NULL))),
    CONSTRAINT platfolio_membership_activity_check1 CHECK (((sync_state <> 'current'::text) OR (as_of IS NOT NULL))),
    CONSTRAINT platfolio_membership_activity_check2 CHECK ((as_of <= checked_at)),
    CONSTRAINT platfolio_membership_activity_sync_state_check CHECK ((sync_state = ANY (ARRAY['syncing'::text, 'current'::text, 'delayed'::text, 'verification_required'::text])))
);

CREATE TABLE public.progress_projects (
    id text NOT NULL,
    workspace_id text NOT NULL,
    title text NOT NULL,
    summary text NOT NULL,
    overview_markdown text,
    tracker_url text NOT NULL,
    team_id text,
    state text DEFAULT 'active'::text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    CONSTRAINT progress_projects_revision_check CHECK ((revision > 0)),
    CONSTRAINT progress_projects_state_check CHECK ((state = ANY (ARRAY['active'::text, 'archived'::text])))
);

CREATE TABLE public.progress_updates (
    id text NOT NULL,
    document_id text NOT NULL,
    version_id text NOT NULL,
    title text NOT NULL,
    note text NOT NULL,
    evidence jsonb NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    actor_id text NOT NULL,
    sponsor_id text,
    grant_id text,
    recorded_via text,
    project_id text,
    project_title text,
    CONSTRAINT progress_updates_check CHECK (((project_id IS NULL) = (project_title IS NULL))),
    CONSTRAINT progress_updates_recorded_via_check CHECK ((recorded_via = ANY (ARRAY['api'::text, 'mcp'::text])))
);

CREATE TABLE public.proposal_argument_comments (
    id text NOT NULL,
    argument_revision_id text NOT NULL,
    parent_id text,
    root_id text NOT NULL,
    author_id text NOT NULL,
    author_class text,
    body_markdown text NOT NULL,
    anchor jsonb,
    visibility text DEFAULT 'visible'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    author_chamber_name text,
    CONSTRAINT proposal_argument_comments_author_class_check CHECK ((author_class ~ '^[a-z][a-z0-9_-]{0,63}$'::text)),
    CONSTRAINT proposal_argument_comments_check CHECK (((parent_id IS NULL) = (root_id = id))),
    CONSTRAINT proposal_argument_comments_check1 CHECK (((parent_id IS NULL) OR ((anchor IS NULL) AND (visibility = 'visible'::text)))),
    CONSTRAINT proposal_argument_comments_visibility_check CHECK ((visibility = ANY (ARRAY['visible'::text, 'restricted'::text])))
);

CREATE TABLE public.proposal_argument_moderation (
    id text NOT NULL,
    argument_id text NOT NULL,
    argument_revision_id text NOT NULL,
    actor_id text NOT NULL,
    visibility text NOT NULL,
    reason text NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    previous_visibility text,
    CONSTRAINT proposal_argument_moderation_previous_visibility_check CHECK ((previous_visibility = ANY (ARRAY['visible'::text, 'restricted'::text]))),
    CONSTRAINT proposal_argument_moderation_visibility_check CHECK ((visibility = ANY (ARRAY['visible'::text, 'restricted'::text])))
);

CREATE TABLE public.proposal_argument_revisions (
    id text NOT NULL,
    argument_id text NOT NULL,
    revision integer NOT NULL,
    title text NOT NULL,
    body_markdown text NOT NULL,
    evidence jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT proposal_argument_revisions_revision_check CHECK ((revision > 0))
);

CREATE TABLE public.proposal_argument_thread_moderation (
    id text NOT NULL,
    argument_revision_id text CONSTRAINT proposal_argument_thread_moderati_argument_revision_id_not_null NOT NULL,
    comment_id text NOT NULL,
    actor_id text NOT NULL,
    visibility text NOT NULL,
    reason text NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    previous_visibility text,
    CONSTRAINT proposal_argument_thread_moderation_previous_visibility_check CHECK ((previous_visibility = ANY (ARRAY['visible'::text, 'restricted'::text]))),
    CONSTRAINT proposal_argument_thread_moderation_visibility_check CHECK ((visibility = ANY (ARRAY['visible'::text, 'restricted'::text])))
);

CREATE TABLE public.proposal_argument_upvotes (
    argument_revision_id text NOT NULL,
    participant_id text NOT NULL
);

CREATE TABLE public.proposal_arguments (
    id text NOT NULL,
    proposal_id text NOT NULL,
    candidate_version_id text NOT NULL,
    "position" text NOT NULL,
    author_id text NOT NULL,
    author_class text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    visibility text DEFAULT 'visible'::text NOT NULL,
    anchor jsonb,
    author_chamber_name text,
    CONSTRAINT proposal_arguments_author_class_check CHECK ((author_class ~ '^[a-z][a-z0-9_-]{0,63}$'::text)),
    CONSTRAINT proposal_arguments_position_check CHECK (("position" = ANY (ARRAY['support'::text, 'oppose'::text]))),
    CONSTRAINT proposal_arguments_visibility_check CHECK ((visibility = ANY (ARRAY['visible'::text, 'restricted'::text])))
);

CREATE TABLE public.proposal_candidates (
    proposal_id text NOT NULL,
    document_id text NOT NULL,
    version_id text NOT NULL,
    rationale text NOT NULL,
    revision integer NOT NULL,
    actor_id text NOT NULL,
    sponsor_id text,
    grant_id text,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    discussion_opened_at timestamp with time zone
);

CREATE TABLE public.proposal_review_notes (
    id text NOT NULL,
    proposal_id text NOT NULL,
    candidate_version_id text NOT NULL,
    author_id text NOT NULL,
    notes text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.proposals (
    id text NOT NULL,
    workspace_id text NOT NULL,
    document_id text NOT NULL,
    base_version_id text,
    candidate_version_id text NOT NULL,
    title text NOT NULL,
    rationale text NOT NULL,
    state text DEFAULT 'draft'::text NOT NULL,
    created_by text NOT NULL,
    sponsor_id text,
    grant_id text,
    revision integer DEFAULT 1 NOT NULL,
    ballot_id text,
    decision_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT proposals_state_check CHECK ((state = ANY (ARRAY['draft'::text, 'in_review'::text, 'deliberation'::text, 'voting'::text, 'decided'::text])))
);

CREATE TABLE public.public_inquiries (
    id text NOT NULL,
    workspace_id text NOT NULL,
    browser_digest text NOT NULL,
    topic text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    message text,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT public_inquiries_check CHECK (((topic = 'investor'::text) OR (message IS NOT NULL))),
    CONSTRAINT public_inquiries_topic_check CHECK ((topic = ANY (ARRAY['general'::text, 'project'::text, 'supplier'::text, 'account_access'::text, 'investor'::text])))
);

CREATE TABLE public.public_inquiry_deliveries (
    inquiry_id text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_at timestamp with time zone DEFAULT now() NOT NULL,
    delivered_at timestamp with time zone,
    CONSTRAINT public_inquiry_deliveries_attempts_check CHECK ((attempts >= 0))
);

CREATE TABLE public.strategy_measures (
    id text NOT NULL,
    document_id text NOT NULL,
    title text NOT NULL,
    unit text NOT NULL,
    actor_id text,
    sponsor_id text,
    grant_id text,
    reporting_source_label text,
    measurement_instructions text,
    registered_via text,
    CONSTRAINT strategy_measures_measurement_instructions_check CHECK (((char_length(measurement_instructions) >= 1) AND (char_length(measurement_instructions) <= 2000))),
    CONSTRAINT strategy_measures_registered_via_check CHECK ((registered_via = ANY (ARRAY['api'::text, 'mcp'::text])))
);

CREATE TABLE public.strategy_observations (
    id text NOT NULL,
    measure_id text NOT NULL,
    document_id text NOT NULL,
    strategy_version_id text NOT NULL,
    value text NOT NULL,
    target_at_observation text NOT NULL,
    unit text NOT NULL,
    observed_at timestamp with time zone NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    actor_id text NOT NULL,
    sponsor_id text,
    grant_id text,
    evidence jsonb NOT NULL,
    observed_at_utc text NOT NULL,
    reporting_source_label_at_observation text,
    target_comparison_at_observation text,
    target_result_at_observation text,
    recorded_via text,
    CONSTRAINT strategy_observations_check CHECK ((observed_at <= recorded_at)),
    CONSTRAINT strategy_observations_check1 CHECK (((target_comparison_at_observation IS NULL) = (target_result_at_observation IS NULL))),
    CONSTRAINT strategy_observations_recorded_via_check CHECK ((recorded_via = ANY (ARRAY['api'::text, 'mcp'::text]))),
    CONSTRAINT strategy_observations_target_comparison_at_observation_check CHECK ((target_comparison_at_observation = ANY (ARRAY['at_most'::text, 'at_least'::text, 'equal_to'::text]))),
    CONSTRAINT strategy_observations_target_result_at_observation_check CHECK ((target_result_at_observation = ANY (ARRAY['within_target'::text, 'above_target'::text, 'below_target'::text, 'outside_target'::text])))
);

CREATE TABLE public.strategy_project_links (
    workspace_id text NOT NULL,
    project_id text NOT NULL,
    strategy_id text NOT NULL,
    contribution text NOT NULL,
    state text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    linked_at timestamp with time zone,
    CONSTRAINT strategy_project_links_revision_check CHECK ((revision > 0)),
    CONSTRAINT strategy_project_links_state_check CHECK ((state = ANY (ARRAY['linked'::text, 'unlinked'::text])))
);

CREATE TABLE public.voting_affiliation_history (
    organization_id text NOT NULL,
    participant_id text NOT NULL,
    verified_source text NOT NULL,
    verified_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone NOT NULL
);

CREATE VIEW public.voting_affiliation_periods AS
 SELECT organization_affiliation_evidence.organization_id,
    organization_affiliation_evidence.participant_id,
    organization_affiliation_evidence.verified_source,
    organization_affiliation_evidence.verified_at,
    organization_affiliation_evidence.revoked_at
   FROM public.organization_affiliation_evidence
UNION ALL
 SELECT voting_affiliation_history.organization_id,
    voting_affiliation_history.participant_id,
    voting_affiliation_history.verified_source,
    voting_affiliation_history.verified_at,
    voting_affiliation_history.revoked_at
   FROM public.voting_affiliation_history;

CREATE TABLE public.voting_membership_periods (
    membership_id text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone
);

CREATE TABLE public.work_events (
    id text NOT NULL,
    workspace_id text NOT NULL,
    event text NOT NULL,
    target_kind text NOT NULL,
    target_id text NOT NULL,
    version_id text,
    document_id text,
    actor_id text NOT NULL,
    sponsor_id text,
    result text NOT NULL,
    occurred_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    notice_topic text,
    notice_title text,
    notice_path text,
    recipient_id text,
    recipient_capability text,
    delivered_at timestamp with time zone,
    chamber_name text,
    CONSTRAINT work_events_check CHECK ((((notice_topic IS NULL) AND (notice_title IS NULL) AND (notice_path IS NULL)) OR ((notice_topic IS NOT NULL) AND (notice_title IS NOT NULL) AND (notice_path IS NOT NULL)))),
    CONSTRAINT work_events_notice_topic_check CHECK ((notice_topic = ANY (ARRAY['proposal'::text, 'ballot'::text, 'decision'::text, 'publication'::text, 'progress_update'::text, 'membership'::text])))
);

CREATE TABLE public.workspace_chambers (
    workspace_id text NOT NULL,
    id text NOT NULL,
    class text NOT NULL,
    name text NOT NULL,
    state text DEFAULT 'active'::text NOT NULL,
    source text NOT NULL,
    admission_mode text,
    legacy_position smallint,
    revision integer DEFAULT 1 NOT NULL,
    updated_at timestamp with time zone NOT NULL,
    admission jsonb,
    governing_sections jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT workspace_chambers_admission_mode_check CHECK ((admission_mode = ANY (ARRAY['administrator_review'::text, 'recorded_governance_decision'::text]))),
    CONSTRAINT workspace_chambers_check CHECK (((admission_mode IS NOT NULL) = (source = ANY (ARRAY['teamseed_invitation'::text, 'investor_admission'::text])))),
    CONSTRAINT workspace_chambers_class_check CHECK ((class ~ '^[a-z][a-z0-9_-]{0,63}$'::text)),
    CONSTRAINT workspace_chambers_name_check CHECK (((length(name) >= 1) AND (length(name) <= 240))),
    CONSTRAINT workspace_chambers_revision_check CHECK ((revision > 0)),
    CONSTRAINT workspace_chambers_source_check CHECK ((source = ANY (ARRAY['teamseed_invitation'::text, 'platfolio'::text, 'employee_system'::text, 'investor_admission'::text, 'connected_system'::text, 'unconfigured'::text]))),
    CONSTRAINT workspace_chambers_state_check CHECK ((state = ANY (ARRAY['active'::text, 'archived'::text])))
);

CREATE TABLE public.workspace_participants (
    id text NOT NULL,
    workspace_id text NOT NULL,
    display_name text NOT NULL,
    CONSTRAINT workspace_participants_display_name_check CHECK (((char_length(display_name) >= 1) AND (char_length(display_name) <= 240)))
);

ALTER TABLE ONLY public.account_reauthentication_intents
    ADD CONSTRAINT account_reauthentication_intents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.account_reauthentication_intents
    ADD CONSTRAINT account_reauthentication_intents_session_digest_request_key_key UNIQUE (session_digest, request_key);

ALTER TABLE ONLY public.account_sign_in_changes
    ADD CONSTRAINT account_sign_in_changes_identity_id_session_digest_start_ke_key UNIQUE (identity_id, session_digest, start_key);

ALTER TABLE ONLY public.account_sign_in_changes
    ADD CONSTRAINT account_sign_in_changes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.agent_grants
    ADD CONSTRAINT agent_grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.authority_grants
    ADD CONSTRAINT authority_grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ballot_participation
    ADD CONSTRAINT ballot_participation_ballot_id_membership_id_participant_i_key1 UNIQUE (ballot_id, membership_id, participant_id, id);

ALTER TABLE ONLY public.ballot_participation
    ADD CONSTRAINT ballot_participation_ballot_id_membership_id_participant_id_key UNIQUE (ballot_id, membership_id, participant_id);

ALTER TABLE ONLY public.ballot_participation
    ADD CONSTRAINT ballot_participation_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ballot_seats
    ADD CONSTRAINT ballot_seats_pkey PRIMARY KEY (ballot_id, membership_id);

ALTER TABLE ONLY public.ballot_votes
    ADD CONSTRAINT ballot_votes_ballot_id_membership_id_key UNIQUE (ballot_id, membership_id);

ALTER TABLE ONLY public.ballot_votes
    ADD CONSTRAINT ballot_votes_ballot_id_participant_id_entitlement_key UNIQUE (ballot_id, participant_id, entitlement);

ALTER TABLE ONLY public.ballot_votes
    ADD CONSTRAINT ballot_votes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ballots
    ADD CONSTRAINT ballots_id_proposal_id_candidate_version_id_key UNIQUE (id, proposal_id, candidate_version_id);

ALTER TABLE ONLY public.ballots
    ADD CONSTRAINT ballots_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.browser_return_intents
    ADD CONSTRAINT browser_return_intents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.bundled_verified_addresses
    ADD CONSTRAINT bundled_verified_addresses_pkey PRIMARY KEY (identity_id);

ALTER TABLE ONLY public.bylaw_caretaker_activations
    ADD CONSTRAINT bylaw_caretaker_activations_pkey PRIMARY KEY (workspace_id, class);

ALTER TABLE ONLY public.bylaw_caretaker_commencement
    ADD CONSTRAINT bylaw_caretaker_commencement_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.chamber_admission_holders
    ADD CONSTRAINT chamber_admission_holders_pkey PRIMARY KEY (workspace_id, chamber_id, connection_id, external_holder_id);

ALTER TABLE ONLY public.chamber_admission_holders
    ADD CONSTRAINT chamber_admission_holders_workspace_id_chamber_id_connectio_key UNIQUE (workspace_id, chamber_id, connection_id, holder_kind, holder_id);

ALTER TABLE ONLY public.chamber_eligibility_receipts
    ADD CONSTRAINT chamber_eligibility_receipts_pkey PRIMARY KEY (workspace_id, chamber_id, connection_id, external_holder_id, source_revision);

ALTER TABLE ONLY public.chamber_revisions
    ADD CONSTRAINT chamber_revisions_pkey PRIMARY KEY (workspace_id, class, revision);

ALTER TABLE ONLY public.cooperative_voting_policies
    ADD CONSTRAINT cooperative_voting_policies_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.founding_browser_sessions
    ADD CONSTRAINT founding_browser_sessions_pkey PRIMARY KEY (identifier_digest);

ALTER TABLE ONLY public.founding_document_drafts
    ADD CONSTRAINT founding_document_drafts_pkey PRIMARY KEY (workspace_id, kind, id);

ALTER TABLE ONLY public.founding_document_drafts
    ADD CONSTRAINT founding_document_drafts_workspace_id_kind_draft_number_key UNIQUE (workspace_id, kind, draft_number);

ALTER TABLE ONLY public.founding_draft_events
    ADD CONSTRAINT founding_draft_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.founding_draft_grants
    ADD CONSTRAINT founding_draft_grants_pkey PRIMARY KEY (workspace_id, id);

ALTER TABLE ONLY public.founding_draft_suggestions
    ADD CONSTRAINT founding_draft_suggestions_pkey PRIMARY KEY (workspace_id, id);

ALTER TABLE ONLY public.founding_draft_suggestions
    ADD CONSTRAINT founding_draft_suggestions_workspace_id_grant_id_key UNIQUE (workspace_id, grant_id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_version_id_key UNIQUE (version_id);

ALTER TABLE ONLY public.founding_voting_configurations
    ADD CONSTRAINT founding_voting_configurations_pkey PRIMARY KEY (workspace_id, id);

ALTER TABLE ONLY public.founding_voting_configurations
    ADD CONSTRAINT founding_voting_configurations_workspace_id_number_key UNIQUE (workspace_id, number);

ALTER TABLE ONLY public.governance_decisions
    ADD CONSTRAINT governance_decisions_ballot_id_key UNIQUE (ballot_id);

ALTER TABLE ONLY public.governance_decisions
    ADD CONSTRAINT governance_decisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.identity_connections
    ADD CONSTRAINT identity_connections_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.identity_connections
    ADD CONSTRAINT identity_connections_workspace_id_provider_key UNIQUE (workspace_id, provider);

ALTER TABLE ONLY public.identity_link_intents
    ADD CONSTRAINT identity_link_intents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.identity_recovery_cases
    ADD CONSTRAINT identity_recovery_cases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.identity_recovery_proofs
    ADD CONSTRAINT identity_recovery_proofs_pkey PRIMARY KEY (recovery_id, participant_id);

ALTER TABLE ONLY public.installation_founding
    ADD CONSTRAINT installation_founding_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.invitation_account_deliveries
    ADD CONSTRAINT invitation_account_deliveries_pkey PRIMARY KEY (invitation_id);

ALTER TABLE ONLY public.knowledge_xml_backup_jobs
    ADD CONSTRAINT knowledge_xml_backup_jobs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.knowledge_xml_backup_recipes
    ADD CONSTRAINT knowledge_xml_backup_recipes_pkey PRIMARY KEY (snapshot_id);

ALTER TABLE ONLY public.knowledge_xml_imports
    ADD CONSTRAINT knowledge_xml_imports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.knowledge_xml_restoration
    ADD CONSTRAINT knowledge_xml_restoration_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.knowledge_xml_template_releases
    ADD CONSTRAINT knowledge_xml_template_releases_pkey PRIMARY KEY (snapshot_id);

ALTER TABLE ONLY public.knowledge_xml_template_reviews
    ADD CONSTRAINT knowledge_xml_template_reviews_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.knowledge_xml_templates
    ADD CONSTRAINT knowledge_xml_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.library_cursor_keys
    ADD CONSTRAINT library_cursor_keys_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.local_fixture_manifests
    ADD CONSTRAINT local_fixture_manifests_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.local_sign_in_continuations
    ADD CONSTRAINT local_sign_in_continuations_pkey PRIMARY KEY (state);

ALTER TABLE ONLY public.managed_admission_evidence
    ADD CONSTRAINT managed_admission_evidence_pkey PRIMARY KEY (membership_id, membership_revision);

ALTER TABLE ONLY public.managed_organization_affiliations
    ADD CONSTRAINT managed_organization_affiliations_pkey PRIMARY KEY (organization_id, participant_id);

ALTER TABLE ONLY public.membership_admission_evidence
    ADD CONSTRAINT membership_admission_evidence_pkey PRIMARY KEY (membership_id);

ALTER TABLE ONLY public.membership_capital_interests
    ADD CONSTRAINT membership_capital_interests_pkey PRIMARY KEY (membership_id, effective_at);

ALTER TABLE ONLY public.membership_decisions
    ADD CONSTRAINT membership_decisions_pkey PRIMARY KEY (membership_id, revision);

ALTER TABLE ONLY public.membership_invitations
    ADD CONSTRAINT membership_invitations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.membership_organizations
    ADD CONSTRAINT membership_organizations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.membership_representations
    ADD CONSTRAINT membership_representations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.membership_request_evidence
    ADD CONSTRAINT membership_request_evidence_pkey PRIMARY KEY (membership_id, participant_id);

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.notice_preferences
    ADD CONSTRAINT notice_preferences_pkey PRIMARY KEY (workspace_id, participant_id);

ALTER TABLE ONLY public.notice_reads
    ADD CONSTRAINT notice_reads_pkey PRIMARY KEY (event_id, participant_id);

ALTER TABLE ONLY public.organization_brand_assets
    ADD CONSTRAINT organization_brand_assets_pkey PRIMARY KEY (workspace_id, asset);

ALTER TABLE ONLY public.organization_presentation_events
    ADD CONSTRAINT organization_presentation_events_pkey PRIMARY KEY (workspace_id, section, revision);

ALTER TABLE ONLY public.organization_settings_events
    ADD CONSTRAINT organization_settings_events_pkey PRIMARY KEY (workspace_id, revision);

ALTER TABLE ONLY public.organization_sign_in
    ADD CONSTRAINT organization_sign_in_pkey PRIMARY KEY (workspace_id);

ALTER TABLE ONLY public.participant_identities
    ADD CONSTRAINT participant_identities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.platfolio_account_checks
    ADD CONSTRAINT platfolio_account_checks_pkey PRIMARY KEY (workspace_id, participant_id);

ALTER TABLE ONLY public.platfolio_activity_authorizations
    ADD CONSTRAINT platfolio_activity_authorizations_pkey PRIMARY KEY (membership_id, participant_id);

ALTER TABLE ONLY public.platfolio_membership_activity
    ADD CONSTRAINT platfolio_membership_activity_pkey PRIMARY KEY (membership_id);

ALTER TABLE ONLY public.progress_projects
    ADD CONSTRAINT progress_projects_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.progress_projects
    ADD CONSTRAINT progress_projects_workspace_id_id_key UNIQUE (workspace_id, id);

ALTER TABLE ONLY public.progress_updates
    ADD CONSTRAINT progress_updates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposal_argument_comments
    ADD CONSTRAINT proposal_argument_comments_argument_revision_id_id_key UNIQUE (argument_revision_id, id);

ALTER TABLE ONLY public.proposal_argument_comments
    ADD CONSTRAINT proposal_argument_comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposal_argument_moderation
    ADD CONSTRAINT proposal_argument_moderation_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposal_argument_revisions
    ADD CONSTRAINT proposal_argument_revisions_argument_id_revision_key UNIQUE (argument_id, revision);

ALTER TABLE ONLY public.proposal_argument_revisions
    ADD CONSTRAINT proposal_argument_revisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposal_argument_thread_moderation
    ADD CONSTRAINT proposal_argument_thread_moderation_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposal_argument_upvotes
    ADD CONSTRAINT proposal_argument_upvotes_pkey PRIMARY KEY (argument_revision_id, participant_id);

ALTER TABLE ONLY public.proposal_arguments
    ADD CONSTRAINT proposal_arguments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposal_candidates
    ADD CONSTRAINT proposal_candidates_pkey PRIMARY KEY (proposal_id, version_id);

ALTER TABLE ONLY public.proposal_candidates
    ADD CONSTRAINT proposal_candidates_proposal_id_revision_key UNIQUE (proposal_id, revision);

ALTER TABLE ONLY public.proposal_review_notes
    ADD CONSTRAINT proposal_review_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_id_document_id_key UNIQUE (id, document_id);

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.public_inquiries
    ADD CONSTRAINT public_inquiries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.public_inquiry_deliveries
    ADD CONSTRAINT public_inquiry_deliveries_pkey PRIMARY KEY (inquiry_id);

ALTER TABLE ONLY public.strategy_measures
    ADD CONSTRAINT strategy_measures_document_id_id_key UNIQUE (document_id, id);

ALTER TABLE ONLY public.strategy_measures
    ADD CONSTRAINT strategy_measures_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.strategy_observations
    ADD CONSTRAINT strategy_observations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.strategy_project_links
    ADD CONSTRAINT strategy_project_links_pkey PRIMARY KEY (project_id, strategy_id);

ALTER TABLE ONLY public.verified_organization_roles
    ADD CONSTRAINT verified_organization_roles_pkey PRIMARY KEY (organization_id, participant_id);

ALTER TABLE ONLY public.voting_affiliation_history
    ADD CONSTRAINT voting_affiliation_history_pkey PRIMARY KEY (organization_id, participant_id, verified_source, verified_at);

ALTER TABLE ONLY public.voting_membership_periods
    ADD CONSTRAINT voting_membership_periods_pkey PRIMARY KEY (membership_id, starts_at);

ALTER TABLE ONLY public.work_events
    ADD CONSTRAINT work_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.workspace_chambers
    ADD CONSTRAINT workspace_chambers_pkey PRIMARY KEY (workspace_id, class);

ALTER TABLE ONLY public.workspace_chambers
    ADD CONSTRAINT workspace_chambers_workspace_id_id_key UNIQUE (workspace_id, id);

ALTER TABLE ONLY public.workspace_participants
    ADD CONSTRAINT workspace_participants_pkey PRIMARY KEY (id);

CREATE INDEX account_sign_in_change_history ON public.account_sign_in_changes USING btree (identity_id, created_at DESC);

CREATE INDEX agent_grants_active ON public.agent_grants USING btree (workspace_id, agent_id, expires_at) WHERE (revoked_at IS NULL);

CREATE INDEX agent_grants_sponsor ON public.agent_grants USING btree (workspace_id, sponsor_id, id);

CREATE INDEX authority_grant_active ON public.authority_grants USING btree (workspace_id, participant_id) WHERE (revoked_at IS NULL);

CREATE INDEX ballot_participant_lookup ON public.ballot_participation USING btree (ballot_id, participant_id);

CREATE INDEX ballot_receipts_by_participant_holding ON public.ballot_votes USING btree (participant_id, membership_id, received_at DESC, id COLLATE "C");

CREATE INDEX ballots_by_document_created ON public.ballots USING btree (document_id, created_at DESC, id COLLATE "C" DESC);

CREATE INDEX bundled_address_lookup ON public.bundled_verified_addresses USING btree (workspace_id, email);

CREATE INDEX founding_draft_grants_agent ON public.founding_draft_grants USING btree (workspace_id, agent_id, expires_at);

CREATE UNIQUE INDEX identity_recovery_open_pair ON public.identity_recovery_cases USING btree (workspace_id, participant_a, participant_b) WHERE (disposition IS NULL);

CREATE INDEX identity_recovery_workspace ON public.identity_recovery_cases USING btree (workspace_id, id);

CREATE UNIQUE INDEX invitation_current_recipient ON public.membership_invitations USING btree (workspace_id, email, class, organization_id) NULLS NOT DISTINCT WHERE ((state = 'pending'::text) AND (NOT restore_detached));

CREATE INDEX knowledge_xml_backup_queue ON public.knowledge_xml_backup_jobs USING btree (workspace_id, requested_at, id) WHERE (state = ANY (ARRAY['queued'::text, 'creating'::text]));

CREATE UNIQUE INDEX membership_organization_holder ON public.memberships USING btree (workspace_id, class, organization_id) WHERE (organization_id IS NOT NULL);

CREATE UNIQUE INDEX membership_personal_holder ON public.memberships USING btree (workspace_id, class, participant_id) WHERE (organization_id IS NULL);

CREATE UNIQUE INDEX one_active_ballot_per_document ON public.ballots USING btree (document_id) WHERE (terminal_state IS NULL);

CREATE UNIQUE INDEX participant_identities_current_provider ON public.participant_identities USING btree (participant_id, provider) WHERE (NOT restore_detached);

CREATE UNIQUE INDEX participant_identities_current_subject ON public.participant_identities USING btree (issuer, subject) WHERE (NOT restore_detached);

CREATE INDEX progress_updates_document ON public.progress_updates USING btree (document_id, recorded_at DESC, id COLLATE "C" DESC);

CREATE INDEX progress_updates_project_recent ON public.progress_updates USING btree (project_id, recorded_at DESC, id COLLATE "C" DESC) WHERE (project_id IS NOT NULL);

CREATE INDEX progress_updates_recent ON public.progress_updates USING btree (recorded_at DESC, id COLLATE "C" DESC);

CREATE INDEX proposal_argument_comments_list ON public.proposal_argument_comments USING btree (argument_revision_id, parent_id, created_at, id COLLATE "C");

CREATE INDEX proposal_argument_list ON public.proposal_arguments USING btree (proposal_id, candidate_version_id, id COLLATE "C");

CREATE INDEX proposal_document ON public.proposals USING btree (document_id, id);

CREATE INDEX proposal_notes_lookup ON public.proposal_review_notes USING btree (proposal_id, id);

CREATE INDEX proposal_workspace_recent ON public.proposals USING btree (workspace_id, state, created_at DESC, id COLLATE "C" DESC);

CREATE INDEX proposal_workspace_state ON public.proposals USING btree (workspace_id, state, id);

CREATE INDEX public_inquiries_browser_window ON public.public_inquiries USING btree (workspace_id, browser_digest, received_at);

CREATE INDEX public_inquiry_queue ON public.public_inquiry_deliveries USING btree (next_at, inquiry_id) WHERE (delivered_at IS NULL);

CREATE UNIQUE INDEX representation_current_holder ON public.membership_representations USING btree (membership_id, participant_id) WHERE (revoked_at IS NULL);

CREATE INDEX strategy_observations_history ON public.strategy_observations USING btree (measure_id, observed_at DESC, recorded_at DESC, id COLLATE "C" DESC);

CREATE INDEX strategy_project_links_strategy ON public.strategy_project_links USING btree (strategy_id, project_id);

CREATE INDEX work_events_pending ON public.work_events USING btree (occurred_at, id COLLATE "C") WHERE ((notice_topic IS NOT NULL) AND (delivered_at IS NULL));

CREATE INDEX work_events_recent ON public.work_events USING btree (workspace_id, occurred_at DESC, id COLLATE "C" DESC);

CREATE TRIGGER track_external_voting_affiliation AFTER UPDATE ON public.verified_organization_roles FOR EACH ROW EXECUTE FUNCTION public.retain_voting_affiliation();

CREATE TRIGGER track_managed_voting_affiliation AFTER UPDATE ON public.managed_organization_affiliations FOR EACH ROW EXECUTE FUNCTION public.retain_voting_affiliation();

CREATE TRIGGER track_voting_membership AFTER INSERT OR UPDATE OF state, effective_at ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.retain_voting_membership_period();

ALTER TABLE ONLY public.account_reauthentication_intents
    ADD CONSTRAINT account_reauthentication_intents_identity_id_fkey FOREIGN KEY (identity_id) REFERENCES public.participant_identities(id);

ALTER TABLE ONLY public.account_sign_in_changes
    ADD CONSTRAINT account_sign_in_changes_identity_id_fkey FOREIGN KEY (identity_id) REFERENCES public.participant_identities(id);

ALTER TABLE ONLY public.ballot_participation
    ADD CONSTRAINT ballot_participation_ballot_id_membership_id_fkey FOREIGN KEY (ballot_id, membership_id) REFERENCES public.ballot_seats(ballot_id, membership_id);

ALTER TABLE ONLY public.ballot_seats
    ADD CONSTRAINT ballot_seats_ballot_id_fkey FOREIGN KEY (ballot_id) REFERENCES public.ballots(id);

ALTER TABLE ONLY public.ballot_seats
    ADD CONSTRAINT ballot_seats_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.ballot_votes
    ADD CONSTRAINT ballot_votes_ballot_id_membership_id_participant_id_partic_fkey FOREIGN KEY (ballot_id, membership_id, participant_id, participation_id) REFERENCES public.ballot_participation(ballot_id, membership_id, participant_id, id);

ALTER TABLE ONLY public.ballots
    ADD CONSTRAINT ballots_policy_version_id_fkey FOREIGN KEY (policy_version_id) REFERENCES public.document_editions(id);

ALTER TABLE ONLY public.ballots
    ADD CONSTRAINT ballots_proposal_id_candidate_version_id_fkey FOREIGN KEY (proposal_id, candidate_version_id) REFERENCES public.proposal_candidates(proposal_id, version_id);

ALTER TABLE ONLY public.ballots
    ADD CONSTRAINT ballots_proposal_id_document_id_fkey FOREIGN KEY (proposal_id, document_id) REFERENCES public.proposals(id, document_id);

ALTER TABLE ONLY public.bundled_verified_addresses
    ADD CONSTRAINT bundled_verified_addresses_identity_id_fkey FOREIGN KEY (identity_id) REFERENCES public.participant_identities(id);

ALTER TABLE ONLY public.bundled_verified_addresses
    ADD CONSTRAINT bundled_verified_addresses_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.bylaw_caretaker_activations
    ADD CONSTRAINT bylaw_caretaker_activations_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.bylaw_caretaker_commencement
    ADD CONSTRAINT bylaw_caretaker_commencement_policy_version_id_fkey FOREIGN KEY (policy_version_id) REFERENCES public.document_editions(id);

ALTER TABLE ONLY public.bylaw_caretaker_commencement
    ADD CONSTRAINT bylaw_caretaker_commencement_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.chamber_admission_holders
    ADD CONSTRAINT chamber_admission_holders_workspace_id_chamber_id_fkey FOREIGN KEY (workspace_id, chamber_id) REFERENCES public.workspace_chambers(workspace_id, id);

ALTER TABLE ONLY public.chamber_eligibility_receipts
    ADD CONSTRAINT chamber_eligibility_receipts_workspace_id_chamber_id_fkey FOREIGN KEY (workspace_id, chamber_id) REFERENCES public.workspace_chambers(workspace_id, id);

ALTER TABLE ONLY public.chamber_revisions
    ADD CONSTRAINT chamber_revisions_workspace_id_class_fkey FOREIGN KEY (workspace_id, class) REFERENCES public.workspace_chambers(workspace_id, class);

ALTER TABLE ONLY public.cooperative_voting_policies
    ADD CONSTRAINT cooperative_voting_policies_workspace_id_document_id_fkey FOREIGN KEY (workspace_id, document_id) REFERENCES public.documents(workspace_id, id);

ALTER TABLE ONLY public.cooperative_voting_policies
    ADD CONSTRAINT cooperative_voting_policies_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.founding_browser_sessions
    ADD CONSTRAINT founding_browser_sessions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.founding_document_drafts
    ADD CONSTRAINT founding_document_drafts_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.founding_document_drafts
    ADD CONSTRAINT founding_document_drafts_workspace_id_kind_parent_draft_id_fkey FOREIGN KEY (workspace_id, kind, parent_draft_id) REFERENCES public.founding_document_drafts(workspace_id, kind, id);

ALTER TABLE ONLY public.founding_draft_events
    ADD CONSTRAINT founding_draft_events_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.founding_draft_grants
    ADD CONSTRAINT founding_draft_grants_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.founding_draft_suggestions
    ADD CONSTRAINT founding_draft_suggestions_workspace_id_grant_id_fkey FOREIGN KEY (workspace_id, grant_id) REFERENCES public.founding_draft_grants(workspace_id, id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES public.workspace_participants(id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_version_id_fkey FOREIGN KEY (version_id) REFERENCES public.document_editions(id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_workspace_id_source_configuration_i_fkey FOREIGN KEY (workspace_id, source_configuration_id) REFERENCES public.founding_voting_configurations(workspace_id, id);

ALTER TABLE ONLY public.founding_ratifications
    ADD CONSTRAINT founding_ratifications_workspace_id_source_document_kind_s_fkey FOREIGN KEY (workspace_id, source_document_kind, source_draft_id) REFERENCES public.founding_document_drafts(workspace_id, kind, id);

ALTER TABLE ONLY public.founding_voting_configurations
    ADD CONSTRAINT founding_voting_configurations_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_founding(workspace_id);

ALTER TABLE ONLY public.founding_voting_configurations
    ADD CONSTRAINT founding_voting_configurations_workspace_id_parent_id_fkey FOREIGN KEY (workspace_id, parent_id) REFERENCES public.founding_voting_configurations(workspace_id, id);

ALTER TABLE ONLY public.governance_decisions
    ADD CONSTRAINT governance_decisions_adopted_version_id_fkey FOREIGN KEY (adopted_version_id) REFERENCES public.document_editions(id);

ALTER TABLE ONLY public.governance_decisions
    ADD CONSTRAINT governance_decisions_ballot_id_fkey FOREIGN KEY (ballot_id) REFERENCES public.ballots(id);

ALTER TABLE ONLY public.identity_link_intents
    ADD CONSTRAINT identity_link_intents_recovery_id_fkey FOREIGN KEY (recovery_id) REFERENCES public.identity_recovery_cases(id);

ALTER TABLE ONLY public.identity_recovery_proofs
    ADD CONSTRAINT identity_recovery_proofs_identity_id_fkey FOREIGN KEY (identity_id) REFERENCES public.participant_identities(id);

ALTER TABLE ONLY public.identity_recovery_proofs
    ADD CONSTRAINT identity_recovery_proofs_recovery_id_fkey FOREIGN KEY (recovery_id) REFERENCES public.identity_recovery_cases(id);

ALTER TABLE ONLY public.installation_founding
    ADD CONSTRAINT installation_founding_founder_identity_id_fkey FOREIGN KEY (founder_identity_id) REFERENCES public.participant_identities(id);

ALTER TABLE ONLY public.installation_founding
    ADD CONSTRAINT installation_founding_workspace_id_configuration_id_fkey FOREIGN KEY (workspace_id, configuration_id) REFERENCES public.founding_voting_configurations(workspace_id, id);

ALTER TABLE ONLY public.installation_founding
    ADD CONSTRAINT installation_founding_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.installation_workspace(workspace_id);

ALTER TABLE ONLY public.invitation_account_deliveries
    ADD CONSTRAINT invitation_account_deliveries_invitation_id_fkey FOREIGN KEY (invitation_id) REFERENCES public.membership_invitations(id);

ALTER TABLE ONLY public.knowledge_xml_backup_jobs
    ADD CONSTRAINT knowledge_xml_backup_jobs_series_id_fkey FOREIGN KEY (series_id) REFERENCES public.knowledge_xml_series(id);

ALTER TABLE ONLY public.knowledge_xml_backup_jobs
    ADD CONSTRAINT knowledge_xml_backup_jobs_snapshot_id_fkey FOREIGN KEY (snapshot_id) REFERENCES public.knowledge_xml_snapshots(id);

ALTER TABLE ONLY public.knowledge_xml_backup_jobs
    ADD CONSTRAINT knowledge_xml_backup_jobs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.knowledge_xml_backup_recipes
    ADD CONSTRAINT knowledge_xml_backup_recipes_snapshot_id_fkey FOREIGN KEY (snapshot_id) REFERENCES public.knowledge_xml_snapshots(id);

ALTER TABLE ONLY public.knowledge_xml_imports
    ADD CONSTRAINT knowledge_xml_imports_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.knowledge_xml_restoration
    ADD CONSTRAINT knowledge_xml_restoration_administrator_id_fkey FOREIGN KEY (administrator_id) REFERENCES public.workspace_participants(id);

ALTER TABLE ONLY public.knowledge_xml_restoration
    ADD CONSTRAINT knowledge_xml_restoration_identity_id_fkey FOREIGN KEY (identity_id) REFERENCES public.participant_identities(id);

ALTER TABLE ONLY public.knowledge_xml_restoration
    ADD CONSTRAINT knowledge_xml_restoration_import_id_fkey FOREIGN KEY (import_id) REFERENCES public.knowledge_xml_imports(id);

ALTER TABLE ONLY public.knowledge_xml_restoration
    ADD CONSTRAINT knowledge_xml_restoration_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.knowledge_xml_template_releases
    ADD CONSTRAINT knowledge_xml_template_releases_snapshot_id_fkey FOREIGN KEY (snapshot_id) REFERENCES public.knowledge_xml_snapshots(id);

ALTER TABLE ONLY public.knowledge_xml_template_releases
    ADD CONSTRAINT knowledge_xml_template_releases_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.knowledge_xml_templates(id);

ALTER TABLE ONLY public.knowledge_xml_template_reviews
    ADD CONSTRAINT knowledge_xml_template_reviews_private_snapshot_id_fkey FOREIGN KEY (private_snapshot_id) REFERENCES public.knowledge_xml_snapshots(id);

ALTER TABLE ONLY public.knowledge_xml_template_reviews
    ADD CONSTRAINT knowledge_xml_template_reviews_public_snapshot_id_fkey FOREIGN KEY (public_snapshot_id) REFERENCES public.knowledge_xml_snapshots(id);

ALTER TABLE ONLY public.knowledge_xml_template_reviews
    ADD CONSTRAINT knowledge_xml_template_reviews_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.knowledge_xml_templates(id);

ALTER TABLE ONLY public.knowledge_xml_templates
    ADD CONSTRAINT knowledge_xml_templates_private_series_id_fkey FOREIGN KEY (private_series_id) REFERENCES public.knowledge_xml_series(id);

ALTER TABLE ONLY public.knowledge_xml_templates
    ADD CONSTRAINT knowledge_xml_templates_public_series_id_fkey FOREIGN KEY (public_series_id) REFERENCES public.knowledge_xml_series(id);

ALTER TABLE ONLY public.knowledge_xml_templates
    ADD CONSTRAINT knowledge_xml_templates_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.library_cursor_keys
    ADD CONSTRAINT library_cursor_keys_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.local_sign_in_continuations
    ADD CONSTRAINT local_sign_in_continuations_recovery_id_fkey FOREIGN KEY (recovery_id) REFERENCES public.identity_recovery_cases(id);

ALTER TABLE ONLY public.managed_admission_evidence
    ADD CONSTRAINT managed_admission_evidence_decision_id_fkey FOREIGN KEY (decision_id) REFERENCES public.governance_decisions(id);

ALTER TABLE ONLY public.managed_admission_evidence
    ADD CONSTRAINT managed_admission_evidence_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.managed_organization_affiliations
    ADD CONSTRAINT managed_organization_affiliations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.membership_organizations(id);

ALTER TABLE ONLY public.membership_admission_evidence
    ADD CONSTRAINT membership_admission_evidence_decision_id_fkey FOREIGN KEY (decision_id) REFERENCES public.governance_decisions(id);

ALTER TABLE ONLY public.membership_admission_evidence
    ADD CONSTRAINT membership_admission_evidence_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.membership_capital_interests
    ADD CONSTRAINT membership_capital_interests_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.membership_decisions
    ADD CONSTRAINT membership_decisions_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.membership_invitations
    ADD CONSTRAINT membership_invitations_accepted_membership_id_fkey FOREIGN KEY (accepted_membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.membership_invitations
    ADD CONSTRAINT membership_invitations_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.membership_organizations(id);

ALTER TABLE ONLY public.membership_invitations
    ADD CONSTRAINT membership_invitations_workspace_id_class_fkey FOREIGN KEY (workspace_id, class) REFERENCES public.workspace_chambers(workspace_id, class);

ALTER TABLE ONLY public.membership_representations
    ADD CONSTRAINT membership_representations_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.membership_representations
    ADD CONSTRAINT membership_representations_organization_id_participant_id_fkey FOREIGN KEY (organization_id, participant_id) REFERENCES public.verified_organization_roles(organization_id, participant_id);

ALTER TABLE ONLY public.membership_request_evidence
    ADD CONSTRAINT membership_request_evidence_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.membership_organizations(id);

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_workspace_id_class_fkey FOREIGN KEY (workspace_id, class) REFERENCES public.workspace_chambers(workspace_id, class);

ALTER TABLE ONLY public.notice_reads
    ADD CONSTRAINT notice_reads_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.work_events(id);

ALTER TABLE ONLY public.organization_brand_assets
    ADD CONSTRAINT organization_brand_assets_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.organization_presentation_events
    ADD CONSTRAINT organization_presentation_events_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.organization_settings_events
    ADD CONSTRAINT organization_settings_events_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.organization_sign_in
    ADD CONSTRAINT organization_sign_in_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.platfolio_activity_authorizations
    ADD CONSTRAINT platfolio_activity_authorizations_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.platfolio_membership_activity
    ADD CONSTRAINT platfolio_membership_activity_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id);

ALTER TABLE ONLY public.progress_projects
    ADD CONSTRAINT progress_projects_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.progress_updates
    ADD CONSTRAINT progress_updates_document_id_version_id_fkey FOREIGN KEY (document_id, version_id) REFERENCES public.document_editions(document_id, id);

ALTER TABLE ONLY public.progress_updates
    ADD CONSTRAINT progress_updates_grant_id_fkey FOREIGN KEY (grant_id) REFERENCES public.agent_grants(id);

ALTER TABLE ONLY public.progress_updates
    ADD CONSTRAINT progress_updates_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.progress_projects(id);

ALTER TABLE ONLY public.progress_updates
    ADD CONSTRAINT progress_updates_version_id_fkey FOREIGN KEY (version_id) REFERENCES public.effective_editions(version_id);

ALTER TABLE ONLY public.proposal_argument_comments
    ADD CONSTRAINT proposal_argument_comments_argument_revision_id_fkey FOREIGN KEY (argument_revision_id) REFERENCES public.proposal_argument_revisions(id);

ALTER TABLE ONLY public.proposal_argument_comments
    ADD CONSTRAINT proposal_argument_comments_argument_revision_id_parent_id_fkey FOREIGN KEY (argument_revision_id, parent_id) REFERENCES public.proposal_argument_comments(argument_revision_id, id);

ALTER TABLE ONLY public.proposal_argument_comments
    ADD CONSTRAINT proposal_argument_comments_argument_revision_id_root_id_fkey FOREIGN KEY (argument_revision_id, root_id) REFERENCES public.proposal_argument_comments(argument_revision_id, id);

ALTER TABLE ONLY public.proposal_argument_moderation
    ADD CONSTRAINT proposal_argument_moderation_argument_id_fkey FOREIGN KEY (argument_id) REFERENCES public.proposal_arguments(id);

ALTER TABLE ONLY public.proposal_argument_moderation
    ADD CONSTRAINT proposal_argument_moderation_argument_revision_id_fkey FOREIGN KEY (argument_revision_id) REFERENCES public.proposal_argument_revisions(id);

ALTER TABLE ONLY public.proposal_argument_revisions
    ADD CONSTRAINT proposal_argument_revisions_argument_id_fkey FOREIGN KEY (argument_id) REFERENCES public.proposal_arguments(id);

ALTER TABLE ONLY public.proposal_argument_thread_moderation
    ADD CONSTRAINT proposal_argument_thread_mode_argument_revision_id_comment_fkey FOREIGN KEY (argument_revision_id, comment_id) REFERENCES public.proposal_argument_comments(argument_revision_id, id);

ALTER TABLE ONLY public.proposal_argument_upvotes
    ADD CONSTRAINT proposal_argument_upvotes_argument_revision_id_fkey FOREIGN KEY (argument_revision_id) REFERENCES public.proposal_argument_revisions(id);

ALTER TABLE ONLY public.proposal_arguments
    ADD CONSTRAINT proposal_arguments_proposal_id_candidate_version_id_fkey FOREIGN KEY (proposal_id, candidate_version_id) REFERENCES public.proposal_candidates(proposal_id, version_id);

ALTER TABLE ONLY public.proposal_candidates
    ADD CONSTRAINT proposal_candidates_document_id_version_id_fkey FOREIGN KEY (document_id, version_id) REFERENCES public.document_editions(document_id, id);

ALTER TABLE ONLY public.proposal_candidates
    ADD CONSTRAINT proposal_candidates_proposal_id_document_id_fkey FOREIGN KEY (proposal_id, document_id) REFERENCES public.proposals(id, document_id);

ALTER TABLE ONLY public.proposal_review_notes
    ADD CONSTRAINT proposal_review_notes_proposal_id_candidate_version_id_fkey FOREIGN KEY (proposal_id, candidate_version_id) REFERENCES public.proposal_candidates(proposal_id, version_id);

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_document_id_base_version_id_fkey FOREIGN KEY (document_id, base_version_id) REFERENCES public.document_editions(document_id, id);

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_document_id_candidate_version_id_fkey FOREIGN KEY (document_id, candidate_version_id) REFERENCES public.document_editions(document_id, id);

ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT proposals_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id);

ALTER TABLE ONLY public.public_inquiry_deliveries
    ADD CONSTRAINT public_inquiry_deliveries_inquiry_id_fkey FOREIGN KEY (inquiry_id) REFERENCES public.public_inquiries(id);

ALTER TABLE ONLY public.strategy_measures
    ADD CONSTRAINT strategy_measures_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id);

ALTER TABLE ONLY public.strategy_measures
    ADD CONSTRAINT strategy_measures_grant_id_fkey FOREIGN KEY (grant_id) REFERENCES public.agent_grants(id);

ALTER TABLE ONLY public.strategy_observations
    ADD CONSTRAINT strategy_observations_document_id_measure_id_fkey FOREIGN KEY (document_id, measure_id) REFERENCES public.strategy_measures(document_id, id);

ALTER TABLE ONLY public.strategy_observations
    ADD CONSTRAINT strategy_observations_document_id_strategy_version_id_fkey FOREIGN KEY (document_id, strategy_version_id) REFERENCES public.document_editions(document_id, id);

ALTER TABLE ONLY public.strategy_observations
    ADD CONSTRAINT strategy_observations_grant_id_fkey FOREIGN KEY (grant_id) REFERENCES public.agent_grants(id);

ALTER TABLE ONLY public.strategy_observations
    ADD CONSTRAINT strategy_observations_strategy_version_id_fkey FOREIGN KEY (strategy_version_id) REFERENCES public.effective_editions(version_id);

ALTER TABLE ONLY public.strategy_project_links
    ADD CONSTRAINT strategy_project_links_workspace_id_project_id_fkey FOREIGN KEY (workspace_id, project_id) REFERENCES public.progress_projects(workspace_id, id);

ALTER TABLE ONLY public.strategy_project_links
    ADD CONSTRAINT strategy_project_links_workspace_id_strategy_id_fkey FOREIGN KEY (workspace_id, strategy_id) REFERENCES public.documents(workspace_id, id);

ALTER TABLE ONLY public.verified_organization_roles
    ADD CONSTRAINT verified_organization_roles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.membership_organizations(id);

ALTER TABLE ONLY public.voting_affiliation_history
    ADD CONSTRAINT voting_affiliation_history_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.membership_organizations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.voting_membership_periods
    ADD CONSTRAINT voting_membership_periods_membership_id_fkey FOREIGN KEY (membership_id) REFERENCES public.memberships(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.workspace_chambers
    ADD CONSTRAINT workspace_chambers_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

ALTER TABLE ONLY public.workspace_participants
    ADD CONSTRAINT workspace_participants_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);

-- Governance evidence belongs to the extension. Core editions remain unmodified.
CREATE TABLE document_authority (
    document_id text PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    grant_id text REFERENCES agent_grants(id) DEFERRABLE INITIALLY DEFERRED,
    sponsor_id text
);
CREATE TABLE edition_evidence (
    version_id text PRIMARY KEY REFERENCES document_editions(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    grant_id text REFERENCES agent_grants(id) DEFERRABLE INITIALLY DEFERRED,
    sponsor_id text,
    chamber_labels jsonb
);
CREATE TABLE edition_effective_evidence (
    version_id text PRIMARY KEY REFERENCES effective_editions(version_id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    decision_id text UNIQUE,
    ratification_id text UNIQUE REFERENCES founding_ratifications(id) DEFERRABLE INITIALLY DEFERRED,
    CHECK (num_nonnulls(decision_id, ratification_id) = 1)
);
