// The export boundary is an allowlist. A migration never makes additional columns exportable implicitly.
import { postgresArchiveRecords, type ArchiveRelation } from '@fractalsynapse/treeseed/artifact-archive';

export type ArchiveTable = ArchiveRelation;
const shared = {
  workspaces: 'workspace', working_groups: 'workspaceGroup', governance_books: 'document', governance_editions: 'edition',
  governance_adoptions: 'effectiveEdition', publication_series: 'series', publications: 'release',
  imported_public_editions: 'importedEdition', publication_audit: 'releaseAudit', knowledge_exports: 'markdownExport',
  knowledge_xml_series: 'xmlSeries', knowledge_xml_snapshots: 'xmlSnapshot',
  workspace_participants: 'participant',
  participant_identities: 'participantIdentity',
  bundled_verified_addresses: 'verifiedAddress',
  identity_connections: 'identityConnection',
  identity_recovery_cases: 'identityRecoveryCase',
  identity_recovery_proofs: 'identityRecoveryProof',
  account_sign_in_changes: 'accountSignInChange',
  organization_settings_events: 'organizationSettingsEvent',
  organization_brand_assets: 'brandAsset',
  organization_presentation_events: 'organizationPresentationEvent',
  organization_sign_in: 'organizationSignIn',
  authority_grants: 'authorityGrant',
  agent_grants: 'agentGrant',
  progress_projects: 'project',
  notice_preferences: 'noticePreference',
  notice_reads: 'noticeRead',
  knowledge_xml_templates: 'xmlTemplate',
  knowledge_xml_template_releases: 'xmlTemplateRelease',
  knowledge_xml_backup_jobs: 'xmlBackupJob',
  knowledge_xml_imports: 'xmlImport',
  knowledge_xml_backup_recipes: 'xmlBackupRecipe',
} satisfies Record<string, NonNullable<ArchiveRelation['resource']>>;
const evidence: Record<string, NonNullable<ArchiveRelation['supplement']>> = {
  governance_books: {
    key: 'id', fields: ['grant_id', 'sponsor_id'],
    async read(db, ids) {
      const { rows } = await db.query<{ id: string; grant_id: string | null; sponsor_id: string | null }>(`
        SELECT document_id AS id, grant_id, sponsor_id FROM document_authority WHERE document_id=ANY($1::text[])`, [ids]);
      return new Map(rows.map(({ id, ...fields }) => [id, fields]));
    },
  },
  governance_editions: {
    key: 'id', fields: ['grant_id', 'sponsor_id', 'chamber_labels'],
    async read(db, ids) {
      const { rows } = await db.query<{ id: string; grant_id: string | null; sponsor_id: string | null; chamber_labels: string | null }>(`
        SELECT version_id AS id, grant_id, sponsor_id, chamber_labels::text FROM edition_evidence WHERE version_id=ANY($1::text[])`, [ids]);
      return new Map(rows.map(({ id, ...fields }) => [id, fields]));
    },
  },
  governance_adoptions: {
    key: 'version_id', fields: ['decision_id', 'founding_source_id'],
    async read(db, ids) {
      const { rows } = await db.query<{ id: string; decision_id: string | null; founding_source_id: string | null }>(`
        SELECT version_id AS id, decision_id, ratification_id AS founding_source_id
        FROM edition_effective_evidence WHERE version_id=ANY($1::text[])`, [ids]);
      return new Map(rows.map(({ id, ...fields }) => [id, fields]));
    },
  },
};


export const inventory: ArchiveTable[] = [
  ['workspaces', 'id', 'id name public_reader_mode revision'],
  ['installation_founding', 'workspace_id', 'workspace_id state revision saved_at draft founder_identity_id receipt document_drafts ratifications configuration_id configuration_approval redesigned legacy_redesign'],
  ['working_groups', 'id', 'id workspace_id stable_id name description position'],
  ['workspace_participants', 'id', 'id workspace_id display_name'],
  ['participant_identities', 'id', 'id participant_id provider issuer subject linked_at revoked_at'],
  ['bundled_verified_addresses', 'identity_id', 'identity_id workspace_id email verified_at'],
  ['identity_connections', 'id', 'id workspace_id provider issuer state revision checked_at check_revision check_succeeded enabled changed_by reason'],
  ['identity_recovery_cases', 'id', 'id workspace_id participant_a participant_b revision disposition'],
  ['identity_recovery_proofs', 'recovery_id participant_id', 'recovery_id participant_id identity_id verified_at expires_at'],
  ['account_sign_in_changes', 'id', 'id identity_id kind proposed_value attempts state created_at expires_at saved_at single_email_proof'],
  ['organization_settings_events', 'workspace_id revision', 'workspace_id revision actor_id name public_reader_mode recorded_at'],
  ['organization_brand_assets', 'workspace_id asset', 'workspace_id asset digest image brightness contrast'],
  ['organization_presentation_events', 'workspace_id section revision', 'workspace_id actor_id section revision asset digest recorded_at'],
  ['organization_sign_in', 'workspace_id', 'workspace_id heading choices revision'],
  ['workspace_chambers', 'workspace_id class', 'workspace_id id class name state source admission_mode legacy_position revision updated_at admission governing_sections'],
  ['chamber_revisions', 'workspace_id class revision', 'workspace_id class revision name state admission_mode actor_id recorded_at admission'],
  ['authority_grants', 'id', 'id workspace_id participant_id team_id capabilities revision issued_by issued_at reason revoked_by revoked_at revoke_reason'],
  ['agent_grants', 'id', 'id workspace_id agent_id sponsor_id scopes team_id target_ids expires_at revision revoked_at revoke_reason created_at'],
  ['founding_document_drafts', 'workspace_id kind id', 'workspace_id kind id draft_number parent_draft_id snapshot'],
  ['founding_voting_configurations', 'workspace_id id', 'workspace_id id number parent_id snapshot'],
  ['founding_draft_grants', 'workspace_id id', 'workspace_id id agent_id issuer client_id subject issued_at expires_at revoked_at payload'],
  ['founding_draft_suggestions', 'workspace_id id', 'workspace_id grant_id id submitted_at suggestion'],
  ['founding_draft_events', 'id', 'id workspace_id event actor_id target_id recorded_at'],
  ['governance_books', 'id', 'id workspace_id document_type title team_id visibility grant_id sponsor_id'],
  ['governance_editions', 'id', 'id document_id number parent_version_id author_id created_at content grant_id sponsor_id review_visible participant_visible chamber_labels'],
  ['founding_ratifications', 'id', 'id workspace_id version_id recorded_by recorded_at ratified_on reference source_document_kind source_draft_id source_configuration_id'],
  ['governance_adoptions', 'version_id', 'document_id version_id decision_id effective_at founding_source_id'],
  ['cooperative_voting_policies', 'workspace_id', 'workspace_id document_id'],
  ['bylaw_caretaker_activations', 'workspace_id class', 'workspace_id class activated_at'],
  ['bylaw_caretaker_commencement', 'workspace_id', 'workspace_id policy_version_id commenced_at reference recorded_by recorded_at'],
  ['proposals', 'id', 'id workspace_id document_id base_version_id candidate_version_id title rationale state created_by sponsor_id grant_id revision ballot_id decision_id created_at'],
  ['proposal_candidates', 'proposal_id version_id', 'proposal_id document_id version_id rationale revision actor_id sponsor_id grant_id saved_at discussion_opened_at'],
  ['proposal_review_notes', 'id', 'id proposal_id candidate_version_id author_id notes created_at'],
  ['proposal_arguments', 'id', 'id proposal_id candidate_version_id position author_id author_class created_at visibility anchor author_chamber_name'],
  ['proposal_argument_revisions', 'id', 'id argument_id revision title body_markdown evidence created_at'],
  ['proposal_argument_moderation', 'id', 'id argument_id argument_revision_id actor_id visibility reason recorded_at previous_visibility'],
  ['proposal_argument_upvotes', 'argument_revision_id participant_id', 'argument_revision_id participant_id'],
  ['proposal_argument_comments', 'id', 'id argument_revision_id parent_id root_id author_id author_class body_markdown anchor visibility created_at author_chamber_name'],
  ['proposal_argument_thread_moderation', 'id', 'id argument_revision_id comment_id actor_id visibility reason recorded_at previous_visibility'],
  ['membership_organizations', 'id', 'id workspace_id name'],
  ['memberships', 'id', 'id workspace_id participant_id class organization_id state source revision effective_at updated_at pending_since admission_mode admission_bylaw admission_connection_id'],
  ['membership_invitations', 'id', 'id workspace_id email class organization_id issued_by revision expires_at state accepted_membership_id reason recipient_display_name chamber_name affiliation_evidence account_setup'],
  ['verified_organization_roles', 'organization_id participant_id', 'organization_id participant_id evidence_ref verified_at revoked_at verified_source'],
  ['managed_organization_affiliations', 'organization_id participant_id', 'organization_id participant_id evidence_reference verified_by verified_at revoked_at'],
  ['voting_affiliation_history', 'organization_id participant_id verified_source verified_at', 'organization_id participant_id verified_source verified_at revoked_at'],
  ['voting_membership_periods', 'membership_id starts_at', 'membership_id starts_at ends_at'],
  ['membership_representations', 'id', 'id membership_id organization_id participant_id revision created_at revoked_at created_by reason revoked_by revoke_reason'],
  ['membership_request_evidence', 'membership_id participant_id', 'membership_id participant_id statement evidence recorded_at'],
  ['membership_capital_interests', 'membership_id effective_at', 'membership_id effective_at weight evidence_ref'],
  ['membership_decisions', 'membership_id revision', 'membership_id revision actor_id decision reason recorded_at member_summary chamber_name admission_bylaw direct_admission_evidence end_membership_evidence'],
  ['ballots', 'id', 'id document_id proposal_id candidate_version_id policy_version_id opens_at closes_at effective_at_if_adopted terminal_state snapshot_recorded_at mode created_at created_by cancelled_at cancelled_by cancel_reason decision_id chamber_labels uses_bylaw_amendment amendment_consent'],
  ['ballot_seats', 'ballot_id membership_id', 'ballot_id membership_id class represented_name weight'],
  ['ballot_participation', 'id', 'id ballot_id membership_id participant_id'],
  ['ballot_votes', 'id', 'id ballot_id membership_id participant_id participation_id entitlement choice received_at'],
  ['governance_decisions', 'id', 'id ballot_id outcome class_tallies decided_at decided_by effective_at adopted_version_id bylaw_approval_evidence'],
  ['membership_admission_evidence', 'membership_id', 'membership_id decision_id verified_by verified_at'],
  ['managed_admission_evidence', 'membership_id membership_revision', 'membership_id membership_revision decision_id authorized_outcome verification_statement verified_by verified_at'],
  ['chamber_admission_holders', 'workspace_id chamber_id connection_id external_holder_id', 'workspace_id chamber_id connection_id external_holder_id holder_kind holder_id evidence_ref verified_by verified_at'],
  ['chamber_eligibility_receipts', 'workspace_id chamber_id connection_id external_holder_id source_revision', 'workspace_id chamber_id connection_id external_holder_id source_revision request_digest receipt evidence_ref observed_at admission_bylaw actor_id'],
  ['platfolio_account_checks', 'workspace_id participant_id', 'workspace_id participant_id sync_state checked_at verified_at'],
  ['platfolio_activity_authorizations', 'membership_id participant_id', 'membership_id participant_id authorized checked_at evidence_ref'],
  ['platfolio_membership_activity', 'membership_id', 'membership_id sync_state checked_at as_of snapshot'],
  ['progress_projects', 'id', 'id workspace_id title summary overview_markdown tracker_url team_id state revision'],
  ['strategy_project_links', 'project_id strategy_id', 'workspace_id project_id strategy_id contribution state revision linked_at'],
  ['strategy_measures', 'id', 'id document_id title unit actor_id sponsor_id grant_id reporting_source_label measurement_instructions registered_via'],
  ['strategy_observations', 'id', 'id measure_id document_id strategy_version_id value target_at_observation unit observed_at recorded_at actor_id sponsor_id grant_id evidence observed_at_utc reporting_source_label_at_observation target_comparison_at_observation target_result_at_observation recorded_via'],
  ['progress_updates', 'id', 'id document_id version_id title note evidence recorded_at actor_id sponsor_id grant_id recorded_via project_id project_title'],
  ['publication_series', 'workspace_id slug', 'workspace_id slug source_kind source_id'],
  ['publications', 'id', 'id workspace_id slug version_id publication_sequence preview_id payload created_at withdrawn_at'],
  ['imported_public_editions', 'workspace_id id', 'workspace_id id slug payload published_at'],
  ['publication_audit', 'id', 'id publication_id operation actor_id reason recorded_at'],
  ['work_events', 'id', 'id workspace_id event target_kind target_id version_id document_id actor_id sponsor_id result occurred_at notice_topic notice_title notice_path recipient_id recipient_capability delivered_at chamber_name'],
  ['notice_preferences', 'workspace_id participant_id', 'workspace_id participant_id enabled_topics'],
  ['notice_reads', 'event_id participant_id', 'event_id participant_id read_at'],
  ['knowledge_exports', 'id', 'id workspace_id receipt editions'],
  ['knowledge_xml_series', 'id', 'id workspace_id profile audience scope owner_id owner_kind head_id'],
  ['knowledge_xml_snapshots', 'id', 'id workspace_id series_id snapshot_at content_digest sha256 bytes counts pins'],
  ['knowledge_xml_templates', 'id', 'id workspace_id private_series_id public_series_id revision draft graph state'],
  ['knowledge_xml_template_releases', 'snapshot_id', 'snapshot_id template_id title released_at withdrawn_at'],
  ['knowledge_xml_backup_jobs', 'id', 'id workspace_id series_id requested_at state started_at snapshot_id problem'],
  ['knowledge_xml_imports', 'id', 'id workspace_id file_sha256 receipt'],
  ['knowledge_xml_backup_recipes', 'snapshot_id', 'snapshot_id prefix_digest blobs'],

].map(([name, keys, columns]) => {
  const resource = shared[name as keyof typeof shared];
  return { name, keys: keys.split(' '), columns: columns.split(' '), supplement: evidence[name],
    ...(resource ? { resource } : { records: postgresArchiveRecords(name) }) };
});

export const excludedTables = new Set([
  'account_reauthentication_intents', 'browser_return_intents', 'founding_browser_sessions',
  'installation_workspace', 'invitation_account_deliveries', 'idempotent_writes', 'identity_link_intents',
  'library_cursor_keys', 'local_fixture_manifests', 'public_inquiries',
  'public_inquiry_deliveries', 'publication_previews', 'schema_migrations', 'knowledge_xml_template_reviews',
  'knowledge_xml_restoration',
  'document_authority', 'edition_evidence', 'edition_effective_evidence',
]);

export const archiveTables = new Map(inventory.map(table => [table.name, table]));
