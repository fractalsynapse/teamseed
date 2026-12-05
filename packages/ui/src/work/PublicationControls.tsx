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

export function PublishConfirmation({ csrf, endpoint, digest }: { csrf: string; endpoint: string; digest: string }) {
  const request = useBrowserOperation(csrf);
  const [receipt, setReceipt] = useState<PublishedRecord>();
  if (receipt) return <section className="publication-form" aria-label="Publication confirmed">
    <p role="status">Edition published.</p><a className="primary-action" href={receipt.edition.editionPath}>Open public edition</a>
    <CopyCitation citation={new URL(receipt.edition.editionPath, window.location.origin).href} />
  </section>;
  return <form className="publication-form" onSubmit={(event) => {
    event.preventDefault();
    void request.submit<PublishedRecord>(endpoint, { digest }, setReceipt);
  }}>
    <button type="submit" className="primary-action" disabled={request.busy}>Publish edition</button>
    {request.error && <p role="alert">{request.error}</p>}
  </form>;
}

export function WithdrawConfirmation({ csrf, endpoint, versionId, affectedPath }: {
  csrf: string; endpoint: string; versionId: string | null; affectedPath: string;
}) {
  const request = useBrowserOperation(csrf);
  const [reason, setReason] = useState('');
  const [withdrawn, setWithdrawn] = useState(false);
  if (withdrawn) return <p role="status">Edition withdrawn.</p>;
  return <details>
    <summary>Withdraw edition</summary>
    <form className="publication-form" onSubmit={(event) => {
      event.preventDefault();
      void request.submit<PublishedRecord>(endpoint, { versionId, reason }, () => setWithdrawn(true));
    }}>
      <p><strong>Exact public address</strong> <code>{affectedPath}</code></p>
      <p>If this is the latest publication, its current address will also become unavailable.</p>
      <label>Reason for withdrawal <textarea rows={3} required maxLength={8000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <button type="submit" className="secondary-action" disabled={request.busy || !reason.trim()}>Confirm withdrawal</button>
      {request.error && <p role="alert">{request.error}</p>}
    </form>
  </details>;
}
