import type { FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Operation = { endpoint: string; csrf: string; policyVersionId: string };

export function FinalizeBylawAmendment({ endpoint, csrf, candidateVersionId, policyVersionId }: Operation & { candidateVersionId: string }) {
  const { busy, error, submit } = useBrowserOperation(csrf);
  function finalize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!form.has('confirmed')) return;
    void submit<{ path: string }>(endpoint, { candidateVersionId, policyVersionId,
      bylawApprovalEvidence: { reference: String(form.get('reference')).trim(), confirmRequiredApprovals: true } },
    decision => window.location.assign(decision.path));
  }
  return <form className="record-command" onSubmit={finalize}>
    <fieldset><legend>Separate member approvals</legend>
      <p>Verify the approvals the bylaws require for this exact candidate and enter the record where they can be checked.</p>
      <label>Approval evidence reference<textarea name="reference" required rows={3} maxLength={2000} /></label>
      <label className="check-option"><input name="confirmed" type="checkbox" required />I verified the required separate member approvals.</label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <div><button className="primary-action editorial-button" type="submit" disabled={busy}>Finalize ballot</button></div>
  </form>;
}

export function RecordBusinessCommencement({ endpoint, csrf, policyVersionId }: Operation) {
  const { busy, error, submit } = useBrowserOperation(csrf);
  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const commencedAt = new Date(String(form.get('commencedAt'))).toISOString();
    void submit(endpoint, { policyVersionId, commencedAt, reference: String(form.get('reference')).trim() }, () => window.location.reload());
  }
  return <form className="record-command" onSubmit={record}>
    <label>Business commencement date and time (local time)<input name="commencedAt" type="datetime-local" step="1" required /></label>
    <label>Commencement evidence reference<textarea name="reference" required rows={3} maxLength={2000} /></label>
    {error && <p role="alert">{error}</p>}
    <div><button className="primary-action editorial-button" type="submit" disabled={busy}>Record business commencement</button></div>
  </form>;
}
