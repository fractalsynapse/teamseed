import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { compileSchema, loadContracts } from '../../contracts/src/approved.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { validateVotingRules, type VotingRules } from '../../contracts/src/voting-rules.ts';
import { remapVotingRules } from '../../knowledge/src/xml/template-graph.ts';
import { readTemplateFile, type TemplateFile } from '../../knowledge/src/xml/read-template.ts';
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
export type TemplateImportPreview = { importId: string; profile: 'template'; fileSha256: string; sourceName: string; sourceAsOf: string;
  setupRevision: number; expiresAt: string; counts: { kind: string; count: number }[]; warnings: string[];
  eligibleAdministrators: []; sampleRecords: { kind: string; id: string; title: string }[] };
type Receipt = { importId: string; profile: 'template'; fileSha256: string; completedAt: string;
  workspaceId: string; continuationPath: string; integrationDeliveryPaused: true };
type Stage = { id: string; file_sha256: string; review: TemplateImportPreview; payload: PortableInputs | null; expires_at: Date; receipt: Receipt | null };
export type TemplateCommit = { action: 'start_from_template' | 'restore_workspace'; fileSha256: string; expectedSetupRevision: number };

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

export function templateImports(pool: Pool, workspace: string) {
  async function stageRecord(db: Pick<Pool, 'query'>, proof: FoundingProof, id: string) {
    const { rows: [stage] } = await db.query<Stage>(`SELECT * FROM knowledge_xml_imports
      WHERE id=$1 AND workspace_id=$2 AND owner_digest=$3`, [id, workspace, founderActor(proof)]);
    if (!stage || (!stage.receipt && stage.expires_at.getTime() <= Date.now())) throw unavailableRecord();
    return stage;
  }
  return {
    async stage(proof: FoundingProof, expected: number, key: string, stream: ReadableStream<Uint8Array>) {
      fromFreshClaim(await readFoundingRecord(pool, workspace), proof, expected);
      const file = await readTemplateFile(stream);
      const payload = portable(file);
      return commitIntent<TemplateImportPreview>(pool, { workspaceId: workspace, actorId: founderActor(proof), targetId: workspace,
        operationId: 'stageKnowledgeXmlImport', idempotencyKey: key, normalizedInput: { expected, sha256: file.sha256 } }, {
        async authorize(db, replay) {
          fromFreshClaim(await readFoundingRecord(db, workspace, true), proof, expected);
          if (replay) await stageRecord(db, proof, replay.importId);
        },
        async execute(db): Promise<TemplateImportPreview> {
          const importId = 'xml_import_' + randomUUID();
          const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
          const review: TemplateImportPreview = { importId, profile: 'template', fileSha256: file.sha256, sourceName: file.source,
            sourceAsOf: file.asOf, setupRevision: expected, expiresAt, eligibleAdministrators: [],
            warnings: ['Write your own purpose and objectives, then review the imported bylaws, chambers, and voting rules.'],
            counts: [{ kind: 'bylaw', count: 1 }, { kind: 'chamber', count: payload.chambers.length }, { kind: 'voting_rule', count: 1 }],
            sampleRecords: file.records.slice(0, 25).map(row => ({ kind: row.props.kind, id: row.props.id, title: part(row, 'title') ?? row.props.kind })),
          };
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
    async receipt(proof: FoundingProof, id: string) {
      const row = await stageRecord(pool, proof, id);
      if (!row.receipt) throw unavailableRecord();
      return row.receipt;
    },
    commit(proof: FoundingProof, id: string, key: string, input: TemplateCommit) {
      return commitIntent<Receipt>(pool, { workspaceId: workspace, actorId: founderActor(proof), targetId: id,
        operationId: 'commitKnowledgeXmlImport', idempotencyKey: key, normalizedInput: input }, {
        async authorize(db) {
          if (!sameOwner(await readFoundingRecord(db, workspace, true), proof)) throw unavailableRecord();
        },
        async execute(db): Promise<Receipt> {
          const row = await stageRecord(db, proof, id);
          if (input.action !== 'start_from_template' || input.fileSha256 !== row.file_sha256
            || input.expectedSetupRevision !== row.review.setupRevision) throw invalid();
          if (row.receipt) return row.receipt;
          const record = await readFoundingRecord(db, workspace);
          fromFreshClaim(record, proof, input.expectedSetupRevision);
          if (!row.payload) throw unavailableRecord();
          await seedTemplate(db, workspace, record, proof, row.payload);
          const receipt: Receipt = { importId: id, profile: 'template', fileSha256: row.file_sha256, completedAt: new Date().toISOString(),
            workspaceId: workspace, continuationPath: sitePath('founding-setup') + '?step=purpose-objectives', integrationDeliveryPaused: true };
          await db.query('UPDATE knowledge_xml_imports SET receipt=$2,payload=NULL WHERE id=$1', [id, receipt]);
          return receipt;
        },
      });
    },
  };
}
