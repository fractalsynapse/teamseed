import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PublicationCandidate, PublicationListEntry, PublicationPreview, PublicationWithdrawalReceipt, PublishedRecord } from '../../../publication/src/editions.ts';
import { publicEditionLabel, publicTypeLabel } from '../public/public-record-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { CopyText } from './CopyCitation.tsx';
import { membershipTime } from './membership-labels.ts';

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

export function PublishedConfirmation({ record, origin }: { record: PublishedRecord; origin: string }) {
  const { edition } = record;
  const number = publicEditionLabel(edition.editionNumber);
  return <section className="preview-status ready" aria-label="Publication confirmed">
    <div><h2 role="status">{number ?? 'Edition'} published.</h2>
      <p>Published <time dateTime={edition.publishedAt}>{membershipTime(edition.publishedAt)}</time> · Visitors can cite the exact edition.</p></div>
    <div className="publication-actions">
      <a className="primary-action" href={edition.editionPath}>Open public edition</a>
      <CopyText text={new URL(edition.editionPath, origin).href} label="Copy public link" confirmation="Public link copied." className="copy-citation" />
    </div>
  </section>;
}

type ReviewedSource = { label: string; path: string | null; address: string };

export function PreviewRecovery({ title, message, fresh, source, blocker, expiresAt, announce }: {
  title: string; message: string; fresh: string; source: ReviewedSource; blocker: string; expiresAt?: string; announce?: boolean;
}) {
  return <>
    <section className="preview-status waiting" aria-label={title}>
      <div><h2>{title}</h2><p role={announce ? 'alert' : undefined}>{message}</p></div>
      <a className="primary-action" href={fresh}>Create fresh preview</a>
    </section>
    <section className="publication-review" aria-label="Preview source">
      <h2>Preview source</h2>
      <dl className="publication-facts">
        <div><dt>Source</dt><dd>{source.path ? <a href={source.path}>{source.label}</a> : source.label}</dd></div>
        <div><dt>Audience</dt><dd>Public</dd></div>
        <div><dt>Blocker</dt><dd>{blocker}</dd>{expiresAt && <dd><time dateTime={expiresAt}>{membershipTime(expiresAt)}</time></dd>}</div>
        <div><dt>Reviewed address</dt><dd><code>{source.address}</code></dd></div>
      </dl>
    </section>
  </>;
}

export function PublishConfirmation({ csrf, endpoint, digest, fresh, renewed, reviewedSource, expiresAt, children }: {
  csrf: string; endpoint: string; digest: string; fresh: string;
  renewed?: boolean; reviewedSource: ReviewedSource; expiresAt: string; children?: ReactNode;
}) {
  const request = useBrowserOperation(csrf);
  if (request.failureStatus === 409) {
    const reason = request.failureDetails?.publicationReviewReason;
    const expired = reason === 'preview_expired';
    const changed = reason === 'projection_changed';
    const next = new URL(fresh, window.location.origin);
    if (changed) next.searchParams.set('review', 'projection');
    return <PreviewRecovery title={expired ? 'This preview expired' : changed ? 'Public content changed since review' : 'Review a fresh preview'}
      message={request.error} fresh={next.pathname + next.search} source={reviewedSource}
      blocker={expired ? 'Preview deadline passed' : changed ? 'The reviewed projection is no longer current' : 'Fresh review required'}
      expiresAt={expired ? expiresAt : undefined} announce />;
  }
  return <>
    <section className="preview-status ready" aria-label="Ready to publish">
      <div><h2>{renewed ? 'Fresh preview ready' : 'Ready to publish'}</h2><p>Review the exact text, public address, and related links before publishing.</p></div>
      <form className="publication-form" onSubmit={(event) => {
        event.preventDefault();
        void request.submit<PublishedRecord>(endpoint, { digest }, () => window.location.reload());
      }}>
        <button type="submit" className="primary-action" disabled={request.busy}>Publish edition</button>
        {request.error && <p role="alert">{request.error}</p>}
      </form>
    </section>
    {children}
  </>;
}

export function PublicationEdition({ record, csrf, endpoint, showEditionTitle }: {
  record: PublicationListEntry; csrf: string; endpoint?: string; showEditionTitle?: boolean;
}) {
  const request = useBrowserOperation(csrf);
  const [reason, setReason] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const reviewTrigger = useRef<HTMLButtonElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (reviewing) reasonInput.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      reviewTrigger.current?.focus();
    }
  }, [reviewing]);
  const { edition, state, withdrawnAt } = record;
  const addressing = record.publicSeriesState === 'current';
  const published = state === 'published';
  const number = publicEditionLabel(edition.editionNumber);
  const title = [edition.title, number].filter(Boolean).join(' · ');
  const rowTitle = showEditionTitle ? title : edition.title;
  const date = membershipTime(edition.publishedAt);
  if (reviewing && published && endpoint) return <div className="withdraw-review">
    <p className="withdraw-subtitle">{title}</p>
    <section className="publication-review" aria-label="Review withdrawal">
      <h2>Withdraw {title}?</h2><p>Published <time dateTime={edition.publishedAt}>{date}</time></p>
      <form className="publication-form" onSubmit={(event) => {
        event.preventDefault();
        void request.submit<PublicationWithdrawalReceipt>(endpoint, { versionId: edition.versionId, reason }, (receipt) => {
          const list = new URL(window.location.href);
          list.searchParams.set('withdrawn', receipt.id);
          window.location.assign(list);
        });
      }}>
        <label>Reason for withdrawal <textarea ref={reasonInput} rows={4} required maxLength={8000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <div className="publication-actions">
          <button type="submit" className="withdraw-action" disabled={request.busy || !reason.trim()}>Confirm withdrawal</button>
          <button className="publication-link" type="button" disabled={request.busy} onClick={() => {
            restoreFocus.current = true;
            setReviewing(false);
            setReason('');
          }}>Keep edition published</button>
        </div>
        {request.error && <p role="alert">{request.error}</p>}
      </form>
    </section>
    <section className="publication-review" aria-label="Effect on access">
      <h2>Effect on access</h2>
      <dl className="publication-facts">
        <div><dt>Exact public link</dt><dd>Becomes unavailable</dd><dd><code>{edition.editionPath}</code></dd></div>
        <div><dt>Current book address</dt><dd>{addressing ? 'Becomes unavailable' : 'Unaffected by this withdrawal'}</dd></div>
        <div><dt>Public library and new exports</dt><dd>Exclude this edition</dd></div>
        <div><dt>Earlier published editions</dt><dd>Available by their exact links</dd></div>
      </dl>
    </section>
  </div>;
  return <>
    <div className="publication-edition">
      <div>
        <h3>{published ? <a href={edition.editionPath}>{rowTitle}</a> : rowTitle}</h3>
        <p>{!showEditionTitle && <>{publicTypeLabel(edition.documentType)}{number && ` · ${number}`} · </>}{withdrawnAt
          ? <>Withdrawn <time dateTime={withdrawnAt}>{membershipTime(withdrawnAt)}</time></>
          : <>Published <time dateTime={edition.publishedAt}>{date}</time></>}</p>
      </div>
      <span className="publication-badge" data-state={record.publicSeriesState}>{published ? addressing ? 'Current public edition' : 'Earlier public edition' : 'Withdrawn'}</span>
    </div>
    {published && endpoint && <button className="publication-link" ref={reviewTrigger} type="button" onClick={() => setReviewing(true)}>Withdraw edition</button>}
  </>;
}
