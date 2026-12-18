import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { compileSchema, loadContracts } from '../../runtime/src/product-catalog.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { validateVotingRules, type VotingRules } from '../../governance/src/voting-rules.ts';
import { remapVotingRules } from '../../knowledge/src/xml/template-graph.ts';
import { readKnowledgeFile, type TemplateFile } from '../../knowledge/src/xml/read-template.ts';
import type { HistoricalFiles } from '@fractalsynapse/treeseed/xml/archive-files';
import { administratorChoices, prepareHistoricalImport, type HistoricalPayload } from '../../knowledge/src/xml/historical-import.ts';
import { restoreArchive, validateDestination, type RestoreAction } from './historical-restore.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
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
type Stage = { id: string; file_sha256: string; review: KnowledgeImportPreview; payload: Payload | PortableInputs | null; expires_at: Date; receipt: ImportReceipt | null };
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

export function knowledgeImports(publishing: Pick<PublishingDataAccess, 'archive' | 'commitIntent' | 'workspaces' | 'xml' | 'identityRestore' | 'workspaceBackups'>, pool: Pool, workspace: string, config: LocalConfig, files: HistoricalFiles) {
  async function stageRecord(db: Pick<Pool, 'query'>, proof: FoundingProof, id: string) {
    const { rows: [stage] } = await db.query<Stage>(`SELECT * FROM knowledge_xml_imports
      WHERE id=$1 AND workspace_id=$2 AND owner_digest=$3`, [id, workspace, founderActor(proof)]);
    if (!stage || (!stage.receipt && stage.expires_at.getTime() <= Date.now())) throw unavailableRecord();
    return stage;
  }
  return {
    async stage(proof: FoundingProof, expected: number, key: string, stream: ReadableStream<Uint8Array>) {
      fromFreshClaim(await readFoundingRecord(pool, workspace), proof, expected);
      const file = await readKnowledgeFile(stream);
      return commitIntent<KnowledgeImportPreview>(publishing, pool, { workspaceId: workspace, actorId: founderActor(proof), targetId: workspace,
        operationId: 'stageKnowledgeXmlImport', idempotencyKey: key, normalizedInput: { expected, sha256: file.sha256 } }, {
        async authorize(db, replay) {
          fromFreshClaim(await readFoundingRecord(db, workspace, true), proof, expected);
          if (replay) await stageRecord(db, proof, replay.importId);
        },
        async execute(db): Promise<KnowledgeImportPreview> {
          const importId = 'xml_import_' + randomUUID();
          const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
          let payload: Payload;
          let review: KnowledgeImportPreview;
          const base = { importId, fileSha256: file.sha256, sourceName: file.source, sourceAsOf: file.asOf, setupRevision: expected, expiresAt };
          if (file.profile === 'template') {
            const template = portable(file);
            payload = { profile: 'template', template };
            review = { ...base, profile: 'template', eligibleAdministrators: [],
              warnings: ['Write your own purpose and objectives, then review the imported bylaws, chambers, and voting rules.'],
              counts: [{ kind: 'bylaw', count: 1 }, { kind: 'chamber', count: template.chambers.length }, { kind: 'voting_rule', count: 1 }],
              sampleRecords: file.records.slice(0, 25).map(row => ({ kind: row.props.kind, id: row.props.id, title: part(row, 'title') ?? row.props.kind })),
            };
          } else {
            await db.query("SELECT pg_advisory_xact_lock(hashtext('historical-artifacts:' || $1))", [workspace]);
            const archive = await prepareHistoricalImport(publishing, db, file, files);
            await validateDestination(publishing, db, workspace, archive, proof, config);
            payload = { profile: 'historical_knowledge', archive };
            review = { ...base, profile: 'historical_knowledge', eligibleAdministrators: administratorChoices(archive.tables),
              counts: archive.counts,
              warnings: ['Only the selected administrator can sign in with this verified account. Delivery and integrations stay paused.',
                ...(archive.tables.workspaces[0]?.public_reader_mode === 'external' && !config.externalReaderOrigin
                  ? ['This installation will use its built-in public reader until an external origin is configured.'] : [])],
              sampleRecords: (archive.tables.governance_books ?? []).slice(0, 10).map(row => ({
                kind: 'document', id: row.id!, title: row.title!,
              })),
            };
          }
          await db.query(`INSERT INTO knowledge_xml_imports(id,workspace_id,owner_digest,file_sha256,review,payload,expires_at)
            VALUES($1,$2,$3,$4,$5,$6,$7)`, [importId, workspace, founderActor(proof), file.sha256, review, payload, expiresAt]);
          return review;
        },
      });
    },
    async read(proof: FoundingProof, id: string) {
      const row = await stageRecord(pool, proof, id);
      if (!row.receipt) fromFreshClaim(await readFoundingRecord(pool, workspace), proof, row.review.setupRevision);
      return row.review;
    },
    async receipt(proof: FoundingProof | null, id: string, participantId?: string) {
      const { rows: [row] } = await pool.query<{ receipt: ImportReceipt | null }>(`SELECT receipt FROM knowledge_xml_imports
        WHERE id=$1 AND workspace_id=$2 AND (owner_digest=$3 OR bound_administrator_id=$4)`,
      [id, workspace, proof ? founderActor(proof) : null, participantId ?? null]);
      if (!row?.receipt) throw unavailableRecord();
      return row.receipt;
    },
    commit(proof: FoundingProof, id: string, key: string, input: ImportCommit) {
      return commitIntent(publishing, pool, { workspaceId: workspace, actorId: founderActor(proof), targetId: id,
        operationId: 'commitKnowledgeXmlImport', idempotencyKey: key, normalizedInput: input }, {
        async authorize(db) {
          const record = await readFoundingRecord(db, workspace, true);
          if (input.action === 'restore_workspace') await db.query("SELECT pg_advisory_xact_lock(hashtext('historical-artifacts:' || $1))", [workspace]);
          const row = await stageRecord(db, proof, id);
          if (!row.receipt && !sameOwner(record, proof)) throw unavailableRecord();
        },
        async execute(db) {
          const row = await stageRecord(db, proof, id);
          const expectedAction = row.review.profile === 'template' ? 'start_from_template' : 'restore_workspace';
          if (input.action !== expectedAction || input.fileSha256 !== row.file_sha256
            || input.expectedSetupRevision !== row.review.setupRevision) throw invalid();
          const receipt: ImportReceipt = row.receipt ?? { importId: id, profile: row.review.profile, fileSha256: row.file_sha256,
            completedAt: ((input.action === 'restore_workspace' ? visualReferenceTime() : undefined) ?? new Date()).toISOString(),
            workspaceId: workspace,
            continuationPath: sitePath('founding-setup') + (input.action === 'start_from_template'
              ? '?step=purpose-objectives' : '?' + new URLSearchParams({ view: 'xml-receipt', import: id, mode: input.mode })), integrationDeliveryPaused: true };
          if (row.receipt && input.action === 'start_from_template') return { receipt, binding: null };
          if (row.receipt) {
            const restore = input as RestoreAction;
            const { rows: [binding] } = await db.query<{ identity: string; administratorId: string }>(`
              SELECT identity_id AS identity, administrator_id AS "administratorId" FROM knowledge_xml_restoration
              WHERE workspace_id=$1 AND import_id=$2 AND mode=$3 AND administrator_id=$4`,
            [workspace, id, restore.mode, restore.administratorId]);
            if (!binding) throw conflict();
            return { receipt, binding };
          }
          const record = await readFoundingRecord(db, workspace);
          fromFreshClaim(record, proof, input.expectedSetupRevision);
          if (!row.payload) throw unavailableRecord();
          if (input.action === 'restore_workspace') {
            if (!('profile' in row.payload) || row.payload.profile !== 'historical_knowledge') throw invalid();
            const binding = await restoreArchive(publishing, db, workspace, row.payload.archive, files, config, proof, id, input);
            const restored = { ...receipt, workspaceId: row.payload.archive.workspaceId };
            await db.query('UPDATE knowledge_xml_imports SET receipt=$2,payload=NULL,bound_administrator_id=$3 WHERE id=$1',
              [id, restored, binding.administratorId]);
            return { receipt: restored, binding };
          }
          const template = 'profile' in row.payload
            ? row.payload.profile === 'template' ? row.payload.template : undefined
            : row.payload;
          if (!template) throw invalid();
          await seedTemplate(db, workspace, record, proof, template);
          await db.query('UPDATE knowledge_xml_imports SET receipt=$2,payload=NULL WHERE id=$1', [id, receipt]);
          return { receipt, binding: null };
        },
      });
    },
  };
}
