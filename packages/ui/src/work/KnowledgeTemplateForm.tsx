import { useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';
import type { TemplateInput } from '../../../knowledge/src/xml/template-graph.ts';

type Edition = { title: string; versionId: string };
type Chamber = { id: string; name: string };
type Clause = { id: string; title: string; markdown: string };
type Created = { templateId: string };
export function KnowledgeTemplateForm({ csrf, endpoint, root, bylaws, policies, chambers, draft, revision, clauses }: {
  csrf: string; endpoint: string; root: string; bylaws: Edition[]; policies: Edition[]; chambers: Chamber[];
  draft?: TemplateInput; revision?: number; clauses: Clause[];
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [names, setNames] = useState(new Map(draft?.chamberNames?.map(({ chamberId, name }) => [chamberId, name])));
  const [clause, setClause] = useState(clauses[0]?.id ?? '');
  const [replacement, setReplacement] = useState(clauses[0]?.markdown ?? '');
  const [substitutions, setSubstitutions] = useState(draft?.substitutions ?? []);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const chamberIds = values.getAll('chamber').map(String);
    const current = clauses.find(item => item.id === clause);
    const edits = current && replacement.trim() && replacement !== current.markdown
      ? [...substitutions.filter(item => item.sectionId !== clause), { sectionId: clause, markdown: replacement }]
      : substitutions;
    const input: TemplateInput = {
      title: String(values.get('title')), sourceBylawVersionId: String(values.get('bylaws')),
      sourceVotingPolicyVersionId: String(values.get('rules')), chamberIds,
      chamberNames: [...names].filter(([id, name]) => chamberIds.includes(id) && name.trim()).map(([chamberId, name]) => ({ chamberId, name })),
      guidanceMarkdown: String(values.get('guidance')), substitutions: edits,
    };
    void submit<Created>(endpoint, revision === undefined ? input : { ...input, expectedRevision: revision },
      result => window.location.assign(root + '?' + new URLSearchParams({ view: 'template', template: result.templateId })),
      revision === undefined ? 'POST' : 'PUT');
  }

  return <form onSubmit={save} className="export-form">
    {error && <p role="alert">{error}</p>}
    <label className="setup-field">Template name<input name="title" required defaultValue={draft?.title} /></label>
    <label className="setup-field">Bylaws<select name="bylaws" required defaultValue={draft?.sourceBylawVersionId}>
      {bylaws.map(edition => <option value={edition.versionId} key={edition.versionId}>{edition.title}</option>)}
    </select></label>
    <label className="setup-field">Voting policy<select name="rules" required defaultValue={draft?.sourceVotingPolicyVersionId}>
      {policies.map(edition => <option value={edition.versionId} key={edition.versionId}>{edition.title}</option>)}
    </select></label>
    <fieldset><legend>Chambers</legend>
      {chambers.map(chamber => <div key={chamber.id}>
        <label className="export-choice"><input name="chamber" type="checkbox" value={chamber.id}
          defaultChecked={draft ? draft.chamberIds.includes(chamber.id) : true} />{chamber.name}</label>
        {draft && <label className="setup-field">Portable name for {chamber.name}<input value={names.get(chamber.id) ?? ''}
          onChange={event => setNames(new Map(names).set(chamber.id, event.target.value))} /></label>}
      </div>)}
    </fieldset>
    {draft && clauses.length > 0 && <details>
      <summary>Replace specific bylaw wording</summary>
      <label className="setup-field">Clause<select value={clause} onChange={event => {
        const next = event.target.value;
        setClause(next);
        setReplacement(substitutions.find(item => item.sectionId === next)?.markdown
          ?? clauses.find(item => item.id === next)?.markdown ?? '');
      }}>
        {clauses.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <label className="setup-field">Reusable Markdown<textarea value={replacement} onChange={event => setReplacement(event.target.value)} /></label>
      <button type="button" className="secondary-action" disabled={!replacement.trim()} onClick={() => {
        setSubstitutions([...substitutions.filter(item => item.sectionId !== clause), { sectionId: clause, markdown: replacement }]);
      }}>Keep replacement</button>
      <ul>{substitutions.map(item => <li key={item.sectionId}>{clauses.find(candidate => candidate.id === item.sectionId)?.title ?? 'Saved clause'}
        <button type="button" onClick={() => {
          setSubstitutions(substitutions.filter(candidate => candidate !== item));
          if (item.sectionId === clause) setReplacement(clauses.find(candidate => candidate.id === clause)?.markdown ?? '');
        }}>Remove replacement</button>
      </li>)}</ul>
    </details>}
    <label className="setup-field">Template guidance<textarea name="guidance" defaultValue={draft?.guidanceMarkdown} /></label>
    <div className="export-actions"><button className="primary-action" disabled={busy || !bylaws.length || !policies.length || !chambers.length}>
      {draft ? 'Save private revision' : 'Save private template'}</button></div>
  </form>;
}

type Review = { previewId: string; privateSnapshotId: string; revision: number; proposedXmlUrl: string; sha256: string;
  counts: { kind: string; count: number }[] };
export function KnowledgeTemplatePublication({ csrf, stage, endpoint, revision, snapshot, publishedSnapshot }: {
  csrf: string; stage: string; endpoint: string; revision: number; snapshot: string; publishedSnapshot?: string;
}) {
  const [review, setReview] = useState<Review>();
  const [withdrawing, setWithdrawing] = useState(false);
  const { submit, busy, error } = useBrowserOperation(csrf);
  return <div className="template-publication">
    {error && <p role="alert">{error}</p>}
    {review ? <section className="export-panel" aria-label="Confirm publication">
      <h2>Publish this template?</h2>
      <p>Visitors will be able to fetch this exact revision without signing in.</p>
      <code className="xml-address">{review.proposedXmlUrl}</code>
      <dl className="xml-facts">{review.counts.map(({ kind, count }) => <div key={kind}><dt>{kind.replaceAll('_', ' ')}</dt><dd>{count}</dd></div>)}</dl>
      <details className="xml-checksum"><summary>SHA-256 checksum</summary><code>{review.sha256}</code></details>
      <div className="export-actions">
        <button className="primary-action" disabled={busy} onClick={() => submit(endpoint, { state: 'published', expectedRevision: review.revision,
          snapshotId: review.privateSnapshotId, previewId: review.previewId, sha256: review.sha256 }, () => window.location.reload(), 'PUT')}>Publish revision</button>
        <button className="secondary-action" onClick={() => setReview(undefined)}>Return to private preview</button>
      </div>
    </section> : withdrawing && publishedSnapshot ? <section className="export-panel">
      <h2>Withdraw the public template?</h2><p>The public XML link and its earlier public snapshots become unavailable.</p>
      <div className="export-actions">
        <button className="primary-action" disabled={busy} onClick={() => submit(endpoint, { state: 'withdrawn', expectedRevision: revision,
          snapshotId: publishedSnapshot }, () => window.location.reload(), 'PUT')}>Withdraw template</button>
        <button className="secondary-action" onClick={() => setWithdrawing(false)}>Cancel</button>
      </div>
    </section> : <div className="export-actions">
      <button className="secondary-action" disabled={busy} onClick={() => submit(stage, { expectedRevision: revision, snapshotId: snapshot }, setReview)}>Review publication</button>
      {publishedSnapshot && <button className="secondary-action" onClick={() => setWithdrawing(true)}>Review withdrawal</button>}
    </div>}
  </div>;
}
