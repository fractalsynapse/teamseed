import { useEffect, useState, type FormEvent } from 'react';
import type { TemplateImportPreview } from '../../../founding/src/template-import.ts';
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
  const [preview, setPreview] = useState<TemplateImportPreview>();
  const [readError, setReadError] = useState('');
  const { submit, busy, error, failureStatus } = useBrowserOperation(state.csrfToken);

  useEffect(() => {
    if (!resumeId) return;
    const controller = new AbortController();
    fetch(endpoints.preview.replace('{importId}', encodeURIComponent(resumeId)), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Revalidate the XML file before continuing.');
        setPreview(await response.json());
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
    void submit<TemplateImportPreview>(endpoints.stage, file, result => {
      window.history.replaceState(null, '', '/setup?' + new URLSearchParams({ view: 'xml-import', import: result.importId }));
      setPreview(result);
      setReadError('');
    }, 'POST', uploadKey, { 'Content-Type': 'application/xml', 'Teamseed-Setup-Revision': String(state.revision) });
  }

  const top = preview ? 'Review template' : upload ? 'Choose a knowledge XML file' : 'Set up Teamseed';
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
    </form> : preview ? <section className="setup-panel">
      <h2>{preview.sourceName}</h2>
      <dl className="setup-facts">
        {preview.counts.map(({ kind, count }) => <div key={kind}><dt>{kind.replaceAll('_', ' ')}</dt><dd>{count}</dd></div>)}
      </dl>
      {preview.warnings.map(warning => <p key={warning}>{warning}</p>)}
      <details><summary>SHA-256 checksum</summary><code>{preview.fileSha256}</code></details>
      <div className="setup-actions">
        <button className="primary-action" disabled={busy} onClick={() => submit<{ continuationPath: string }>(
          endpoints.commit.replace('{importId}', preview.importId), { action: 'start_from_template', fileSha256: preview.fileSha256,
            expectedSetupRevision: preview.setupRevision }, ({ continuationPath }) => window.location.assign(continuationPath))}>Start from template</button>
        <button type="button" disabled={busy} onClick={() => { setPreview(undefined); setUpload(true); }}>Choose another file</button>
      </div>
    </section> : <form className="setup-panel" onSubmit={validate}>
      <h2>XML file</h2>
      <label className="setup-field">Choose file<input required type="file" accept=".xml,application/xml" onChange={event => {
        setFile(event.target.files?.[0]); setUploadKey(crypto.randomUUID());
      }} /></label>
      <div className="setup-actions"><button className="primary-action" disabled={busy || !file}>Validate file</button><a href="/setup">Back</a></div>
    </form>}
  </>;
}
