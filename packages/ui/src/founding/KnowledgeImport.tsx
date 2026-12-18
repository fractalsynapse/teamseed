import { useEffect, useState, type FormEvent } from 'react';
import type { KnowledgeImportPreview } from '../../../founding/src/template-import.ts';
import type { SetupEditing } from '../../../founding/src/model.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { setupSignInPath } from './setup-controls.tsx';
import { formatArchiveTime } from '@fractalsynapse/treeseed/ui/exports/archive-time';
import './xml-setup.css';

export type KnowledgeImportEndpoints = { stage: string; preview: string; commit: string; receipt: string };
const archiveLabels: Record<string, string> = { governance_books: 'Documents', governance_editions: 'Editions', ballots: 'Ballots' };

function ArchiveFacts({ preview }: { preview: KnowledgeImportPreview }) {
  return <>
    <dl className="setup-facts">
      <div><dt>Source</dt><dd>{preview.sourceName}</dd></div>
      <div><dt>As of</dt><dd><time dateTime={preview.sourceAsOf}>{formatArchiveTime(preview.sourceAsOf)}</time></dd></div>
      {Object.entries(archiveLabels).map(([kind, label]) =>
        <div key={kind}><dt>{label}</dt><dd>{preview.counts.find(item => item.kind === kind)?.count ?? 0}</dd></div>)}
    </dl>
    <details><summary>SHA-256 checksum</summary><code>{preview.fileSha256}</code></details>
  </>;
}
const paths = {
  scratch: ['Start from scratch', 'Define your own purpose, bylaws, chambers, and voting rules.'],
  template: ['Start from template', 'Use editable founding inputs from a cooperative template.'],
  historical: ['Restore Historical knowledge', 'Recover a Teamseed workspace or create an isolated test copy.'],
} as const;
type Choice = keyof typeof paths;

export function KnowledgeImport({ state, endpoints, query }: { state: SetupEditing; endpoints: KnowledgeImportEndpoints; query: string }) {
  const params = new URLSearchParams(query);
  const resumeId = params.get('import');
  const [choice, setChoice] = useState<Choice>(params.get('mode') === 'historical' ? 'historical' : 'scratch');
  const [upload, setUpload] = useState(params.get('view') === 'xml-import');
  const [file, setFile] = useState<File>();
  const [uploadKey, setUploadKey] = useState('');
  const [mode, setMode] = useState<'recovery' | 'test_copy'>('recovery');
  const [administratorId, setAdministratorId] = useState('');
  const [preview, setPreview] = useState<KnowledgeImportPreview>();
  const [readError, setReadError] = useState('');
  const [committingImport, setCommittingImport] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [checkingReceipt, setCheckingReceipt] = useState(false);
  const { submit, busy, error, failureStatus } = useBrowserOperation(state.csrfToken);

  useEffect(() => {
    if (!resumeId) return;
    const controller = new AbortController();
    fetch(endpoints.preview.replace('{importId}', encodeURIComponent(resumeId)), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Revalidate the XML file before continuing.');
        const review = await response.json() as KnowledgeImportPreview;
        setPreview(review);
        setAdministratorId(review.eligibleAdministrators[0]?.participantId ?? '');
      })
      .catch(() => { if (!controller.signal.aborted) setReadError('Revalidate the XML file before continuing.'); });
    return () => controller.abort();
  }, [resumeId, endpoints.preview]);

  function choose(event: FormEvent) {
    event.preventDefault();
    if (choice === 'scratch') return window.location.assign('/setup?step=purpose-objectives');
    window.location.assign('/setup?' + new URLSearchParams({ view: 'xml-import', mode: choice }));
  }
  function validate(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    void submit<KnowledgeImportPreview>(endpoints.stage, file, result => {
      window.history.replaceState(null, '', '/setup?' + new URLSearchParams({ view: 'xml-import', mode: result.profile === 'template' ? 'template' : 'historical', import: result.importId }));
      setPreview(result);
      setAdministratorId(result.eligibleAdministrators[0]?.participantId ?? '');
      setReadError('');
    }, 'POST', uploadKey, { 'Content-Type': 'application/xml', 'Teamseed-Setup-Revision': String(state.revision) });
  }

  function continueImport(continuationPath: string, importId: string, isTemplate: boolean) {
    const next = new URL(continuationPath, window.location.origin);
    if (isTemplate) next.searchParams.set('import', importId);
    window.location.assign(next.href);
  }

  async function resumeReview(importId: string) {
    setCheckingReceipt(true);
    setResumeError('');
    try {
      const response = await fetch(endpoints.receipt.replace('{importId}', encodeURIComponent(importId)));
      if (response.ok) {
        const receipt = await response.json() as { continuationPath: string };
        continueImport(receipt.continuationPath, importId, preview?.profile === 'template');
      } else if (response.status === 404) {
        setResuming(true);
        setCommittingImport(false);
      } else {
        setResumeError(preview?.profile === 'template' ? 'The template import receipt could not be checked. Try again.' : 'The restore receipt could not be checked. Try again.');
      }
    } catch {
      setResumeError(preview?.profile === 'template' ? 'The template import receipt could not be checked. Try again.' : 'The restore receipt could not be checked. Try again.');
    } finally {
      setCheckingReceipt(false);
    }
  }

  const historical = preview?.profile === 'historical_knowledge';
  const template = preview?.profile === 'template' || params.get('mode') === 'template';
  const stale = !!readError || (committingImport && failureStatus === 409);
  const interrupted = !resuming && committingImport && Boolean(error) && failureStatus === undefined;
  const invalid = upload && !preview && failureStatus === 422;
  const currentEditionFile = invalid && error.startsWith('Current edition XML is for reading.');
  const uploadPath = '/setup?' + new URLSearchParams({ view: 'xml-import', mode: params.get('mode') ?? (historical ? 'historical' : 'template') });
  const top = stale ? 'Review no longer current' : interrupted ? 'Resume import review' : invalid ? 'This file cannot be imported' : preview ? historical ? 'Review workspace restore' : 'Review template' : upload ? 'Choose a knowledge XML file' : choice === 'historical' ? 'Restore Historical knowledge' : choice === 'template' ? 'Start from template' : 'Set up Teamseed';
  return <>
    <a className="xml-setup-back" href="/setup">‹ Setup</a>
    <h1>{top}</h1>
    <p className="xml-setup-lead">{stale ? 'Setup or the staged file changed after you opened this review.'
      : interrupted ? 'Teamseed found your verified setup session and staged XML.'
      : invalid ? 'Choose a Teamseed template or a Historical knowledge backup.'
      : preview ? historical ? 'Confirm the exact backup, destination mode, and administrator.'
        : 'Confirm the source and the governing inputs to copy into your founding draft.'
      : upload ? 'Review a template or Historical knowledge backup before saving anything.'
        : choice === 'template' ? 'Bring in reusable governing inputs and make them your own.'
        : choice === 'historical' ? 'Recover records or rehearse a recovery in an isolated copy.'
        : 'Choose how to start after verifying your founding account.'}</p>
    {stale ? <div className="xml-setup-columns">
      <div><div className="setup-note attention" role="alert"><strong>Validate the file again</strong>
        <p>Reopen the verified setup session and review the file against the current setup before {template ? 'importing the template' : 'restoring'}.</p></div>
        <div className="setup-actions"><a className="primary-action" href={uploadPath}>Choose file again</a><a className="secondary-action" href="/setup">Return to setup</a></div>
      </div>
    </div> : interrupted && preview ? <div className="xml-setup-columns">
      <section className="setup-panel"><h2>{historical ? 'Historical backup' : preview.sourceName}</h2>
        {historical ? <ArchiveFacts preview={preview} /> : <p>{preview.sourceName}</p>}
        <p>Resume review to see whether {historical ? 'the restore' : 'the template import'} completed. A retry uses the same recorded request.</p>
        {resumeError && <p role="alert">{resumeError}</p>}
        <div className="setup-actions"><button className="primary-action" disabled={checkingReceipt} onClick={() => void resumeReview(preview.importId)}>
          Resume review</button><a className="secondary-action" href="/setup">Return to setup</a></div>
      </section>
    </div> : <>
    {error && !resuming && !invalid && <div role="alert" className="setup-note attention">
      <p>{error || readError}</p>
      {failureStatus === 401 && <a href={setupSignInPath(window.location.pathname + window.location.search)}>Sign in again</a>}
    </div>}
    {!upload ? <div className={'xml-setup-columns' + (choice === 'scratch' ? '' : ' has-side')}>
      <form className="setup-panel" onSubmit={choose}>
      <h2>Start your cooperative</h2>
      <div className="xml-setup-options" role="radiogroup" aria-label="Setup path">
        {(Object.keys(paths) as Choice[]).map(key => <label className="setup-choice" key={key}>
          <input type="radio" name="setup-path" checked={choice === key} onChange={() => setChoice(key)} />
          <span><strong>{paths[key][0]}</strong><span className="setup-lead">{paths[key][1]}</span></span>
        </label>)}
      </div>
      <div className="setup-actions"><button className="primary-action">Continue</button></div>
    </form>
    {choice === 'historical' && <aside className="setup-panel"><h2>Before restoring</h2>
      <p>Use a backup XML from Teamseed. Delivery and external integrations start paused.</p>
    </aside>}
    {choice === 'template' && <aside className="setup-panel template-start-summary"><h2>What you will review</h2>
      <dl className="xml-setup-records">
        <div><dt>Purpose &amp; objectives</dt><dd>Add your cooperative’s purpose and objectives.</dd></div>
        <div><dt>Bylaws, chambers, and voting rules</dt><dd>Review and edit the portable inputs.</dd></div>
      </dl>
    </aside>}
    </div> : preview ? <div className="setup-restore-review">
      <div>
        <section className="setup-panel">
          <h2>{historical ? 'Historical backup' : 'Founding inputs'}</h2>
          {historical ? <ArchiveFacts preview={preview} /> : <dl className="xml-setup-records">
            <div><dt>Bylaws</dt><dd>{preview.sampleRecords.find(record => record.kind === 'bylaw')?.title ?? 'Founding bylaws'}</dd></div>
            <div><dt>Voting rules</dt><dd>Review the imported rules in Voting policy.</dd></div>
            <div><dt>Chambers</dt><dd>{preview.sampleRecords.filter(record => record.kind === 'chamber').map(record => record.title).join(', ')}</dd></div>
          </dl>}
        </section>
        {historical && <section className="setup-panel">
          <h2>Destination</h2>
          <div className="xml-setup-options" role="radiogroup" aria-label="Restore mode">
            <label className="setup-choice"><input type="radio" name="restore-mode" checked={mode === 'recovery'} onChange={() => setMode('recovery')} />
              <span><strong>Recovery</strong><span className="setup-lead">Restore this cooperative in a fresh installation.</span></span></label>
            <label className="setup-choice"><input type="radio" name="restore-mode" checked={mode === 'test_copy'} onChange={() => setMode('test_copy')} />
              <span><strong>Test copy</strong><span className="setup-lead">Restore a copy for experimentation with external delivery paused.</span></span></label>
          </div>
          <label className="setup-field">Administrator to bind<select value={administratorId} onChange={event => setAdministratorId(event.target.value)}>
            {preview.eligibleAdministrators.map(actor => <option value={actor.participantId} key={actor.participantId}>{actor.name} · Workspace administrator</option>)}
          </select></label>
          <p>Your verified founding account will be bound to the selected administrator.</p>
        </section>}
        <div className="setup-actions">
          <button className="primary-action" disabled={busy || (historical && !administratorId)} onClick={() => {
            setCommittingImport(true);
            setResuming(false);
            void submit<{ continuationPath: string; importId: string }>(
            endpoints.commit.replace('{importId}', preview.importId), { fileSha256: preview.fileSha256, expectedSetupRevision: preview.setupRevision,
              ...(historical ? { action: 'restore_workspace', mode, administratorId } : { action: 'start_from_template' }),
            }, ({ continuationPath, importId }) => continueImport(continuationPath, importId, !historical));
          }}>{historical ? 'Restore workspace' : 'Start from template'}</button>
          <a className="secondary-action" href={historical ? '/setup' : uploadPath}>{historical ? 'Cancel' : 'Choose another file'}</a>
        </div>
      </div>
      {historical ? <aside className="setup-panel"><h2>After restore</h2>{preview.warnings.map(warning => <p key={warning}>{warning}</p>)}</aside>
        : <aside className="setup-panel">
          <h2>Template source</h2>
          <dl className="setup-facts">
            <div><dt>Template</dt><dd>{preview.sourceName}</dd></div>
            <div><dt>As of</dt><dd><time dateTime={preview.sourceAsOf}>{formatArchiveTime(preview.sourceAsOf)}</time></dd></div>
          </dl>
          <details><summary>SHA-256 checksum</summary><code>{preview.fileSha256}</code></details>
          {preview.warnings.map(warning => <p key={warning}>{warning}</p>)}
        </aside>}
    </div> : <form className="xml-setup-columns" onSubmit={validate}>
      {invalid && <div className="setup-note xml-import-error" role="alert">
        <strong>{currentEditionFile ? 'Current edition XML is for reading' : 'Check the XML file'}</strong>
        <p>{currentEditionFile ? 'This file contains current editions only. Choose a complete backup or a cooperative template.' : error}</p>
      </div>}
      <div className="setup-panel"><h2>XML file</h2>
      <label className="setup-field">Choose file<input required type="file" accept=".xml,application/xml" onChange={event => {
        setFile(event.target.files?.[0]); setUploadKey(crypto.randomUUID());
      }} /></label>
      <p>{invalid ? "Your saved setup inputs are still available." : "Choose the XML downloaded from Teamseed."}</p></div>
      <div className="setup-actions"><button className="primary-action" disabled={busy || !file}>Validate file</button><a className="secondary-action" href="/setup">Back</a></div>
    </form>}
    </>}
  </>;
}
