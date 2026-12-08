import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { previewBallot } from '../../../governance/src/ballot-preparation.ts';
import type { projectBallot } from '../../../governance/src/ballot-records.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { localTimeZone } from './membership-labels.ts';

export function ScheduleBallot({ endpoint, csrf, preview, back, candidateNumber }: {
  endpoint: string; csrf: string; preview: Awaited<ReturnType<typeof previewBallot>>; back: string; candidateNumber: number;
}) {
  const [scheduled, setScheduled] = useState(true);
  const [opensAt, setOpensAt] = useState('');
  const [zone, setZone] = useState('');
  const immediateIntent = useRef<string | undefined>(undefined);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const scheduledEffect = preview.policy.rules.effectiveTiming === 'scheduled_in_ballot';
  useEffect(() => { setZone(localTimeZone().name); }, []);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const time = (key: string) => new Date(String(values.get(key))).toISOString();
    void submit<ReturnType<typeof projectBallot>>(endpoint, {
      candidateVersionId: preview.candidateVersionId, policyVersionId: preview.policy.id,
      opensAt: scheduled ? time('opensAt') : immediateIntent.current ??= new Date().toISOString(), closesAt: time('closesAt'),
      ...(scheduledEffect ? { effectiveAtIfAdopted: time('effectiveAt') } : {}),
    }, (ballot) => window.location.assign(ballot.path));
  }
  return <form className="record-command" onSubmit={save}>
    <header className="schedule-intro"><h2>Voting window</h2>
      <p>{zone ? `Times shown in ${zone}.` : 'Enter dates and times in your local time zone.'}</p></header>
    <fieldset><legend>Opening</legend>
      <label className="check-option"><input type="radio" name="opening" checked={!scheduled} onChange={() => setScheduled(false)} />Open now</label>
      <label className="check-option"><input type="radio" name="opening" checked={scheduled} onChange={() => setScheduled(true)} />Schedule for later</label>
    </fieldset>
    {scheduled ? <label>Voting opens<input name="opensAt" type="datetime-local" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} required /></label>
      : <p className="schedule-help">Voting opens when the ballot is confirmed.</p>}
    <label>Voting closes<input name="closesAt" type="datetime-local" required /></label>
    {scheduledEffect && <label>Effective if adopted<input name="effectiveAt" type="datetime-local" required /></label>}
    <p className="schedule-help">{`Confirming pins candidate v${candidateNumber} and the current cooperative voting policy.`}</p>
    {error && <p role="alert">{error} <a href={window.location.pathname + window.location.search}>Refresh preview</a></p>}
    <div className="command-actions">
      <button type="submit" className="primary-action editorial-button" disabled={busy}>{scheduled ? 'Schedule ballot' : 'Open ballot'}</button>
      <a href={back}>Back to deliberation</a>
    </div>
  </form>;
}
