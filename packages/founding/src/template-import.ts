import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { compileSchema, loadContracts } from '../../runtime/src/product-catalog.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { validateVotingRules, type VotingRules } from '../../governance/src/voting-rules.ts';
import { remapVotingRules } from '../../knowledge/src/xml/template-graph.ts';
import { readKnowledgeFile, type HistoricalFile, type TemplateFile } from '../../knowledge/src/xml/read-template.ts';
import type { HistoricalFiles } from '@fractalsynapse/treeseed/xml/archive-files';
import { administratorChoices, prepareHistoricalImport, type HistoricalPayload } from '../../knowledge/src/xml/historical-import.ts';
import { cooperativeRestore, type RestoreAction } from './historical-restore.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { workspaceXmlImports } from '@fractalsynapse/treeseed/xml/import-workflow';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { normalizeOrganizationName } from '../../runtime/src/installation.ts';
import { characterizeIndex } from './book.ts';
import { validateBook } from './book-records.ts';
import { configurationFromRules } from './configuration-rules.ts';
import { registryDigest, saveConfiguration } from './configuration-records.ts';
import { saveDocumentDrafts } from './draft-history.ts';
import { indexDraftSections } from './draft-sections.ts';
import { checkFoundingRevision, founderActor, readFoundingRecord, sameOwner } from './records.ts';
import type { FoundingChamber, FoundingRecord } from './model.ts';
import type { FoundingProof } from './proof.ts';
import type { FoundingBook } from './redesign-model.ts';

type Part = TemplateFile['records'][number];
type PortableChamber = { key: string; name: string; positions: number[]; admissionPosition?: number; admission: string };
type PortableInputs = { bodyMarkdown: string; rules: VotingRules; chambers: PortableChamber[] };
export type KnowledgeImportPreview = { importId: string; profile: 'template' | 'historical_knowledge'; fileSha256: string; sourceName: string; sourceAsOf: string;
  setupRevision: number; expiresAt: string; counts: { kind: string; count: number }[]; warnings: string[];
  eligibleAdministrators: { participantId: string; name: string }[]; sampleRecords: { kind: string; id: string; title: string }[] };
export type ImportReceipt = { importId: string; profile: 'template' | 'historical_knowledge'; fileSha256: string; completedAt: string;
  workspaceId: string; continuationPath: string; integrationDeliveryPaused: true };
type Payload = { profile: 'template'; template: PortableInputs } | { profile: 'historical_knowledge'; archive: HistoricalPayload };
type TemplateCommit = { action: 'start_from_template'; fileSha256: string; expectedSetupRevision: number };
type ImportCommit = TemplateCommit | RestoreAction;

const contracts = loadContracts();
const validatesRules = compileSchema(contracts.bundle({ $ref: '#/components/schemas/VotingRules' }));
const invalid = () => new OperationProblem(422, 'invalid_input', 'The XML template has invalid founding inputs or links.');
const conflict = () => new OperationProblem(409, 'transition_conflict', 'Start from a fresh setup claim without saved founding inputs.');
function fromFreshClaim(record: FoundingRecord, proof: FoundingProof, expected: number) {
  if (!sameOwner(record, proof) || record.state !== 'claimed') throw unavailableRecord();
  checkFoundingRevision(record, expected);
  if (record.draft.organizationName || record.draft.purposeAndObjectives || record.draft.bylaws
    || record.draft.chambers.length || record.configuration_id) throw conflict();
}

const part = (parent: Part, name: string) => parent.children.find(child => child.name === name)?.text;
function field(parent: Part, name: string) {
  return parent.children.find(child => child.name === 'field' && child.props.name === name)?.text;
}

function portable(file: TemplateFile): PortableInputs {
  const bylaws = file.records.filter(record => record.props.kind === 'bylaw');
  const policies = file.records.filter(record => record.props.kind === 'voting_rule');
  if (bylaws.length !== 1 || policies.length !== 1 || file.records.some(record => !['bylaw', 'voting_rule', 'chamber', 'guidance'].includes(record.props.kind))) throw invalid();
  const bodyMarkdown = part(bylaws[0], 'markdown');
  if (!bodyMarkdown?.trim() || [...bodyMarkdown].length > 262144) throw invalid();
  const actual = indexDraftSections(bodyMarkdown);
  const positions = new Map<string, number>();
  for (const section of bylaws[0].children.filter(child => child.name === 'record')) {
    const ordinal = Number(section.props.ordinal);
    if (section.props.kind !== 'section' || !Number.isSafeInteger(ordinal) || !actual[ordinal - 1]
      || [...positions.values()].includes(ordinal)) throw invalid();
    positions.set(section.props.key, ordinal);
  }
  if (positions.size !== actual.length) throw invalid();
  let rules: unknown;
  try { rules = JSON.parse(field(policies[0], 'rules') ?? ''); } catch { throw invalid(); }
  if (!validatesRules(rules)) throw invalid();
  const typed = rules as VotingRules;
  validateVotingRules(typed);
  const chambers = file.records.filter(record => record.props.kind === 'chamber').map(record => {
    const name = normalizeOrganizationName(part(record, 'title') ?? '');
    const admission = field(record, 'admission') ?? 'set_up_later';
    if (!name || !['set_up_later', 'administrator_review', 'recorded_governance_decision', 'configure_connection'].includes(admission)) throw invalid();
    const links = record.children.filter(child => child.name === 'link');
    const bylawPositions = links.map(link => {
      const position = positions.get(link.props.target);
      if (!position || !['governed_by', 'admission_governed_by'].includes(link.props.relation)) throw invalid();
      return position;
    });
    if (new Set(bylawPositions).size !== bylawPositions.length) throw invalid();
    const evidence = links.filter(link => link.props.relation === 'admission_governed_by');
    if (evidence.length > 1) throw invalid();
    const admissionPosition = evidence.length ? positions.get(evidence[0].props.target) : undefined;
    return { key: record.props.id, name, positions: bylawPositions, admission, ...(admissionPosition && { admissionPosition }) };
  });
  if (!chambers.length || new Set(chambers.map(chamber => chamber.key)).size !== chambers.length) throw invalid();
  remapVotingRules(typed, new Map(chambers.map(chamber => [chamber.key, chamber.key])));
  return { bodyMarkdown, rules: typed, chambers };
}

async function seedTemplate(db: PoolClient, workspace: string, record: FoundingRecord, proof: FoundingProof, template: PortableInputs) {
  const book: FoundingBook = { title: 'Founding bylaws', bodyMarkdown: template.bodyMarkdown,
    sections: characterizeIndex(indexDraftSections(template.bodyMarkdown)) };
  validateBook(book);
  const { documentDrafts } = await saveDocumentDrafts(db, workspace, record,
    { draft: { chambers: [], bylaws: book }, expectedRevision: record.revision }, proof.display_name);
  const bylawDraftId = documentDrafts.bylaws!;
  const keys = new Map(template.chambers.map(chamber => [chamber.key, 'ch_' + randomUUID()]));
  const chambers: FoundingChamber[] = template.chambers.map(chamber => {
    const bylawSections = chamber.positions.map(position => ({ bylawsDraftId: bylawDraftId, sectionId: book.sections[position - 1].id }));
    const admissionLink = chamber.admissionPosition ? bylawSections.find(link => link.sectionId === book.sections[chamber.admissionPosition! - 1].id) : undefined;
    const admission = !admissionLink || chamber.admission === 'set_up_later' ? undefined : chamber.admission === 'configure_connection'
      ? { kind: 'connected_system' as const, sourceLabel: 'Configure a local connection', bylawSection: admissionLink }
      : { kind: 'human_review' as const, initialReviewer: 'founding_administrator' as const, authorityLabel: 'Founding administrator',
        requiresDecision: chamber.admission === 'recorded_governance_decision', bylawSection: admissionLink };
    return { class: keys.get(chamber.key)!, name: chamber.name, bylawSections, ...(admission && { admission }) };
  });
  const configuration = await saveConfiguration(db, workspace, proof.display_name,
    { base: { configurationId: null, chamberRegistrySha256: registryDigest(chambers) },
      configuration: configurationFromRules(remapVotingRules(template.rules, keys), chambers) }, record, chambers, book, bylawDraftId);
  await db.query(`UPDATE installation_founding SET draft=$2,document_drafts=$3,configuration_id=$4,
    configuration_approval=NULL,revision=revision+1,saved_at=clock_timestamp() WHERE workspace_id=$1`,
  [workspace, { bylaws: book, chambers }, documentDrafts, configuration.id]);
}

export function knowledgeImports(publishing: Pick<PublishingDataAccess, 'archive' | 'commitIntent' | 'workspaces' | 'xml' | 'identityRestore' | 'workspaceBackups' | 'xmlImports' | 'xmlRestorations' | 'historicalWorkspaceRestore'>, pool: Pool, workspace: string, config: LocalConfig, files: HistoricalFiles, create = workspaceXmlImports) {
  return create<FoundingProof, TemplateFile | HistoricalFile, KnowledgeImportPreview, Payload, ImportReceipt, ImportCommit,
    Awaited<ReturnType<ReturnType<typeof cooperativeRestore>["restore"]>>>(publishing, pool, workspace, {
    actor: founderActor,
    readFile: readKnowledgeFile,
    invalid,
    unavailable: unavailableRecord,
    idempotencyConflict: message => new IdempotencyConflict(message),
    async checkFresh(db, proof, expected, lock) {
      fromFreshClaim(await readFoundingRecord(db, workspace, lock), proof, expected);
    },
    async checkOwner(db, proof) {
      return sameOwner(await readFoundingRecord(db, workspace, true), proof);
    },
    async prepare(db, proof, file, base) {
      if (file.profile === 'template') {
        const template = portable(file);
        return {
          payload: { profile: 'template', template },
          review: { ...base, profile: 'template', eligibleAdministrators: [],
            warnings: ['Write your own purpose and objectives, then review the imported bylaws, chambers, and voting rules.'],
            counts: [{ kind: 'bylaw', count: 1 }, { kind: 'chamber', count: template.chambers.length }, { kind: 'voting_rule', count: 1 }],
            sampleRecords: file.records.slice(0, 25).map(row => ({ kind: row.props.kind, id: row.props.id, title: part(row, 'title') ?? row.props.kind })),
          },
        };
      }
      const archive = await prepareHistoricalImport(publishing, db, file, files);
      await cooperativeRestore(publishing, workspace, proof, Boolean(config.externalReaderOrigin)).review(db, archive);
      return {
        payload: { profile: 'historical_knowledge', archive },
        review: { ...base, profile: 'historical_knowledge', eligibleAdministrators: administratorChoices(archive.tables),
          counts: archive.counts,
          warnings: ['Only the selected administrator can sign in with this verified account. Delivery and integrations stay paused.',
            ...(archive.tables.workspaces[0]?.public_reader_mode === 'external' && !config.externalReaderOrigin
              ? ['This installation will use its built-in public reader until an external origin is configured.'] : [])],
          sampleRecords: (archive.tables.governance_books ?? []).slice(0, 10).map(row => ({
            kind: 'document', id: row.id!, title: row.title!,
          })),
        },
      };
    },
    isRestore: input => input.action === 'restore_workspace',
    actionFor: profile => profile === 'template' ? 'start_from_template' : 'restore_workspace',
    now: input => input.action === 'restore_workspace' ? visualReferenceTime() : undefined,
    receipt(input, stage) {
      return { importId: stage.id, profile: stage.profile as ImportReceipt['profile'], fileSha256: stage.sha256,
        completedAt: stage.completedAt, workspaceId: stage.workspace, integrationDeliveryPaused: true,
        continuationPath: sitePath('founding-setup') + (input.action === 'start_from_template'
          ? '?step=purpose-objectives' : '?' + new URLSearchParams({ view: 'xml-receipt', import: stage.id, mode: input.mode })) };
    },
    async replay(db, id, input) {
      if (input.action === 'start_from_template') return null;
      const binding = await publishing.xmlRestorations.binding(db, workspace, id, input.mode, input.administratorId);
      if (!binding) throw conflict();
      return binding;
    },
    async apply(db, proof, id, input, payload) {
      if (input.action === 'restore_workspace') {
        if (payload.profile !== 'historical_knowledge') throw invalid();
        const binding = await cooperativeRestore(publishing, workspace, proof, Boolean(config.externalReaderOrigin)).restore(db, payload.archive, files, {
          importId: id, mode: input.mode, administratorId: input.administratorId,
          verification: { provider: 'teamseed', issuer: proof.issuer, subject: proof.subject, email: proof.email },
        });
        return { binding, administrator: binding.administratorId, source: payload.archive.workspaceId };
      }
      if (payload.profile !== 'template') throw invalid();
      const record = await readFoundingRecord(db, workspace);
      await seedTemplate(db, workspace, record, proof, payload.template);
      return { binding: null };
    },
  });
}
