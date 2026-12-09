import type { Pool, PoolClient } from 'pg';
import { createBrowserSessions } from '../../access/src/browser-sessions.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { validateVotingRules } from '../../contracts/src/voting-rules.ts';
import { normalizeOrganizationName } from '../../runtime/src/installation.ts';
import { commitIntent, digestJson } from '../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { activateFoundingDraft } from './activate.ts';
import { nextStep, type CompleteDraft, type FoundingDocument, type FoundingDraft, type FoundingRecord, type SetupEditing, type SetupState } from './model.ts';
import { setupDigest, type FoundingProof } from './proof.ts';

const setupPath = () => sitePath('founding-setup');
const signInPath = () => `${sitePath('sign-in')}?${new URLSearchParams({ provider: 'teamseed', continue: setupPath() })}`;
const validation = (message: string) => new OperationProblem(422, 'invalid_input', message);
const conflict = () => new OperationProblem(409, 'transition_conflict', 'This setup claim is unavailable.');
const forbidden = () => new OperationProblem(403, 'not_authorized', 'This setup claim is unavailable.');

function sameOwner(record: FoundingRecord, proof: FoundingProof | null) {
  return Boolean(proof && record.issuer === proof.issuer && record.subject === proof.subject);
}

function accountLabel(proof: FoundingProof) {
  const label = `${proof.display_name} · ${proof.email}`;
  return [...label].length <= 240 ? label : proof.display_name;
}

async function readRecord(db: Pick<Pool, 'query'>, workspaceId: string, lock = false) {
  const { rows: [record] } = await db.query<FoundingRecord>(`SELECT * FROM installation_founding WHERE workspace_id = $1${lock ? ' FOR UPDATE' : ''}`, [workspaceId]);
  if (!record) throw new OperationProblem(503, 'unavailable', 'The installation setup is temporarily unavailable.');
  return record;
}

function savedDraft(record: FoundingRecord): Omit<SetupEditing, 'accountLabel' | 'csrfToken'> {
  return { state: 'editing', revision: record.revision, savedAt: record.saved_at.toISOString(), nextStep: nextStep(record.draft), draft: record.draft };
}

function editor(draft: ReturnType<typeof savedDraft>, proof: FoundingProof): SetupEditing {
  return { ...draft, accountLabel: accountLabel(proof), csrfToken: proof.csrfToken };
}

export async function installationSetupState(db: Pool, workspaceId: string, proof: FoundingProof | null, participantId?: string): Promise<SetupState> {
  const record = await readRecord(db, workspaceId);
  if (record.state === 'completed' && record.receipt && (sameOwner(record, proof) || participantId === record.receipt.recordedById)) {
    return { state: 'completed', receipt: record.receipt };
  }
  if (record.state === 'legacy' || record.state === 'completed') return { state: 'configured', workspacePath: sitePath('workspace') };
  if (!proof) return { state: 'sign_in', signInPath: signInPath() };
  if (record.state === 'unclaimed') return { state: 'claim', accountLabel: accountLabel(proof), csrfToken: proof.csrfToken };
  return sameOwner(record, proof) ? editor(savedDraft(record), proof) : { state: 'unavailable', signInPath: signInPath() };
}

function intent(workspaceId: string, proof: FoundingProof, operationId: string, idempotencyKey: string) {
  return { workspaceId, actorId: digestJson([proof.issuer, proof.subject]), targetId: workspaceId, operationId, idempotencyKey };
}

function checkRevision(record: FoundingRecord, revision: number) {
  if (record.revision !== revision) {
    throw new OperationProblem(409, 'version_conflict', 'A newer setup draft was saved.', { currentRevision: record.revision });
  }
}

export async function claimInstallation(db: Pool, workspaceId: string, proof: FoundingProof, credential: string, key: string) {
  const credentialDigest = setupDigest(credential);
  const result = await commitIntent(db, { ...intent(workspaceId, proof, 'claimInstallationSetup', key),
    normalizedInput: { credentialDigest } }, {
    async authorize(tx) {
      const row = await readRecord(tx, workspaceId, true);
      if (row.state !== 'unclaimed' && (row.state !== 'claimed' || !sameOwner(row, proof))) throw conflict();
    },
    async execute(tx) {
      const { rows: [record] } = await tx.query<FoundingRecord>(`UPDATE installation_founding SET state = 'claimed', issuer = $2, subject = $3,
        credential_digest = NULL, credential_expires_at = NULL, saved_at = clock_timestamp()
        WHERE workspace_id = $1 AND state = 'unclaimed' AND credential_digest = $4 AND credential_expires_at > clock_timestamp() RETURNING *`,
      [workspaceId, proof.issuer, proof.subject, credentialDigest]);
      if (!record) throw validation('The setup credential is unavailable. Ask your installation operator for a fresh credential.');
      return savedDraft(record);
    },
  });
  return editor(result, proof);
}

function normalizeDocument(document: FoundingDocument) {
  const title = normalizeOrganizationName(document.title);
  if (!title || !document.summary.trim() || !document.bodyMarkdown.trim() || !document.ratificationReference.trim()) {
    throw validation('Enter the wording, summary, and ratification reference for each founding document.');
  }
  return { ...document, title };
}

function normalizeDraft(draft: FoundingDraft): FoundingDraft {
  const organizationName = draft.organizationName === undefined ? undefined : normalizeOrganizationName(draft.organizationName);
  if (organizationName === null) throw validation('Enter a cooperative name on one line.');
  const chambers = draft.chambers.map(chamber => {
    const name = normalizeOrganizationName(chamber.name);
    if (!name) throw validation('Enter each chamber name on one line.');
    return { ...chamber, name };
  });
  const keys = new Set(chambers.map(chamber => chamber.class));
  if (keys.size !== chambers.length) throw validation('Choose a distinct key for each chamber.');
  if (draft.policy) {
    validateVotingRules(draft.policy.rules);
    if (draft.policy.rules.chambers.some(chamber => !keys.has(chamber.class))) throw validation('Use only chambers in the founding registry.');
  }
  return { chambers, ...(organizationName ? { organizationName } : {}),
    ...(draft.bylaws ? { bylaws: normalizeDocument(draft.bylaws) } : {}),
    ...(draft.policy ? { policy: { document: normalizeDocument(draft.policy.document), rules: draft.policy.rules } } : {}) };
}

export async function saveInstallationDraft(db: Pool, workspaceId: string, proof: FoundingProof, draft: FoundingDraft, revision: number, key: string) {
  const normalized = normalizeDraft(draft);
  const result = await commitIntent(db, { ...intent(workspaceId, proof, 'saveInstallationSetup', key),
    normalizedInput: { draft: normalized, revision } }, {
    async authorize(tx) {
      const record = await readRecord(tx, workspaceId, true);
      if (!sameOwner(record, proof) || record.state !== 'claimed') throw forbidden();
    },
    async execute(tx) {
      checkRevision(await readRecord(tx, workspaceId), revision);
      const { rows: [record] } = await tx.query<FoundingRecord>(`UPDATE installation_founding SET draft = $2,
        revision = revision + 1, saved_at = clock_timestamp() WHERE workspace_id = $1 RETURNING *`, [workspaceId, normalized]);
      return savedDraft(record);
    },
  });
  return editor(result, proof);
}

export async function completeInstallation(db: Pool, workspaceId: string, proof: FoundingProof, revision: number, key: string,
  sessionParticipantId?: string) {
  const receipt = await commitIntent(db, { ...intent(workspaceId, proof, 'completeInstallationSetup', key), normalizedInput: { revision } }, {
    async authorize(tx) {
      const record = await readRecord(tx, workspaceId, true);
      if (!sameOwner(record, proof)) throw forbidden();
    },
    async execute(tx: PoolClient) {
      const record = await readRecord(tx, workspaceId);
      checkRevision(record, revision);
      if (record.receipt) return record.receipt;
      const draft = normalizeDraft(record.draft);
      if (nextStep(draft) !== 'review') throw validation('Finish all setup steps before recording the founding documents.');
      return activateFoundingDraft(tx, workspaceId, draft as CompleteDraft, proof);
    },
  });
  if (sessionParticipantId === receipt.recordedById) return { receipt };
  const { founder_identity_id: id } = await readRecord(db, workspaceId);
  if (!id) throw conflict();
  return { receipt, session: await createBrowserSessions(db).issue(receipt.recordedById,
    new Date(Date.now() + 8 * 60 * 60 * 1000), { id, logoutHint: proof.logout_hint }) };
}
