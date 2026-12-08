import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { getArgument, listArgumentRevisions, projectArgument } from '../../../governance/src/argument-records.ts';
import { ArgumentThreads } from './ArgumentThreads.tsx';
import type { PassageSection } from './PassageSelector.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { argumentReaderBylineText, argumentVisibilityChanged, discussionBylineText } from './proposal-labels.ts';

type Detail = Awaited<ReturnType<typeof getArgument>>;
type RevisionPage = Awaited<ReturnType<typeof listArgumentRevisions>>;
export type ArgumentEndpoints = { detail: string; upvote: string; revisions: string; comments: string; threadModeration?: string };

export function ArgumentActivity({ argument, initial, endpoints, csrf, returnPath, sections, otherSide, currentRevisionNumber }: {
  argument: ReturnType<typeof projectArgument>; initial?: Detail; endpoints: ArgumentEndpoints; csrf: string; returnPath: string; sections: PassageSection[];
  otherSide?: { path: string; label: string }; currentRevisionNumber?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const editorId = useId();
  const [detail, setDetail] = useState(initial);
  const [failure, setFailure] = useState('');
  const [versions, setVersions] = useState<RevisionPage>();
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [revisionSlot, setRevisionSlot] = useState<HTMLElement>();
  const [lastSubmission, setLastSubmission] = useState<'vote' | 'revise'>();
  const { submit, busy, error } = useBrowserOperation(csrf);
  const actions = detail?.actions ?? [];

  useEffect(() => {
    const dialog = root.current?.closest('dialog');
    if (!dialog) return;
    const load = async () => {
      try {
        const response = await fetch(`${endpoints.detail}?${new URLSearchParams({ argumentRevisionId: argument.argumentRevisionId })}`);
        if (!response.ok) throw new Error();
        const refreshed: Detail = await response.json();
        const readerByline = dialog.querySelector<HTMLTimeElement>('time[data-argument-byline]');
        const cardByline = dialog.closest('li')?.querySelector(':scope > [data-argument-byline]');
        if (readerByline) {
          readerByline.textContent = argumentReaderBylineText(refreshed.argument);
          readerByline.dateTime = refreshed.argument.revisedAt;
        }
        if (cardByline) cardByline.textContent = discussionBylineText(refreshed.argument);
        setDetail(refreshed);
        setFailure('');
      } catch {
        setDetail(undefined);
        setFailure('This argument is unavailable.');
      }
    };
    const onOpen = () => {
      void load();
      if (argument.revision > 1) void listVersions();
    };
    if (dialog.open) {
      if (!initial) void load();
      if (argument.revision > 1) void listVersions();
    }
    setRevisionSlot(dialog.querySelector<HTMLElement>('[data-argument-previous-revision]') ?? undefined);
    dialog.addEventListener('teamseed:open-argument', onOpen);
    dialog.addEventListener(argumentVisibilityChanged, load);
    return () => {
      dialog.removeEventListener('teamseed:open-argument', onOpen);
      dialog.removeEventListener(argumentVisibilityChanged, load);
    };
  }, [argument.argumentRevisionId, argument.revision, endpoints.detail, endpoints.revisions, initial]);

  function revisionLink(item: Pick<typeof argument, 'id' | 'argumentRevisionId'>) {
    return `${returnPath}&${new URLSearchParams({ argumentId: item.id, argumentRevisionId: item.argumentRevisionId })}`;
  }

  function vote() {
    if (!detail) return;
    setLastSubmission('vote');
    void submit<{ upvoted: boolean; upvoteCount: number }>(endpoints.upvote, { argumentRevisionId: argument.argumentRevisionId, upvoted: !detail.upvoted }, (result) => {
      setDetail({ ...detail, upvoted: result.upvoted, argument: { ...detail.argument, upvoteCount: result.upvoteCount } });
      const count = root.current?.closest('li')?.querySelector('[data-argument-upvotes]');
      if (count) count.textContent = `${result.upvoteCount} ${result.upvoteCount === 1 ? 'upvote' : 'upvotes'}`;
    });
  }

  async function listVersions(cursor?: string) {
    setLoadingVersions(true);
    try {
      const query = new URLSearchParams(cursor ? { cursor } : {});
      const response = await fetch(`${endpoints.revisions}?${query}`);
      if (!response.ok) throw new Error();
      const page: RevisionPage = await response.json();
      setVersions((previous) => ({ items: cursor ? [...(previous?.items ?? []), ...page.items] : page.items, nextCursor: page.nextCursor }));
      setFailure('');
    } catch {
      setFailure('Argument revisions are unavailable.');
    } finally { setLoadingVersions(false); }
  }

  function revise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLastSubmission('revise');
    const values = new FormData(event.currentTarget);
    void submit<ReturnType<typeof projectArgument>>(endpoints.detail, { expectedArgumentRevisionId: argument.argumentRevisionId,
      title: values.get('title'), bodyMarkdown: values.get('body'), evidence: detail?.argument.evidence ?? [] }, (result) => window.location.assign(revisionLink(result)));
  }

  const count = detail?.argument.upvoteCount ?? argument.upvoteCount;
  const hasOtherRevision = argument.revision > 1 || (detail && detail.currentRevisionId !== argument.argumentRevisionId);
  const newestNumber = detail?.currentRevisionId === argument.argumentRevisionId ? argument.revision : currentRevisionNumber;
  const previousRevision = versions?.items.find(({ revision }) => revision === argument.revision - 1);
  return <div ref={root} className="argument-activity">
    {revisionSlot && previousRevision && createPortal(<>
      <strong>Revised</strong> <a href={revisionLink(previousRevision)}>Read revision {previousRevision.revision}</a>
    </>, revisionSlot)}
    <div className="argument-end">
      {actions.includes('setArgumentUpvote') ? <button className="secondary-action argument-upvote" type="button" onClick={vote} disabled={busy}
        aria-label={`${detail?.upvoted ? 'Remove upvote' : 'Upvote'} · ${count}`} aria-pressed={detail?.upvoted}>
        <span aria-hidden="true">↑</span> {detail?.upvoted ? 'Upvoted' : 'Upvote'} <span className="upvote-number">{count}</span>
      </button> : detail?.visibility !== 'restricted' && <p>{count} {count === 1 ? 'upvote' : 'upvotes'}</p>}
      {otherSide && <a href={otherSide.path}>{otherSide.label} <span aria-hidden="true">→</span></a>}
    </div>
    {hasOtherRevision && newestNumber !== 2 && <details onToggle={(event) => { if (event.currentTarget.open && !versions && !loadingVersions) void listVersions(); }}>
      <summary>Argument revisions</summary>
      {loadingVersions && <p role="status">Loading revisions…</p>}
      {versions && <ol>{versions.items.map((item) => <li key={item.argumentRevisionId}>
        {item.argumentRevisionId === argument.argumentRevisionId ? <span>Revision {item.revision} · Reading now</span>
          : <a href={revisionLink(item)}>Read revision {item.revision}</a>}
      </li>)}</ol>}
      {versions?.nextCursor && <button type="button" disabled={loadingVersions} onClick={() => void listVersions(versions.nextCursor!)}>More revisions</button>}
    </details>}
    {(failure || (lastSubmission !== 'revise' && error)) && <p role="alert">{failure || error}</p>}
    <ArgumentThreads argument={detail?.argument ?? argument} sections={sections} csrf={csrf} endpoint={endpoints.comments} moderationPath={endpoints.threadModeration}
      canPost={actions.includes('postArgumentComment')} />
    {actions.includes('reviseArgument') && <details className="argument-revision-editor" onToggle={(event) => {
      if (!event.currentTarget.open) return;
      event.currentTarget.querySelector('form')?.scrollIntoView({ block: 'nearest' });
      event.currentTarget.querySelector('textarea')?.focus({ preventScroll: true });
    }}>
      <summary>Revise your argument</summary>
      <form className="record-command argument-revision-form" onSubmit={revise}>
        <div className="argument-field">
          <label htmlFor={`${editorId}-title`}>Argument title</label>
          <input id={`${editorId}-title`} name="title" defaultValue={argument.title} required maxLength={240} />
        </div>
        <div className="argument-field">
          <label htmlFor={`${editorId}-body`}>Argument text</label>
          <textarea id={`${editorId}-body`} name="body" defaultValue={argument.bodyMarkdown} rows={6} required maxLength={262144} />
        </div>
        <div className="command-actions"><button className="primary-action editorial-button" type="submit" disabled={busy}>Publish revision</button></div>
        {lastSubmission === 'revise' && error && <p role="alert">{error}</p>}
      </form>
    </details>}
  </div>;
}
