import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { listArgumentComments } from '../../../governance/src/argument-comments.ts';
import type { projectArgument } from '../../../governance/src/argument-records.ts';
import { renderBookMarkdown, type PassageAnchor } from '../../../knowledge/src/reader-markdown.ts';
import { expandPath } from '../../../contracts/src/path.ts';
import { classNames, membershipTime } from './membership-labels.ts';
import { PassageSelector, type PassageSection } from './PassageSelector.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Page = Awaited<ReturnType<typeof listArgumentComments>>;
type Comment = Page['items'][number];

export function ArgumentThreads({ argument, endpoint, moderationPath, canPost, sections, csrf }: {
  argument: ReturnType<typeof projectArgument>; endpoint: string; moderationPath?: string; canPost: boolean; sections: PassageSection[]; csrf: string;
}) {
  const root = useRef<HTMLElement>(null);
  const [pages, setPages] = useState<Record<string, Page>>({});
  const [loading, setLoading] = useState('');
  const [failure, setFailure] = useState('');
  const [composer, setComposer] = useState<{ parent?: Comment; anchor?: PassageAnchor }>();
  const [moderation, setModeration] = useState<string>();
  const [notice, setNotice] = useState('');
  const { submit, busy, error } = useBrowserOperation(csrf);
  const argumentRevisionId = argument.argumentRevisionId;

  function load(parentId?: string, cursor?: string) {
    const key = parentId ?? 'root';
    const query = new URLSearchParams({ argumentRevisionId, ...(parentId ? { parentId } : {}), ...(cursor ? { cursor } : {}) });
    setLoading(key);
    setFailure('');
    void (async () => {
      try {
        const response = await fetch(`${endpoint}?${query}`);
        if (!response.ok) throw new Error();
        const page: Page = await response.json();
        setPages((previous) => ({ ...previous, [key]: { items: cursor ? [...(previous[key]?.items ?? []), ...page.items] : page.items,
          nextCursor: page.nextCursor } }));
      } catch { setFailure('This discussion is unavailable.'); }
      finally { setLoading(''); }
    })();
  }

  useEffect(() => {
    const dialog = root.current?.closest('dialog');
    if (!dialog) return;
    const opened = () => load();
    if (dialog.open) opened();
    dialog.addEventListener('teamseed:open-argument', opened);
    return () => dialog.removeEventListener('teamseed:open-argument', opened);
  }, [argumentRevisionId, endpoint]);

  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const parentId = composer?.parent?.id;
    const anchor = composer?.anchor;
    void submit<Comment>(endpoint, { argumentRevisionId, bodyMarkdown: values.get('wording'), parentId, anchor }, () => {
      if (parentId) {
        setPages((previous) => Object.fromEntries(Object.entries(previous).map(([key, page]) => [key,
          { ...page, items: page.items.map((item) => item.id === parentId ? { ...item, replyCount: item.replyCount + 1 } : item) }])));
      }
      setComposer(undefined);
      setNotice(parentId ? 'Reply posted.' : 'Comment posted.');
      load(parentId);
    });
  }

  function changeVisibility(event: FormEvent<HTMLFormElement>, comment: Comment) {
    event.preventDefault();
    if (!moderationPath || !comment.visibility) return;
    const visibility = comment.visibility === 'visible' ? 'restricted' : 'visible';
    const path = expandPath(moderationPath, { proposalId: argument.proposalId, argumentId: argument.id, commentId: comment.id });
    const reason = new FormData(event.currentTarget).get('reason');
    void submit(path, { argumentRevisionId, visibility, expectedVisibility: comment.visibility, reason }, () => {
      setModeration(undefined);
      setNotice(visibility === 'restricted' ? 'Comment thread restricted.' : 'Comment thread restored.');
      load();
    });
  }

  function commentForm() {
    const parent = composer?.parent;
    return <form key={parent?.id ?? 'root'} className="record-command" onSubmit={post}>
      {composer?.anchor && <blockquote>{composer.anchor.quote}<footer>Argument revision {argument.revision}</footer></blockquote>}
      <label>{parent ? `Reply to ${parent.authorLabel ?? parent.authorId}` : 'Your comment'}
        <textarea name="wording" required maxLength={8000} rows={4} autoFocus /></label>
      <div className="command-actions">
        <button type="submit" className="primary-action" disabled={busy}>{parent ? 'Post reply' : 'Post comment'}</button>
        <button type="button" className="secondary-action" onClick={() => setComposer(undefined)}>Cancel</button>
      </div>
    </form>;
  }

  function comments(parentId?: string) {
    const page = pages[parentId ?? 'root'];
    if (!page) return null;
    return <>
      {page.items.length > 0 && <ol aria-label={parentId ? 'Replies' : 'Comment threads'}>{page.items.map((comment) => <li key={comment.id}>
        <article>
          <p><strong>{comment.authorLabel ?? comment.authorId}</strong>{comment.authorClass && ` · ${classNames[comment.authorClass]} member`} · <time dateTime={comment.createdAt}>{membershipTime(comment.createdAt)}</time></p>
          {comment.anchor && <blockquote>{comment.anchor.quote}<footer>Argument revision {argument.revision}</footer></blockquote>}
          <div className="comment-wording" dangerouslySetInnerHTML={{ __html: renderBookMarkdown(comment.bodyMarkdown, `${comment.id}-`).html }} />
          {comment.visibility === 'restricted' && !comment.parentId && <p>Thread restricted</p>}
          {canPost && comment.visibility !== 'restricted' && <button type="button" className="secondary-action" onClick={() => setComposer({ parent: comment })}>Reply</button>}
          {moderationPath && comment.visibility && !comment.parentId && <button type="button" className="secondary-action"
            onClick={() => setModeration(comment.id)}>{comment.visibility === 'visible' ? 'Restrict thread' : 'Restore thread'}</button>}
          {moderation === comment.id && <form className="record-command" onSubmit={(event) => changeVisibility(event, comment)}>
            <label>Reason recorded in Audit<textarea name="reason" required maxLength={8000} rows={3} autoFocus /></label>
            <button className="primary-action" type="submit" disabled={busy}>{comment.visibility === 'visible' ? 'Restrict comment thread' : 'Restore comment thread'}</button>
            <button className="secondary-action" type="button" onClick={() => setModeration(undefined)}>Cancel</button>
          </form>}
          {composer?.parent?.id === comment.id && commentForm()}
          {comment.replyCount > 0 && !pages[comment.id] && <button type="button" className="secondary-action"
            disabled={Boolean(loading)} onClick={() => load(comment.id)}>Read {comment.replyCount} {comment.replyCount === 1 ? 'reply' : 'replies'}</button>}
          {comments(comment.id)}
        </article>
      </li>)}</ol>}
      {page.nextCursor && <button className="secondary-action" type="button" disabled={Boolean(loading)}
        onClick={() => load(parentId, page.nextCursor!)}>{parentId ? 'More replies' : 'More comments'}</button>}
    </>;
  }

  return <section ref={root} className="argument-threads" aria-label={`Discussion on argument revision ${argument.revision}`}>
    <h3>Discussion · revision {argument.revision}</h3>
    {canPost && <>
      <button className="secondary-action" type="button" onClick={() => setComposer({})}>Add a comment</button>
      {sections.length > 0 && <PassageSelector source={{ sourceType: 'argument', sourceId: argument.id, versionId: argumentRevisionId }}
        sections={sections} button="Comment on selection" onChoose={(anchor) => setComposer({ anchor })} />}
    </>}
    {composer && !composer.parent && commentForm()}
    {loading && <p role="status">Loading discussion…</p>}
    {notice && <p role="status">{notice}</p>}
    {(error || failure) && <p role="alert">{error || failure}</p>}
    {pages.root?.items.length === 0 && <p>No comments on this revision.</p>}
    {comments()}
  </section>;
}
