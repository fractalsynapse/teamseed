import { useEffect, useState, type FormEvent } from 'react';
import type { KnowledgeImportPreview } from '../../../founding/src/template-import.ts';
import type { SetupEditing } from '../../../founding/src/model.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { setupSignInPath } from './setup-controls.tsx';

export type KnowledgeImportEndpoints = { stage: string; preview: string; commit: string };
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
      window.history.replaceState(null, '', '/setup?' + new URLSearchParams({ view: 'xml-import', import: result.importId }));
      setPreview(result);
      setAdministratorId(result.eligibleAdministrators[0]?.participantId ?? '');
      setReadError('');
    }, 'POST', uploadKey, { 'Content-Type': 'application/xml', 'Teamseed-Setup-Revision': String(state.revision) });
  }

  const historical = preview?.profile === 'historical_knowledge';
  const top = preview ? historical ? 'Review workspace restore' : 'Review template' : upload ? 'Choose a knowledge XML file' : 'Set up Teamseed';
  return <>
    <h1>{top}</h1>
    {(error || readError) && <div role="alert" className="setup-note attention">
      <p>{error || readError}</p>
      {failureStatus === 401 && <a href={setupSignInPath(window.location.pathname + window.location.search)}>Sign in again</a>}
    </div>}
    {!upload ? <form className="setup-panel" onSubmit={choose}>
      <h2>Start your cooperative</h2>
      <fieldset><legend className="visually-hidden">Setup path</legend>
        {(Object.keys(paths) as Choice[]).map(key => <label className="setup-choice" key={key}>
          <input type="radio" name="setup-path" checked={choice === key} onChange={() => setChoice(key)} />
          <span><strong>{paths[key][0]}</strong><span className="setup-lead">{paths[key][1]}</span></span>
        </label>)}
      </fieldset>
      <button className="primary-action">Continue</button>
    </form> : preview ? <div className="setup-restore-review">
      <div>
        <section className="setup-panel">
          <h2>{historical ? 'Historical backup' : preview.sourceName}</h2>
          {historical && <dl className="setup-facts">
            <div><dt>Source</dt><dd>{preview.sourceName}</dd></div>
            <div><dt>As of</dt><dd><time dateTime={preview.sourceAsOf}>{new Intl.DateTimeFormat('en-US', {
              dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York',
            }).format(new Date(preview.sourceAsOf))} ET</time></dd></div>
          </dl>}
          <dl className="setup-facts">
            {preview.counts.filter(({ kind }) => !historical || ['governance_books', 'governance_editions', 'ballots'].includes(kind))
              .map(({ kind, count }) => <div key={kind}><dt>{kind.replaceAll('_', ' ')}</dt><dd>{count}</dd></div>)}
          </dl>
          <details><summary>SHA-256 checksum</summary><code>{preview.fileSha256}</code></details>
        </section>
        {historical && <section className="setup-panel">
          <h2>Destination</h2>
          <fieldset><legend className="visually-hidden">Restore mode</legend>
            <label className="setup-choice"><input type="radio" name="restore-mode" checked={mode === 'recovery'} onChange={() => setMode('recovery')} />
              <span><strong>Recovery</strong><span className="setup-lead">Restore this cooperative in a fresh installation.</span></span></label>
            <label className="setup-choice"><input type="radio" name="restore-mode" checked={mode === 'test_copy'} onChange={() => setMode('test_copy')} />
              <span><strong>Test copy</strong><span className="setup-lead">Restore a copy for experimentation with external delivery paused.</span></span></label>
          </fieldset>
          <label className="setup-field">Administrator to bind<select value={administratorId} onChange={event => setAdministratorId(event.target.value)}>
            {preview.eligibleAdministrators.map(actor => <option value={actor.participantId} key={actor.participantId}>{actor.name}</option>)}
          </select></label>
          <p>Your verified founding account will be bound to the selected administrator.</p>
        </section>}
        <div className="setup-actions">
          <button className="primary-action" disabled={busy || (historical && !administratorId)} onClick={() => submit<{ continuationPath: string }>(
            endpoints.commit.replace('{importId}', preview.importId), { fileSha256: preview.fileSha256, expectedSetupRevision: preview.setupRevision,
              ...(historical ? { action: 'restore_workspace', mode, administratorId } : { action: 'start_from_template' }),
            }, ({ continuationPath }) => window.location.assign(continuationPath))}>{historical ? 'Restore workspace' : 'Start from template'}</button>
          <a href="/setup">Cancel</a>
        </div>
      </div>
      {historical ? <aside className="setup-panel"><h2>After restore</h2>{preview.warnings.map(warning => <p key={warning}>{warning}</p>)}</aside>
        : <div>{preview.warnings.map(warning => <p key={warning}>{warning}</p>)}</div>}
    </div> : <form className="setup-panel" onSubmit={validate}>
      <h2>XML file</h2>
      <label className="setup-field">Choose file<input required type="file" accept=".xml,application/xml" onChange={event => {
        setFile(event.target.files?.[0]); setUploadKey(crypto.randomUUID());
      }} /></label>
      <div className="setup-actions"><button className="primary-action" disabled={busy || !file}>Validate file</button><a href="/setup">Back</a></div>
    </form>}
  </>;
}
