import { useRef, useState, type FormEvent } from 'react';
import type { LibraryPage } from '../../../knowledge/src/library.ts';

export function ExportForm({ action, listPath, csrf, initial, selectedId }: {
  action: string; listPath: string; csrf: string; initial: LibraryPage; selectedId?: string;
}) {
  const [scope, setScope] = useState(selectedId ? 'selected' : 'all');
  const [selected, setSelected] = useState<string[]>(selectedId ? [selectedId] : []);
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keys = useRef(new Map<string, string>());

  async function loadDocuments(keyword: string, after?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '30', ...(keyword ? { q: keyword } : {}), ...(after ? { cursor: after } : {}) });
      const response = await fetch(`${listPath}?${params}`);
      if (!response.ok) throw new Error('Documents could not be loaded. Try again.');
      const next: LibraryPage = await response.json();
      setItems((current) => after ? [...new Map([...current, ...next.items].map((item) => [item.id, item])).values()] : next.items);
      setCursor(next.nextCursor);
      setQuery(keyword);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Documents could not be loaded.');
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
    <fieldset className="export-scope" disabled={busy}>
      <legend>Scope</legend>
      <label className="export-choice"><input type="radio" name="export-scope" checked={scope === 'all'}
        onChange={() => setScope('all')} />All approved documents</label>
      <label className="export-choice"><input type="radio" name="export-scope" checked={scope === 'selected'}
        onChange={() => setScope('selected')} />Selected documents</label>
    </fieldset>
    {scope === 'selected' && <fieldset disabled={busy}>
      <legend>Include these documents</legend>
      <label htmlFor="export-search">Find approved documents</label>
      <div className="export-search"><input id="export-search" type="search" placeholder="Search by title" maxLength={200}
        value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          void loadDocuments(search.trim());
        }} />
        <button type="button" className="secondary-action" onClick={() => loadDocuments(search.trim())}>Search</button>
      </div>
      <p aria-live="polite">{selected.length} selected</p>
      {items.map((item) => <label className="export-choice" key={item.id}>
        <input type="checkbox" checked={selected.includes(item.id)} onChange={(event) => {
          setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id));
        }} />{item.title}
      </label>)}
      {!items.length && <p>No approved documents match this search.</p>}
      {cursor && <button type="button" className="secondary-action" onClick={() => loadDocuments(query, cursor)}>More documents</button>}
    </fieldset>}
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="primary-action" disabled={busy || (scope === 'selected' && selected.length === 0)}>{busy ? 'Working…' : 'Prepare export'}</button>
  </form>;
}
