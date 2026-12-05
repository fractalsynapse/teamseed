import { useState } from 'react';
import type { PublicationCandidate, PublicationPreview, PublishedRecord } from '../../../publication/src/editions.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { CopyCitation } from './CopyCitation.tsx';

type SourceChoice = { source: PublicationCandidate['source']; label: string; slug: string };

export function PublicationSourceForm({ csrf, endpoint, previewLink, choices, pinned }: {
  csrf: string; endpoint: string; previewLink: string; choices: SourceChoice[]; pinned?: boolean;
}) {
  const [selected, setSelected] = useState(pinned ? 0 : -1);
  const [slug, setSlug] = useState(pinned ? choices[0]?.slug ?? '' : '');
  const request = useBrowserOperation(csrf);
  return <form className="publication-form" onSubmit={(event) => {
    event.preventDefault();
    if (selected < 0 || !choices[selected]) return;
    void request.submit<PublicationPreview>(endpoint, { source: choices[selected].source, slug },
      (value) => window.location.assign(previewLink.replace('preview-placeholder', value.id)));
  }}>
    {pinned ? <p>{choices[0]?.label}</p> : <label>Exact source
      <select required value={selected < 0 ? '' : String(selected)} onChange={(event) => {
        const index = event.target.value === '' ? -1 : Number(event.target.value);
        setSelected(index);
        setSlug(choices[index]?.slug ?? '');
      }}>
        <option value="">Select a document or decision</option>
        {choices.map((choice, index) => <option value={index} key={index}>{choice.label}</option>)}
      </select></label>}
    <label>Public address
      <span className="publication-slug"><span>/record/</span><input required value={slug} onChange={(event) => setSlug(event.target.value)}
        pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={96} autoComplete="off" /></span>
    </label>
    <button type="submit" className="primary-action" disabled={request.busy || selected < 0}>Preview public edition</button>
    {request.error && <p role="alert">{request.error}</p>}
  </form>;
}

export function PublishConfirmation({ csrf, endpoint, digest, fresh }: { csrf: string; endpoint: string; digest: string; fresh: string }) {
  const request = useBrowserOperation(csrf);
  const [receipt, setReceipt] = useState<PublishedRecord>();
  if (receipt) return <section className="preview-status ready" aria-label="Publication confirmed">
    <h2 role="status">Edition published.</h2>
    <div className="publication-actions">
      <a className="primary-action" href={receipt.edition.editionPath}>Open public edition</a>
      <CopyCitation citation={new URL(receipt.edition.editionPath, window.location.origin).href} />
    </div>
  </section>;
  if (request.failureStatus === 409) return <section className="preview-status waiting" aria-label="Review a fresh preview">
    <div><h2>Review a fresh preview</h2><p role="alert">{request.error}</p></div>
    <a className="primary-action" href={fresh}>Create fresh preview</a>
  </section>;
  return <section className="preview-status ready" aria-label="Ready to publish">
    <div><h2>Ready to publish</h2><p>Review the exact text, public address, and related links before publishing.</p></div>
    <form className="publication-form" onSubmit={(event) => {
      event.preventDefault();
      void request.submit<PublishedRecord>(endpoint, { digest }, setReceipt);
    }}>
      <button type="submit" className="primary-action" disabled={request.busy}>Publish edition</button>
      {request.error && <p role="alert">{request.error}</p>}
    </form>
  </section>;
}

export function PublicationEdition({ record, csrf, endpoint }: {
  record: PublishedRecord; csrf: string; endpoint?: string;
}) {
  const request = useBrowserOperation(csrf);
  const [reason, setReason] = useState('');
  const [receipt, setReceipt] = useState<PublishedRecord>();
  const { edition, state } = receipt ?? record;
  const published = state === 'published';
  const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(edition.publishedAt));
  return <>
    <div className="publication-edition">
      <div>
        <h3>{published ? <a href={edition.editionPath}>{edition.title}</a> : edition.title}</h3>
        <p>Published <time dateTime={edition.publishedAt}>{date}</time></p>
      </div>
      <span className="publication-badge" data-state={state}>{published ? 'Published' : 'Withdrawn'}</span>
    </div>
    {receipt && <p role="status">Edition withdrawn.</p>}
    {published && endpoint && <details className="withdraw-edition">
      <summary>Withdraw edition</summary>
      <form className="publication-form" onSubmit={(event) => {
        event.preventDefault();
        void request.submit<PublishedRecord>(endpoint, { versionId: edition.versionId, reason }, setReceipt);
      }}>
        <p><strong>Exact public address</strong> <code>{edition.editionPath}</code></p>
        <p>If this is the latest publication, its current address will also become unavailable.</p>
        <label>Reason for withdrawal <textarea rows={3} required maxLength={8000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button type="submit" className="withdraw-action" disabled={request.busy || !reason.trim()}>Confirm withdrawal</button>
        {request.error && <p role="alert">{request.error}</p>}
      </form>
    </details>}
  </>;
}
