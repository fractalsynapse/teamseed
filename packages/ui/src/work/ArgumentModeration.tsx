import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { membershipDeadline } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { argumentVisibilityChanged } from './proposal-labels.ts';
import { VisibilityReview, type ArgumentVisibility as Visibility } from './VisibilityReview.tsx';

export function ArgumentModeration({ endpoint, detailEndpoint, csrf, actorLabel, auditPath, initialVisibility }: {
  endpoint: string; detailEndpoint: string; csrf: string; actorLabel?: string; auditPath?: string; initialVisibility?: Visibility;
}) {
  const root = useRef<HTMLDivElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const [controlSlot, setControlSlot] = useState<Element | null>(null);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [visibility, setVisibility] = useState(initialVisibility);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState('');
  const [recorded, setRecorded] = useState<{ visibility: Visibility; reason: string; recordedAt: string }>();
  const restricted = visibility === 'restricted';
  const nextVisibility = restricted ? 'visible' : 'restricted';

  useEffect(() => {
    setControlSlot(root.current?.closest('dialog')?.querySelector('[data-moderation-control]') ?? null);
  }, []);

  useEffect(() => {
    if (!editing && restoreFocus.current) {
      control.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [editing]);

  async function review() {
    setLoading(true);
    setReadError('');
    try {
      const response = await fetch(detailEndpoint);
      if (!response.ok) throw new Error();
      const detail: { visibility?: Visibility } = await response.json();
      if (!detail.visibility) throw new Error();
      setVisibility(detail.visibility);
      setEditing(true);
    } catch {
      setReadError('Visibility is unavailable. Try again.');
    } finally {
      setLoading(false);
    }
  }

  function closeEditor() {
    restoreFocus.current = true;
    setEditing(false);
  }

  function save(explanation: string) {
    if (!visibility) return;
    void submit<{ visibility: Visibility; recordedAt: string }>(endpoint, { visibility: nextVisibility, reason: explanation }, (result) => {
      setVisibility(result.visibility);
      setRecorded({ ...result, reason: explanation });
      closeEditor();
      root.current?.closest('dialog')?.dispatchEvent(new Event(argumentVisibilityChanged));
    });
  }

  return <div ref={root} className="argument-visibility">
    {controlSlot && !editing && createPortal(<button ref={control} type="button" className="secondary-action editorial-button" disabled={loading} onClick={() => void review()}>
      {restricted ? 'Restore visibility' : 'Manage visibility'}
    </button>, controlSlot)}
    {readError && <p role="alert">{readError}</p>}
    {recorded && !editing && <section className="visibility-receipt" data-visibility={recorded.visibility}>
      <h3><span role="status">{recorded.visibility === 'restricted' ? 'Restricted visibility' : 'Visibility restored'}</span></h3>
      <p>{recorded.reason}</p>
      <p className="moderation-recorded">{actorLabel ? `Recorded by ${actorLabel} · ` : 'Recorded '}<time dateTime={recorded.recordedAt}>{membershipDeadline(recorded.recordedAt)}</time></p>
      {auditPath && <a href={auditPath}>View argument audit history</a>}
    </section>}
    {editing && <VisibilityReview title={restricted ? 'Restore visibility for this argument?' : 'Restrict visibility for this argument?'}
      description={restricted ? 'Return this argument to the member discussion and rank it using its existing upvotes.'
        : 'Hide this argument from the member list, search, and leading arguments. Authorized reviewers can access its text and discussion.'}
      visibility={nextVisibility} confirmLabel={restricted ? 'Restore visibility' : 'Restrict visibility'}
      cancelLabel={restricted ? 'Keep restricted' : 'Keep visible'} busy={busy} error={error} onConfirm={save} onCancel={closeEditor} />}
  </div>;
}
