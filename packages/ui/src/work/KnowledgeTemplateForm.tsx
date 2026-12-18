import { useState, type FormEvent } from 'react';
import { formatArchiveTime } from '@fractalsynapse/treeseed/ui/exports/archive-time';
import { useBrowserOperation } from './useBrowserOperation.ts';
import type { TemplateInput } from '../../../knowledge/src/xml/template-graph.ts';

type Edition = { title: string; number: number; versionId: string };
type Chamber = { id: string; name: string };
type Clause = { id: string; title: string; markdown: string };
type Created = { templateId: string };
export function KnowledgeTemplateForm({ csrf, endpoint, root, bylaws, policies, chambers, draft, revision, clauses, cancelPath }: {
  csrf: string; endpoint: string; root: string; bylaws: Edition[]; policies: Edition[]; chambers: Chamber[];
  draft?: TemplateInput; revision?: number; clauses: Clause[]; cancelPath: string;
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
      guidanceMarkdown: String(values.get('guidance') ?? ''), substitutions: edits,
    };
    void submit<Created>(endpoint, revision === undefined ? input : { ...input, expectedRevision: revision },
      result => window.location.assign(root + '?' + new URLSearchParams({ view: 'template', template: result.templateId })),
      revision === undefined ? 'POST' : 'PUT');
  }

  const sourceFields = <>
    <label className="setup-field">Bylaws<select name="bylaws" required defaultValue={draft?.sourceBylawVersionId}>
      {bylaws.map(edition => <option value={edition.versionId} key={edition.versionId}>{edition.title} · Edition {edition.number}</option>)}
    </select></label>
    <label className="setup-field">Voting policy<select name="rules" required defaultValue={draft?.sourceVotingPolicyVersionId}>
      {policies.map(edition => <option value={edition.versionId} key={edition.versionId}>{edition.title} · Edition {edition.number}</option>)}
    </select></label>
    <fieldset><legend>Chambers</legend>
      {chambers.map(chamber => <div key={chamber.id}>
        <label className="export-choice"><input name="chamber" type="checkbox" value={chamber.id}
          defaultChecked={draft ? draft.chamberIds.includes(chamber.id) : true} />{chamber.name}</label>
        {draft && <label className="setup-field">Portable name for {chamber.name}<input value={names.get(chamber.id) ?? ''}
          onChange={event => setNames(new Map(names).set(chamber.id, event.target.value))} /></label>}
      </div>)}
    </fieldset>
  </>;
  return <form onSubmit={save} className="export-form">
    {error && <p role="alert">{error}</p>}
    <label className="setup-field">Template name<input name="title" required defaultValue={draft?.title} /></label>
    {draft ? <details><summary>Source records and chamber names</summary>
      {sourceFields}
    </details> : sourceFields}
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
    <details><summary>Template guidance</summary><label className="setup-field">Guidance for the new cooperative<textarea name="guidance" defaultValue={draft?.guidanceMarkdown} /></label></details>
    <div className="export-actions"><button className="primary-action" disabled={busy || !bylaws.length || !policies.length || !chambers.length}>
      {draft ? 'Save private revision' : 'Save private template'}</button>
      <a className="secondary-action" href={cancelPath}>Cancel</a></div>
  </form>;
}

type Review = { previewId: string; privateSnapshotId: string; revision: number; proposedXmlUrl: string; sha256: string;
  counts: { kind: string; count: number }[] };
export function KnowledgeTemplatePublication({ csrf, stage, endpoint, revision, snapshot, asOf, publishedSnapshot }: {
  csrf: string; stage: string; endpoint: string; revision: number; snapshot: string; asOf: string; publishedSnapshot?: string;
}) {
  const [review, setReview] = useState<Review>();
  const [withdrawing, setWithdrawing] = useState(false);
  const { submit, busy, error } = useBrowserOperation(csrf);
  return <div className="template-publication">
    {error && <p role="alert">{error}</p>}
    {review ? <div className="export-columns with-side export-publication-review" aria-label="Confirm publication">
      <div className="export-stack">
        <div className="xml-banner xml-banner-warning">
          <strong>Publish Revision {review.revision}?</strong>
          <p>Visitors will be able to fetch this template without signing in.</p>
        </div>
        <section className="export-panel">
          <h2>Public address</h2>
          <code className="xml-address">{review.proposedXmlUrl}</code>
          <div className="export-actions">
            <button className="primary-action" disabled={busy} onClick={() => submit(endpoint, { state: 'published', expectedRevision: review.revision,
              snapshotId: review.privateSnapshotId, previewId: review.previewId, sha256: review.sha256 }, () => window.location.reload(), 'PUT')}>Publish Revision {review.revision}</button>
            <button className="secondary-action" onClick={() => setReview(undefined)}>Return to private preview</button>
          </div>
        </section>
      </div>
      <section className="export-panel">
        <h2>Snapshot</h2>
        <dl className="xml-facts">
          <div><dt>Scope</dt><dd>Cooperative template</dd></div>
          <div><dt>Snapshot</dt><dd>Revision {review.revision}</dd></div>
          <div><dt>Private cutoff</dt><dd><time dateTime={asOf}>{formatArchiveTime(asOf)}</time></dd></div>
          <div><dt>Format</dt><dd>XML</dd></div>
        </dl>
        <div className="xml-totals">
          <h3>Export totals</h3>
          <dl className="xml-facts">{[['bylaw', 'Bylaw books'], ['chamber', 'Chambers'], ['voting_rule', 'Voting rules']].map(([kind, label]) =>
            <div key={kind}><dt>{label}</dt><dd>{review.counts.find(row => row.kind === kind)?.count ?? 0}</dd></div>)}</dl>
        </div>
        <details className="xml-checksum"><summary>SHA-256 checksum</summary><code>{review.sha256}</code></details>
      </section>
    </div> : withdrawing && publishedSnapshot ? <section className="export-panel">
      <h2>Withdraw the public template?</h2><p>The public XML link and its earlier public snapshots become unavailable.</p>
      <div className="export-actions">
        <button className="primary-action" disabled={busy} onClick={() => submit(endpoint, { state: 'withdrawn', expectedRevision: revision,
          snapshotId: publishedSnapshot }, () => window.location.reload(), 'PUT')}>Withdraw template</button>
        <button className="secondary-action" onClick={() => setWithdrawing(false)}>Cancel</button>
      </div>
    </section> : <div className="export-actions">
      {publishedSnapshot ? <button className="secondary-action" onClick={() => setWithdrawing(true)}>Review withdrawal</button>
        : <button className="secondary-action" disabled={busy} onClick={() => submit(stage, { expectedRevision: revision, snapshotId: snapshot }, setReview)}>Review publication</button>}
    </div>}
  </div>;
}
