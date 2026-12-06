import { useRef, useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { argumentVisibilityChanged } from './proposal-labels.ts';

type Visibility = 'visible' | 'restricted';

export function ArgumentModeration({ endpoint, detailEndpoint, csrf, auditPath, initialVisibility }: {
  endpoint: string; detailEndpoint: string; csrf: string; auditPath?: string; initialVisibility?: Visibility;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [visibility, setVisibility] = useState(initialVisibility);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState('');
  const [reason, setReason] = useState('');
  const [recorded, setRecorded] = useState<{ visibility: Visibility; reason: string }>();
  const restricted = visibility === 'restricted';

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

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const explanation = reason.trim();
    if (!visibility || !explanation) return;
    void submit<{ visibility: Visibility }>(endpoint, { visibility: restricted ? 'visible' : 'restricted', reason: explanation }, (result) => {
      setVisibility(result.visibility);
      setRecorded({ visibility: result.visibility, reason: explanation });
      setEditing(false);
      setReason('');
      root.current?.closest('dialog')?.dispatchEvent(new Event(argumentVisibilityChanged));
    });
  }

  return <div ref={root} className="argument-visibility">
    {!editing && <button type="button" className="secondary-action" disabled={loading} onClick={() => void review()}>
      {restricted ? 'Restore visibility' : 'Manage visibility'}
    </button>}
    {readError && <p role="alert">{readError}</p>}
    {recorded && !editing && <section className="visibility-receipt" data-visibility={recorded.visibility}>
      <strong role="status">{recorded.visibility === 'restricted' ? 'Argument visibility restricted.' : 'Argument visibility restored.'}</strong>
      <p>{recorded.reason}</p>
      {auditPath && <a href={auditPath}>Open Audit</a>}
    </section>}
    {editing && <form className="record-command visibility-form" data-visibility={restricted ? 'visible' : 'restricted'} onSubmit={save}>
      <strong>{restricted ? 'Restore visibility for this argument?' : 'Restrict visibility for this argument?'}</strong>
      <p>{restricted ? 'Return this argument to the member discussion.' : 'Hide this argument from the member list, search, and reading view.'}</p>
      <label>Reason recorded in Audit<textarea name="reason" rows={3} maxLength={8000} required
        value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <div className="command-actions">
        <button className="primary-action" type="submit" disabled={busy || !reason.trim()}>{restricted ? 'Restore visibility' : 'Restrict visibility'}</button>
        <button className="secondary-action" type="button" disabled={busy} onClick={() => { setEditing(false); setReason(''); }}>
          {restricted ? 'Keep restricted' : 'Keep visible'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>;
}
