import { useId, useState, type FormEvent } from 'react';

export type ArgumentVisibility = 'visible' | 'restricted';

export function VisibilityReview({ title, description, visibility, confirmLabel, cancelLabel, busy, error, onConfirm, onCancel }: {
  title: string; description: string; visibility: ArgumentVisibility; confirmLabel: string; cancelLabel: string;
  busy: boolean; error?: string; onConfirm: (reason: string) => void; onCancel: () => void;
}) {
  const headingId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wording = reason.trim();
    if (wording) onConfirm(wording);
  }

  return <section className="visibility-review" data-visibility={visibility} aria-labelledby={headingId}>
    <h3 id={headingId}>{title}</h3>
    <p>{description}</p>
    <form className="record-command visibility-form" onSubmit={submit}>
      <div className="argument-field">
        <label htmlFor={reasonId}>Reason recorded in Audit</label>
        <textarea id={reasonId} name="reason" rows={2} maxLength={8000} required autoFocus
          value={reason} onChange={(event) => setReason(event.target.value)} />
      </div>
      <div className="command-actions">
        <button className={visibility === 'visible' ? 'primary-action editorial-button' : 'primary-action restrict-command'}
          type="submit" disabled={busy || !reason.trim()}>{confirmLabel}</button>
        <button className="cancel-visibility" type="button" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  </section>;
}
