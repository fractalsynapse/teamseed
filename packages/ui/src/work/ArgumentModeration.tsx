import { useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Visibility = 'visible' | 'restricted';

export function ArgumentModeration({ endpoint, csrf, auditPath }: { endpoint: string; csrf: string; auditPath?: string }) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [reason, setReason] = useState('');
  const [recorded, setRecorded] = useState<{ visibility: Visibility; reason: string }>();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const visibility = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const explanation = reason.trim();
    if ((visibility !== 'visible' && visibility !== 'restricted') || !explanation) return;
    void submit<{ visibility: Visibility }>(endpoint, { visibility, reason: explanation }, (result) => {
      setRecorded({ visibility: result.visibility, reason: explanation });
      setReason('');
    });
  }

  return <details>
    <summary>Manage visibility</summary>
    <form className="record-command" onSubmit={save}>
      <p>Restrict removes this argument from member and agent discussion. Restore returns it to the discussion.</p>
      <label>Reason recorded in Audit<textarea name="reason" rows={3} maxLength={8000} required
        value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <div className="command-actions">
        <button className="secondary-action" type="submit" value="restricted" disabled={busy}>Restrict visibility</button>
        <button className="secondary-action" type="submit" value="visible" disabled={busy}>Restore visibility</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {recorded && <div>
        <p role="status">{recorded.visibility === 'restricted' ? 'Argument visibility restricted.' : 'Argument visibility restored.'}</p>
        <p>{recorded.reason}</p>
        {auditPath && <a href={auditPath}>Open Audit</a>}
      </div>}
    </form>
  </details>;
}
