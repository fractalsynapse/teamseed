import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { listArgumentComments } from '../../../governance/src/argument-comments.ts';
import type { projectArgument } from '../../../governance/src/argument-records.ts';
import { renderBookMarkdown, type PassageAnchor } from '../../../knowledge/src/reader-markdown.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { membershipShortDate, membershipTime } from './membership-labels.ts';
import { argumentVisibilityChanged, discussionByline } from './proposal-labels.ts';
import { PassageSelector, type PassageSection } from './PassageSelector.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { VisibilityReview } from './VisibilityReview.tsx';

type Page = Awaited<ReturnType<typeof listArgumentComments>>;
type Comment = Page['items'][number];

function loadedCommentCount(pages: Record<string, Page>, key = 'root'): number | undefined {
  const page = pages[key];
  if (!page || page.nextCursor) return;
  let count = page.items.length;
  for (const { id, replyCount } of page.items) {
    if (replyCount === 0) continue;
    const replies = loadedCommentCount(pages, id);
    if (replies === undefined) return;
    count += replies;
  }
  return count;
}

export function ArgumentThreads({ argument, endpoint, moderationPath, canPost, sections, csrf }: {
  argument: ReturnType<typeof projectArgument>; endpoint: string; moderationPath?: string; canPost: boolean; sections: PassageSection[]; csrf: string;
}) {
  const root = useRef<HTMLElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const replyTrigger = useRef<HTMLButtonElement>(null);
  const moderationTrigger = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const editorId = useId();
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
    const started = generation.current;
    const query = new URLSearchParams({ argumentRevisionId, ...(parentId ? { parentId } : {}), ...(cursor ? { cursor } : {}) });
    setLoading(key);
    setFailure('');
    void (async () => {
      try {
        const response = await fetch(`${endpoint}?${query}`);
        if (!response.ok) throw new Error();
        const page: Page = await response.json();
        if (started !== generation.current) return;
        setPages((previous) => ({ ...previous, [key]: { items: cursor ? [...(previous[key]?.items ?? []), ...page.items] : page.items,
          nextCursor: page.nextCursor } }));
      } catch {
        if (started === generation.current) setFailure('This discussion is unavailable.');
      } finally {
        if (started === generation.current) setLoading('');
      }
    })();
  }

  function refreshDiscussion() {
    generation.current++;
    setPages({});
    setComposer(undefined);
    setModeration(undefined);
    load();
  }

  useEffect(() => {
    const dialog = root.current?.closest('dialog');
    if (!dialog) return;
    if (dialog.open) refreshDiscussion();
    dialog.addEventListener('teamseed:open-argument', refreshDiscussion);
    dialog.addEventListener(argumentVisibilityChanged, refreshDiscussion);
    return () => {
      generation.current++;
      dialog.removeEventListener('teamseed:open-argument', refreshDiscussion);
      dialog.removeEventListener(argumentVisibilityChanged, refreshDiscussion);
    };
  }, [argumentRevisionId, endpoint]);

  useEffect(() => {
    const field = editor.current;
    if (!composer || !field) return;
    if (composer.anchor) root.current?.scrollIntoView({ block: 'start' });
    else field.closest('form')?.scrollIntoView({ block: 'nearest' });
    field.focus({ preventScroll: true });
  }, [composer]);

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

  function changeVisibility(comment: Comment, reason: string) {
    if (!moderationPath || !comment.visibility) return;
    const visibility = comment.visibility === 'visible' ? 'restricted' : 'visible';
    const path = expandPath(moderationPath, { proposalId: argument.proposalId, argumentId: argument.id, commentId: comment.id });
    void submit(path, { argumentRevisionId, visibility, expectedVisibility: comment.visibility, reason }, () => {
      setNotice(visibility === 'restricted' ? 'Comment thread restricted.' : 'Comment thread restored.');
      refreshDiscussion();
    });
  }

  function commentForm() {
    const parent = composer?.parent;
    const passage = composer?.anchor;
    const label = parent ? parent.authorLabel ? `Reply to ${parent.authorLabel}` : 'Reply to this comment'
      : passage ? 'Comment on passage' : 'Add a comment';
    return <form key={parent?.id ?? (passage ? 'passage' : 'root')} className="record-command thread-compose" onSubmit={post}>
      <div className="argument-field">
        <label htmlFor={editorId}>{label}</label>
        {!passage && <p id={`${editorId}-revision`}>{`Commenting on revision ${argument.revision}`}</p>}
        {passage && <blockquote>{passage.quote}<footer>{`${argument.authorLabel ? `${argument.authorLabel} · ` : ''}Revision ${argument.revision}`}</footer></blockquote>}
        <textarea ref={editor} id={editorId} name="wording" required maxLength={8000} rows={3}
          aria-describedby={passage ? undefined : `${editorId}-revision`} />
      </div>
      <div className="command-actions">
        <button type="submit" className="primary-action editorial-button" disabled={busy}>{parent ? 'Post reply' : 'Post comment'}</button>
        {composer && <button type="button" className="secondary-action editorial-button" onClick={() => {
          setComposer(undefined);
          if (parent) replyTrigger.current?.focus();
          else root.current?.querySelector('h3')?.focus();
        }}>Cancel</button>}
      </div>
    </form>;
  }

  function comments(parentId?: string) {
    const page = pages[parentId ?? 'root'];
    if (!page) return null;
    return <>
      {page.items.length > 0 && <ol className={parentId ? 'comment-replies' : 'comment-list'}
        aria-label={parentId ? 'Replies' : 'Comment threads'}>{page.items.map((comment) => {
        const byline = discussionByline(comment);
        const authoredArgument = comment.authorLabel && argument.authorLabel && comment.authorId === argument.authorId;
        const capacity = authoredArgument ? 'Author' : byline.capacity;
        return <li key={comment.id}>
        <article>
          <p className="comment-byline" title={membershipTime(comment.createdAt)}><strong>{byline.name}</strong>{
            `${capacity ? ` · ${capacity}` : ''} · ${membershipShortDate(comment.createdAt)}${comment.parentId ? ` · Revision ${argument.revision}` : ''}`
          }</p>
          {comment.anchor && <blockquote>{comment.anchor.quote}<footer>Revision {argument.revision}</footer></blockquote>}
          <div className="comment-wording" dangerouslySetInnerHTML={{ __html: renderBookMarkdown(comment.bodyMarkdown, `${comment.id}-`).html }} />
          {comment.visibility === 'restricted' && !comment.parentId && <p>Thread restricted</p>}
          {canPost && comment.visibility !== 'restricted' && <button type="button" className="comment-link" onClick={(event) => {
            replyTrigger.current = event.currentTarget;
            setComposer({ parent: comment });
          }}>Reply</button>}
          {moderationPath && comment.visibility && !comment.parentId && <button type="button" className="comment-link" aria-expanded={moderation === comment.id}
            onClick={(event) => {
              moderationTrigger.current = event.currentTarget;
              setModeration(comment.id);
            }}>{comment.visibility === 'visible' ? 'Restrict thread' : 'Restore thread'}</button>}
          {moderation === comment.id && <VisibilityReview key={comment.id}
            title={comment.visibility === 'visible' ? 'Restrict this comment thread?' : 'Restore this comment thread?'}
            description={comment.visibility === 'visible' ? 'Hide this comment and its replies from the member discussion. The argument and its upvotes stay visible.'
              : 'Return this comment and its replies to the member discussion.'}
            visibility={comment.visibility === 'visible' ? 'restricted' : 'visible'}
            confirmLabel={comment.visibility === 'visible' ? 'Restrict comment thread' : 'Restore comment thread'}
            cancelLabel={comment.visibility === 'visible' ? 'Keep thread visible' : 'Keep thread restricted'} busy={busy} error={error}
            onConfirm={(reason) => changeVisibility(comment, reason)} onCancel={() => {
              setModeration(undefined);
              moderationTrigger.current?.focus();
            }} />}
          {comment.replyCount > 0 && !pages[comment.id] && <button type="button" className="comment-link"
            disabled={Boolean(loading)} onClick={() => load(comment.id)}>Read {comment.replyCount} {comment.replyCount === 1 ? 'reply' : 'replies'}</button>}
          {comments(comment.id)}
        </article>
        </li>;
      })}</ol>}
      {page.nextCursor && <button className="secondary-action" type="button" disabled={Boolean(loading)}
        onClick={() => load(parentId, page.nextCursor!)}>{parentId ? 'More replies' : 'More comments'}</button>}
    </>;
  }

  const count = loadedCommentCount(pages);
  const title = count ? `Discussion · ${count} ${count === 1 ? 'comment' : 'comments'}` : 'Discussion';
  return <section ref={root} className="argument-threads" aria-label={`Discussion on argument revision ${argument.revision}`}>
    <h3 tabIndex={-1}>{title}</h3>
    {canPost && composer?.anchor && commentForm()}
    {loading && <p role="status">Loading discussion…</p>}
    {notice && <p role="status">{notice}</p>}
    {(failure || (error && !moderation)) && <p role="alert">{failure || error}</p>}
    {pages.root?.items.length === 0 && <p>{canPost ? 'Start the discussion by asking a question about this argument.' : 'No comments on this revision.'}</p>}
    {comments()}
    {canPost && !composer?.anchor && commentForm()}
    {canPost && !composer && sections.length > 0 && <PassageSelector source={{ sourceType: 'argument', sourceId: argument.id, versionId: argumentRevisionId }}
      sections={sections} inline actions={[{ label: 'Comment on selection', choose: (anchor) => setComposer({ anchor }) }]} />}
  </section>;
}
