import { useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { agentPermissions } from './agent-permissions.ts';
import { NamedPicker, type NamedOption } from './NamedPicker.tsx';

export function AgentGrantForm({ endpoint, documentsEndpoint, path, csrf, capabilities, teams, target, unavailableTarget, sponsor }: {
  endpoint: string; path: string; csrf: string; capabilities: string[];
  documentsEndpoint?: string; teams: { id: string; name: string }[]; target?: NamedOption; unavailableTarget: boolean; sponsor: string;
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [scope, setScope] = useState<'records' | 'team'>('records');
  const [targets, setTargets] = useState<NamedOption[]>(target ? [target] : []);
  const [team, setTeam] = useState('');
  const [permissions, setPermissions] = useState(['knowledge:read']);
  const [expires, setExpires] = useState('');
  const [expiryError, setExpiryError] = useState('');
  const options = agentPermissions.filter(({ id }) => capabilities.includes(id));
  const recordIds = targets.map(({ id }) => id);
  const teamName = teams.find(({ id }) => id === team)?.name;
  const expiry = new Date(expires);
  const expiryLabel = Number.isFinite(expiry.getTime())
    ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(expiry)
    : 'Choose an expiry';

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Number.isFinite(expiry.getTime()) || expiry <= new Date()) return setExpiryError('Choose a future grant expiry.');
    setExpiryError('');
    void submit<{ id: string }>(endpoint, { agentId: 'sponsored-drafter', scopes: permissions, expiresAt: expiry.toISOString(),
      ...(scope === 'records' ? { targetIds: recordIds } : { teamId: team }) }, (grant) => {
      window.location.assign(`${path}?${new URLSearchParams({ grant: grant.id })}`);
    });
  }

  return <form className="record-command agent-grant-form" onSubmit={send}>
    <div className="grant-fields">
    <h2 id="new-agent-grant">New grant</h2>
    <div className="grant-identity">
      <label>Agent ID<input readOnly value="sponsored-drafter" /></label>
      <label>Expires in your local time<input type="datetime-local" required value={expires} onChange={(event) => setExpires(event.target.value)} /></label>
    </div>
    <fieldset><legend>Scope</legend>
      <label className="check-option"><input type="radio" name="scope" checked={scope === 'records'} onChange={() => setScope('records')} />Specific records</label>
      {teams.length > 0 && <label className="check-option"><input type="radio" name="scope" checked={scope === 'team'} onChange={() => setScope('team')} />Team</label>}
    </fieldset>
    {scope === 'records' ? <div>
      {unavailableTarget && !targets.length && <p>The requested document is unavailable.</p>}
      {documentsEndpoint && targets.length < 100 && <NamedPicker name="record" label="Record" endpoint={documentsEndpoint} placeholder="Choose a document"
        resetOnSelect onSelect={(option) => {
          if (option) setTargets((current) => current.some(({ id }) => id === option.id) ? current : [...current, option]);
        }} />}
      {targets.length > 0 && <ul className="grant-records" aria-label="Selected documents">{targets.map(({ id, label, path: recordPath }) => <li key={id}>
        {recordPath ? <a href={recordPath} target="_blank" rel="noreferrer">{label}</a> : label}
        <button type="button" aria-label={`Remove ${label}`} onClick={() => setTargets((current) => current.filter((record) => record.id !== id))}>Remove</button>
      </li>)}</ul>}
    </div> : <label>Team<select required value={team} onChange={(event) => setTeam(event.target.value)}>
      <option value="">Choose a team</option>{teams.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</select></label>}
    <fieldset><legend>Permissions</legend>{options.map(({ id, label }) => <label className="check-option" key={id}>
      <input type="checkbox" checked={permissions.includes(id)} onChange={(event) => setPermissions(event.target.checked ? [...permissions, id] : permissions.filter((item) => item !== id))} />{label}
    </label>)}</fieldset>
    {(error || expiryError) && <p role="alert">{error || expiryError}</p>}
    </div>
    <section className="grant-review" aria-label="Review access"><h2>Review access</h2><dl>
      <div><dt>Agent</dt><dd>sponsored-drafter</dd></div><div><dt>Sponsor</dt><dd>{sponsor}</dd></div>
      <div><dt>Access</dt><dd>{scope === 'team' ? teamName ?? 'Choose a team' : targets.map(({ label }) => label).join(' · ') || 'Choose documents'}</dd></div>
      <div><dt>Expires (local time)</dt><dd>{expires ? <time dateTime={expires}>{expiryLabel}</time> : expiryLabel}</dd></div>
      <div className="grant-review-permissions"><dt>Permissions</dt><dd>{options.filter(({ id }) => permissions.includes(id)).map(({ label }) => label).join(' · ') || 'Choose permissions'}</dd></div>
    </dl><p className="grant-handoff">A person reviews and sends any proposal the agent prepares.</p></section>
    <div className="grant-actions">
      <button className="primary-action" type="submit" disabled={busy || !permissions.length || (scope === 'records' ? !recordIds.length : !team)}>Create grant</button>
      <a className="grant-cancel" href={path}>Cancel</a>
    </div>
  </form>;
}
