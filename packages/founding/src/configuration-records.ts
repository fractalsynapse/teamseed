import { randomUUID } from 'node:crypto';
import { sitePath } from '../../ui/src/site/routes.ts';
import { validateBylawAmendment, validateVotingRules } from '../../governance/src/voting-rules.ts';
import { digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { evaluateSamples } from '../../governance/src/amendment-evaluation.ts';
import { projectConfiguration } from './configuration-rules.ts';
import { draftValidation } from './draft-sections.ts';
import type { Suggestion } from './draft-model.ts';
import type { FoundingChamber, FoundingRecord } from './model.ts';
import type { FoundingBook, Configuration, ConfigurationSnapshot, ConfigurationSave, SandboxInput, SectionLink } from './redesign-model.ts';
import type { FoundingDb } from './records.ts';

export function registryDigest(chambers: FoundingChamber[]) {
  return digestJson(chambers.map(({ class: key, name }) => [key, name]).sort(([a], [b]) => a < b ? -1 : Number(a > b)));
}

export function currentSection(book: FoundingBook | undefined, draftId: string | null, link: SectionLink) {
  return link.bylawsDraftId === draftId && book?.sections.some(item => item.id === link.sectionId && ['article', 'section'].includes(item.entryKind));
}

export async function exactConfiguration(db: FoundingDb, workspace: string, id: string) {
  const { rows: [row] } = await db.query<{ snapshot: ConfigurationSnapshot }>(
    'SELECT snapshot FROM founding_voting_configurations WHERE workspace_id=$1 AND id=$2', [workspace, id]);
  if (!row) throw unavailableRecord();
  return row.snapshot;
}

export function readiness(configuration: ConfigurationSnapshot | null, chambers: FoundingChamber[], book?: FoundingBook, draftId?: string | null) {
  return Boolean(configuration?.rules && configuration.chamberRegistrySha256 === registryDigest(chambers)
    && (configuration.configuration.separateApprovalSections ?? []).every(link => currentSection(book, draftId ?? null, link)));
}

function normalized(configuration: Configuration, registry: FoundingChamber[], book: FoundingBook | undefined, draftId: string | null) {
  const keys = new Set(registry.map(row => row.class));
  if (new Set(configuration.chambers.map(row => row.class)).size !== configuration.chambers.length
    || configuration.chambers.some(row => !keys.has(row.class))) throw draftValidation('Use each saved chamber at most once.');
  if (configuration.separateApprovalSections?.some(link => !currentSection(book, draftId, link))) {
    throw draftValidation('Choose the current bylaw sections for separate approvals.');
  }
  validateBylawAmendment(configuration.bylawAmendment);
  if (configuration.bylawAmendment?.chambers.some(row => !keys.has(row.class))) {
    throw draftValidation('Use saved chambers in the bylaw amendment rule.');
  }
  const result = projectConfiguration(configuration, registry);
  if (result.rules) validateVotingRules(result.rules);
  return result;
}

export async function saveConfiguration(db: FoundingDb, workspace: string, actor: string, value: ConfigurationSave,
  record: FoundingRecord, chambers: FoundingChamber[], book: FoundingBook | undefined, draftId: string | null) {
  const chamberRegistrySha256 = registryDigest(chambers);
  if (value.base.configurationId !== record.configuration_id || value.base.chamberRegistrySha256 !== chamberRegistrySha256) {
    throw new OperationProblem(409, 'version_conflict', 'Review the current chamber registry and configuration.', { currentRevision: record.revision });
  }
  const previous = record.configuration_id ? await exactConfiguration(db, workspace, record.configuration_id) : null;
  if (previous && previous.chamberRegistrySha256 === chamberRegistrySha256
    && digestJson(previous.configuration) === digestJson(value.configuration)) return previous;
  if (value.sourceSuggestionId) {
    const { rows: [row] } = await db.query<{ suggestion: Suggestion }>(
      'SELECT suggestion FROM founding_draft_suggestions WHERE workspace_id=$1 AND id=$2', [workspace, value.sourceSuggestionId]);
    if (!row?.suggestion.candidates.votingConfiguration) throw draftValidation('The configuration suggestion is unavailable.');
  }
  const projected = normalized(value.configuration, chambers, book, draftId);
  const id = 'founding_configuration_' + randomUUID();
  const number = (previous?.number ?? 0) + 1;
  const snapshot: ConfigurationSnapshot = { id, number, parentId: previous?.id ?? null, savedAt: new Date().toISOString(), savedBy: actor,
    chamberRegistrySha256, configuration: value.configuration, ...projected, ...(value.sourceSuggestionId && { sourceSuggestionId: value.sourceSuggestionId }),
    path: sitePath('founding-setup') + '?' + new URLSearchParams({ step: 'voting-policy', configuration: id }) };
  await db.query('INSERT INTO founding_voting_configurations (workspace_id,id,number,parent_id,snapshot) VALUES ($1,$2,$3,$4,$5)',
    [workspace, id, number, snapshot.parentId, snapshot]);
  return snapshot;
}

export function evaluateFoundingRules(record: FoundingRecord, input: SandboxInput) {
  const draft = record.draft;
  const book = draft.bylaws && 'sections' in draft.bylaws ? draft.bylaws : undefined;
  if (input.chamberRegistrySha256 !== registryDigest(draft.chambers)) {
    throw new OperationProblem(409, 'version_conflict', 'Review the current chamber registry.', { currentRevision: record.revision });
  }
  const projected = normalized(input.configuration, draft.chambers, book, record.document_drafts.bylaws);
  if (!projected.rules) throw draftValidation('Complete the voting rules before testing sample votes.');
  const tally = evaluateSamples(projected.rules, input.chambers, input.amendmentScenario);
  return { evaluation: { ...tally, sandbox: true }, separateApprovals: (input.configuration.separateApprovalSections ?? [])
    .map(section => ({ section, status: 'not_evaluated' })) };
}
