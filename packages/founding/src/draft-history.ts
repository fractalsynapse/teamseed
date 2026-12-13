import { randomUUID } from 'node:crypto';
import { sitePath } from '../../contracts/src/site.ts';
import { listCursor } from '../../knowledge/src/cursors.ts';
import { digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import type { VotingRules } from '../../contracts/src/voting-rules.ts';
import { draftKinds, type DraftEdit, type DraftKind, type DraftSummary, type FoundingDocument, type Ratifications, type Snapshot, type Suggestion } from './draft-model.ts';
import type { FoundingDraft, FoundingRecord, RatifiedDocument, SaveSetupInput } from './model.ts';
import { draftValidation, indexDraftSections } from './draft-sections.ts';
import { requireClaim, type FoundingDb } from './records.ts';
import type { FoundingProof } from './proof.ts';
import type { Pool } from 'pg';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { asBook } from './book-records.ts';
import type { BookSection } from './redesign-model.ts';

type DraftRow = { snapshot: Snapshot };
const maxDraftNumber = 2_147_483_647;
export const draftPath = (kind: DraftKind, draft: string) =>
  sitePath('founding-setup') + '?' + new URLSearchParams({ step: kind === 'bylaws' ? 'bylaws' : 'voting-policy', document: kind, view: 'read', draft });

export async function exactDraft(db: FoundingDb, workspace: string, kind: DraftKind, id: string) {
  const { rows: [row] } = await db.query<DraftRow>(`SELECT snapshot FROM founding_document_drafts WHERE workspace_id=$1 AND kind=$2 AND id=$3`, [workspace, kind, id]);
  if (!row) throw unavailableRecord();
  return row.snapshot;
}

export async function draftHistory(db: FoundingDb, workspace: string, record: FoundingRecord, kind: DraftKind, limit: number, cursor?: string) {
  const currentDraftId = record.document_drafts[kind];
  const { rows: [key] } = await db.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id=$1', [workspace]);
  if (!key) throw new OperationProblem(503, 'unavailable', 'Draft history is unavailable.');
  const codec = listCursor<{ upper: number; before: number }>(key.signing_key, JSON.stringify(['founding', workspace, record.issuer, record.subject, kind, limit]));
  const { upper, before } = cursor ? codec.decode(cursor) : { upper: maxDraftNumber, before: maxDraftNumber + 1 };
  const { rows } = await db.query<{ draft: DraftSummary }>(`SELECT snapshot->'draft' AS draft FROM founding_document_drafts
    WHERE workspace_id=$1 AND kind=$2 AND draft_number <= $3::bigint AND draft_number < $4::bigint
    ORDER BY draft_number DESC LIMIT $5`, [workspace, kind, upper, before, limit + 1]);
  const items = rows.slice(0, limit).map(row => row.draft);
  const nextCursor = rows.length > limit ? codec.encode({ upper: cursor ? upper : items[0].draftNumber, before: items.at(-1)!.draftNumber }) : null;
  return { currentDraftId, items, nextCursor };
}

export function documentText(document: FoundingDocument): FoundingDocument {
  const { title, summary, bodyMarkdown } = document;
  return { title, summary, bodyMarkdown };
}

export async function readDraftOwner(pool: Pool, workspace: string, proof: FoundingProof | null, completedParticipant?: string | null) {
  const options = { allowCompleted: completedParticipant !== undefined, completedParticipant: completedParticipant ?? undefined };
  const record = await requireClaim(pool, workspace, proof, options);
  if (proof && record.state === 'claimed' && draftKinds.some(kind => wording(record.draft, kind) && !record.document_drafts[kind])) {
    return inTransaction(pool, async tx => migrateLegacyDraft(tx, workspace,
      await requireClaim(tx, workspace, proof, { ...options, lock: true }), proof.display_name));
  }
  return record;
}

async function saveSnapshot(db: FoundingDb, workspace: string, kind: DraftKind, content: FoundingDocument, rules: VotingRules | undefined,
  previous: Snapshot | undefined, edit: DraftEdit | undefined, savedBy: string, exactSections?: BookSection[]): Promise<string> {
  if (previous && edit?.firstDraftNumber !== undefined) throw draftValidation('An imported number applies only to the first draft.');
  if (previous && !exactSections && !edit?.sectionBindings?.length &&
    digestJson([documentText(previous.document), previous.votingRules ?? null]) === digestJson([content, rules ?? null])) return previous.draft.id;
  const sections = exactSections ?? indexDraftSections(content.bodyMarkdown, previous?.document.sections, edit?.sectionBindings);
  const priorDocument = previous && exactSections ? { ...documentText(previous.document), sections: asBook(previous.document).sections } : previous?.document;
  if (previous && digestJson([priorDocument ?? null, previous.votingRules ?? null]) === digestJson([{ ...content, sections }, rules ?? null])) {
    return previous.draft.id;
  }
  const id = 'founding_draft_' + randomUUID();
  const draftNumber = previous ? previous.draft.draftNumber + 1 : edit?.firstDraftNumber ?? 1;
  if (draftNumber > maxDraftNumber) throw draftValidation('No additional draft numbers are available.');
  const draft: DraftSummary = { id, kind, draftNumber, title: content.title, parentDraftId: previous?.draft.id ?? null,
    savedAt: new Date().toISOString(), savedBy, path: draftPath(kind, id), ...(edit?.note ? { note: edit.note } : {}) };
  if (edit?.sourceSuggestionId) {
    const { rows: [row] } = await db.query<{ suggestion: Suggestion }>('SELECT suggestion FROM founding_draft_suggestions WHERE workspace_id=$1 AND id=$2',
      [workspace, edit.sourceSuggestionId]);
    if (!row?.suggestion.candidates[kind]) throw draftValidation('The source suggestion is unavailable.');
    const { receipt } = row.suggestion;
    draft.sourceSuggestion = { id: receipt.id, agent: receipt.agent, baseDraftId: receipt.baseDrafts[kind], submittedAt: receipt.submittedAt };
  }
  await db.query(`INSERT INTO founding_document_drafts (workspace_id,kind,id,draft_number,parent_draft_id,snapshot)
    VALUES ($1,$2,$3,$4,$5,$6)`, [workspace, kind, id, draftNumber, draft.parentDraftId ?? null, { draft, document: { ...content, sections }, ...(rules && { votingRules: rules }) }]);
  return id;
}

const wording = (draft: FoundingRecord['draft'], kind: DraftKind) => kind === 'bylaws' ? draft.bylaws : draft.policy?.document;
type LegacyDocument = FoundingDocument & { ratifiedOn?: string; ratificationReference?: string };

export async function migrateLegacyDraft(db: FoundingDb, workspace: string, record: FoundingRecord, author: string) {
  if (record.state !== 'claimed' || !draftKinds.some(kind => wording(record.draft, kind) && !record.document_drafts[kind])) return record;
  const input = { draft: record.draft, expectedRevision: record.revision };
  const next = await saveDocumentDrafts(db, workspace, record, input, author);
  for (const kind of draftKinds) {
    const legacy = wording(record.draft, kind) as LegacyDocument | undefined;
    const id = next.documentDrafts[kind];
    if (id && legacy?.ratifiedOn && legacy.ratificationReference) {
      next.ratifications[kind] = { draftId: id, ratifiedOn: legacy.ratifiedOn, ratificationReference: legacy.ratificationReference };
    }
  }
  const draft = record.draft;
  const { rows: [updated] } = await db.query<FoundingRecord>(`UPDATE installation_founding
    SET draft=$2, document_drafts=$3, ratifications=$4 WHERE workspace_id=$1 RETURNING *`,
  [workspace, draft, next.documentDrafts, next.ratifications]);
  return updated;
}

export async function saveDocumentDrafts(db: FoundingDb, workspace: string, record: FoundingRecord,
  input: Omit<SaveSetupInput, 'draft'> & { draft: FoundingRecord['draft'] }, author: string) {
  const documentDrafts = { ...record.document_drafts };
  const ratifications: Ratifications = { ...record.ratifications };
  for (const kind of draftKinds) {
    if (record.redesigned && kind === 'voting_policy') continue;
    const baseId = record.document_drafts[kind];
    const content = wording(input.draft, kind);
    const edit = input.documentEdits?.[kind];
    if (!content && (baseId || edit)) throw draftValidation('Keep each saved founding document in the setup draft.');
    if (content) {
      const previous = baseId ? await exactDraft(db, workspace, kind, baseId) : undefined;
      const text = 'summary' in content ? documentText(content) : { title: content.title, bodyMarkdown: content.bodyMarkdown,
        summary: previous?.document.summary ?? 'Governing bylaws of the cooperative.' };
      documentDrafts[kind] = await saveSnapshot(db, workspace, kind, text,
        kind === 'voting_policy' ? input.draft.policy?.rules : undefined, previous, edit, author, 'sections' in content ? content.sections : undefined);
    }
    if (documentDrafts[kind] !== baseId) delete ratifications[kind];
    const supplied = input.ratifications?.[kind];
    if (supplied === null) delete ratifications[kind];
    if (supplied) {
      if (supplied.draftId !== documentDrafts[kind] || baseId !== documentDrafts[kind] || !supplied.ratificationReference.trim()) {
        throw draftValidation('Record ratification evidence against the exact saved draft.');
      }
      ratifications[kind] = supplied;
    }
  }
  return { documentDrafts, ratifications };
}

export function ratifiedSource(snapshot: Snapshot, ratifications: Ratifications): RatifiedDocument {
  const { id, kind, draftNumber, path } = snapshot.draft;
  const evidence = ratifications[kind];
  if (evidence?.draftId !== id) throw draftValidation('Save ratification evidence for both exact drafts before recording setup.');
  return { ...documentText(snapshot.document), ratifiedOn: evidence.ratifiedOn, ratificationReference: evidence.ratificationReference,
    sourceDraftId: id, sourceDraftNumber: draftNumber, sourceDraftPath: path };
}
