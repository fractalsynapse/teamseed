import { useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

export function AgentGrantForm({ endpoint, path, csrf, draft, exportKnowledge, teams, target }: {
  endpoint: string; path: string; csrf: string; draft: boolean; exportKnowledge: boolean;
  teams: { id: string; name: string }[]; target?: string;
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [scope, setScope] = useState<'records' | 'team'>('records');
  const [targets, setTargets] = useState(target ?? '');
  const [team, setTeam] = useState('');
  const [permissions, setPermissions] = useState(['knowledge:read']);
  const [expires, setExpires] = useState('');
  const [expiryError, setExpiryError] = useState('');
  const options = [{ id: 'knowledge:read', label: 'Read documents' },
    ...(draft ? [{ id: 'knowledge:draft', label: 'Draft revisions' }] : []),
    ...(exportKnowledge ? [{ id: 'knowledge:export', label: 'Export knowledge in this scope' }] : [])];
  const recordIds = Array.from(new Set(targets.split(/[\s,]+/).filter(Boolean)));

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const timestamp = new Date(expires);
    if (!Number.isFinite(timestamp.getTime()) || timestamp <= new Date()) return setExpiryError('Choose a future grant expiry.');
    setExpiryError('');
    void submit<{ id: string }>(endpoint, { agentId: 'sponsored-drafter', scopes: permissions, expiresAt: timestamp.toISOString(),
      ...(scope === 'records' ? { targetIds: recordIds } : { teamId: team }) }, (grant) => {
      window.location.assign(`${path}?${new URLSearchParams({ grant: grant.id })}`);
    });
  }

  return <form className="record-command" onSubmit={send}>
    <label>Agent ID<input readOnly value="sponsored-drafter" /></label>
    <label>Expires in your local time<input type="datetime-local" required value={expires} onChange={(event) => setExpires(event.target.value)} /></label>
    <fieldset><legend>Scope</legend>
      <label className="check-option"><input type="radio" name="scope" checked={scope === 'records'} onChange={() => setScope('records')} />Specific records</label>
      {teams.length > 0 && <label className="check-option"><input type="radio" name="scope" checked={scope === 'team'} onChange={() => setScope('team')} />Team</label>}
    </fieldset>
    {scope === 'records' ? <label>Record IDs<textarea required value={targets} onChange={(event) => setTargets(event.target.value)} rows={2}
      placeholder="doc_supplier_onboarding" /></label> : <label>Team<select required value={team} onChange={(event) => setTeam(event.target.value)}>
      <option value="">Choose a team</option>{teams.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</select></label>}
    <fieldset><legend>Permissions</legend>{options.map(({ id, label }) => <label className="check-option" key={id}>
      <input type="checkbox" checked={permissions.includes(id)} onChange={(event) => setPermissions(event.target.checked ? [...permissions, id] : permissions.filter((item) => item !== id))} />{label}
    </label>)}</fieldset>
    {permissions.length > 0 && <p>{options.filter(({ id }) => permissions.includes(id)).map(({ label }) => label).join(' · ')}
      {scope === 'records' && recordIds.length ? ` across ${recordIds.length} selected ${recordIds.length === 1 ? 'record' : 'records'}`
        : team ? ` in ${teams.find(({ id }) => id === team)?.name ?? team}` : ''}.</p>}
    {(error || expiryError) && <p role="alert">{error || expiryError}</p>}
    <button className="primary-action" type="submit" disabled={busy || !permissions.length || (scope === 'records' ? !recordIds.length : !team)}>Create grant</button>
  </form>;
}
