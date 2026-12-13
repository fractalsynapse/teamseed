import type { FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

export function EndMembership({ csrf, endpoint, revision, path, next, representation }: {
  csrf: string; endpoint: string; revision: number; path: string; next: string; representation?: boolean;
}) {
  const write = useBrowserOperation(csrf);
  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const reason = String(data.get('reason') ?? '');
    const memberSummary = String(data.get('memberSummary') ?? '').trim();
    const input = { expectedRevision: revision, reason, ...(!representation && { decision: 'revoke',
      ...(memberSummary && { memberSummary }), endMembershipEvidence: { basis: data.get('basis'), reference: data.get('reference') } }) };
    void write.submit(endpoint, input, () => window.location.assign(next));
  }
  const action = representation ? 'End representation' : 'End membership';
  return <form className="people-panel" onSubmit={record}>
    <div><h2>{representation ? 'Record the end of representation' : 'Record the membership end'}</h2>
      <p>{representation ? 'End this person’s authorization for the selected holding.' : 'The end time is set when you confirm.'}</p></div>
    {!representation && <>
      <label className="people-field">Basis<select name="basis" required>
        <option value="">Choose the recorded basis</option><option value="resignation">Member resignation</option>
        <option value="verified_loss_of_eligibility">Verified loss of eligibility</option>
        <option value="recorded_expulsion">Recorded expulsion decision</option><option value="other_authorized_end">Other authorized end</option>
      </select></label>
      <label className="people-field">Evidence reference<input required name="reference" maxLength={8000} /></label>
    </>}
    <label className="people-field">Private reason<textarea required name="reason" rows={2} maxLength={8000} /></label>
    {!representation && <label className="people-field">Message to member (optional)<input name="memberSummary" maxLength={8000} /></label>}
    {write.error && <p role="alert">{write.error}</p>}
    <div className="people-actions">
      <a className="people-cancel editorial-button" href={path}>Cancel</a>
      <button className="primary-action editorial-button people-end-action" disabled={write.busy}>{action}</button>
    </div>
  </form>;
}
