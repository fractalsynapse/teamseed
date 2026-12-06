import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { getArgument, listArgumentRevisions, projectArgument } from '../../../governance/src/argument-records.ts';
import { ArgumentThreads } from './ArgumentThreads.tsx';
import type { PassageSection } from './PassageSelector.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { argumentVisibilityChanged } from './proposal-labels.ts';

type Detail = Awaited<ReturnType<typeof getArgument>>;
type RevisionPage = Awaited<ReturnType<typeof listArgumentRevisions>>;
export type ArgumentEndpoints = { detail: string; upvote: string; revisions: string; comments: string; threadModeration?: string };

export function ArgumentActivity({ argument, initial, endpoints, csrf, returnPath, sections }: {
  argument: ReturnType<typeof projectArgument>; initial?: Detail; endpoints: ArgumentEndpoints; csrf: string; returnPath: string; sections: PassageSection[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const [detail, setDetail] = useState(initial);
  const [failure, setFailure] = useState('');
  const [versions, setVersions] = useState<RevisionPage>();
  const [loadingVersions, setLoadingVersions] = useState(false);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const actions = detail?.actions ?? [];

  useEffect(() => {
    const dialog = root.current?.closest('dialog');
    if (!dialog) return;
    const load = async () => {
      try {
        const response = await fetch(`${endpoints.detail}?${new URLSearchParams({ argumentRevisionId: argument.argumentRevisionId })}`);
        if (!response.ok) throw new Error();
        setDetail(await response.json());
        setFailure('');
      } catch {
        setDetail(undefined);
        setFailure('This argument is unavailable.');
      }
    };
    if (dialog.open && !initial) void load();
    const onOpen = () => { void load(); };
    dialog.addEventListener('teamseed:open-argument', onOpen);
    dialog.addEventListener(argumentVisibilityChanged, onOpen);
    return () => {
      dialog.removeEventListener('teamseed:open-argument', onOpen);
      dialog.removeEventListener(argumentVisibilityChanged, onOpen);
    };
  }, [argument.argumentRevisionId, endpoints.detail, initial]);

  function revisionLink(item: Pick<typeof argument, 'id' | 'argumentRevisionId'>) {
    return `${returnPath}&${new URLSearchParams({ argumentId: item.id, argumentRevisionId: item.argumentRevisionId })}`;
  }

  function vote() {
    if (!detail) return;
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
    const values = new FormData(event.currentTarget);
    void submit<ReturnType<typeof projectArgument>>(endpoints.detail, { expectedArgumentRevisionId: argument.argumentRevisionId,
      title: values.get('title'), bodyMarkdown: values.get('body'), evidence: detail?.argument.evidence ?? [] }, (result) => window.location.assign(revisionLink(result)));
  }

  const count = detail?.argument.upvoteCount ?? argument.upvoteCount;
  return <div ref={root} className="argument-activity">
    {actions.includes('setArgumentUpvote') ? <button className="secondary-action" type="button" onClick={vote} disabled={busy}
      aria-pressed={detail?.upvoted}>{detail?.upvoted ? 'Remove upvote' : 'Upvote'} · {count}</button>
      : <p>{count} {count === 1 ? 'upvote' : 'upvotes'}</p>}
    <details onToggle={(event) => { if (event.currentTarget.open && !versions && !loadingVersions) void listVersions(); }}>
      <summary>Argument revisions</summary>
      {loadingVersions && <p role="status">Loading revisions…</p>}
      {versions && <ol>{versions.items.map((item) => <li key={item.argumentRevisionId}>
        {item.argumentRevisionId === argument.argumentRevisionId ? <span>Revision {item.revision} · Reading now</span>
          : <a href={revisionLink(item)}>Read revision {item.revision}</a>}
      </li>)}</ol>}
      {versions?.nextCursor && <button type="button" disabled={loadingVersions} onClick={() => void listVersions(versions.nextCursor!)}>More revisions</button>}
    </details>
    {actions.includes('reviseArgument') && <details>
      <summary>Revise argument</summary>
      <form className="record-command" onSubmit={revise}>
        <label>Argument title<input name="title" defaultValue={argument.title} required maxLength={240} /></label>
        <label>Your revised argument<textarea name="body" defaultValue={argument.bodyMarkdown} rows={8} required maxLength={262144} /></label>
        <button className="primary-action" type="submit" disabled={busy}>Publish argument revision</button>
      </form>
    </details>}
    {(failure || error) && <p role="alert">{failure || error}</p>}
    <ArgumentThreads argument={argument} sections={sections} csrf={csrf} endpoint={endpoints.comments} moderationPath={endpoints.threadModeration}
      canPost={actions.includes('postArgumentComment')} />
  </div>;
}
