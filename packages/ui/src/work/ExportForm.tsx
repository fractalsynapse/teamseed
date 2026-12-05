import { useRef, useState, type FormEvent } from 'react';
import type { LibraryPage } from '../../../knowledge/src/library.ts';

export function ExportForm({ action, listPath, csrf, initial, selectedId }: {
  action: string; listPath: string; csrf: string; initial: LibraryPage; selectedId?: string;
}) {
  const [scope, setScope] = useState(selectedId ? 'selected' : 'all');
  const [selected, setSelected] = useState<string[]>(selectedId ? [selectedId] : []);
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keys = useRef(new Map<string, string>());

  async function fetchNext() {
    if (!cursor) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${listPath}?${new URLSearchParams({ limit: '30', cursor })}`);
      if (!response.ok) throw new Error('More documents could not be loaded. Try again.');
      const next: LibraryPage = await response.json();
      setItems((current) => [...new Map([...current, ...next.items].map((item) => [item.id, item])).values()]);
      setCursor(next.nextCursor);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'More documents could not be loaded.');
    } finally { setBusy(false); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = JSON.stringify(scope === 'all' ? {} : { documentIds: [...selected].sort() });
      const key = keys.current.get(body) ?? crypto.randomUUID();
      keys.current.set(body, key);
      const response = await fetch(action, {
        method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': key },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'The knowledge pack is unavailable.');
      window.location.assign(result.previewPath);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The knowledge pack could not be created.');
    } finally { setBusy(false); }
  }

  return <form className="export-form" onSubmit={create}>
    <label htmlFor="export-scope">Scope</label>
    <select id="export-scope" value={scope} disabled={busy} onChange={(event) => setScope(event.target.value)}>
      <option value="all">All approved documents</option>
      <option value="selected">Choose documents</option>
    </select>
    {scope === 'selected' && <fieldset disabled={busy}>
      <legend>Include these documents</legend>
      {items.map((item) => <label className="export-choice" key={item.id}>
        <input type="checkbox" checked={selected.includes(item.id)} onChange={(event) => {
          setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id));
        }} />{item.title}
      </label>)}
      {cursor && <button type="button" onClick={fetchNext}>More documents</button>}
    </fieldset>}
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="primary-action" disabled={busy || (scope === 'selected' && selected.length === 0)}>{busy ? 'Working…' : 'Prepare export'}</button>
  </form>;
}
