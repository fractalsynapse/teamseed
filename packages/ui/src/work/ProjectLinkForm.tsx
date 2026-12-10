import { useEffect, useState, type FormEvent } from 'react';
import type { Project, ProjectPage, StrategyProjectLink } from '../../../progress/src/project-records.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { membershipShortDate } from './membership-labels.ts';

export function ProjectLinkForm({ mode, project, savedLink, strategy, endpoint, listEndpoint, linkedIds, createPath,
  backPath, csrf }: {
  mode: 'link' | 'manage' | 'unlink'; project?: Project; savedLink?: StrategyProjectLink; strategy: string;
  endpoint: string; listEndpoint: string; linkedIds: string[]; createPath?: string; backPath: string; csrf: string;
}) {
  const [query, setQuery] = useState(project && mode === 'link' ? project.title : '');
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(project);
  const [choices, setChoices] = useState<Project[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(mode === 'link');
  const [searchError, setSearchError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [contribution, setContribution] = useState(savedLink?.contribution ?? '');
  const [revision, setRevision] = useState(savedLink?.revision ?? null);
  const write = useBrowserOperation(csrf);
  const currentRevision = write.failureDetails?.currentRevision;
  const searchable = mode === 'link';
  const archived = selected?.state === 'archived' && mode !== 'unlink';
  useEffect(() => {
    if (!searchable) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const url = new URL(listEndpoint, window.location.origin);
        if (query.trim()) url.searchParams.set('query', query.trim());
        if (cursor) url.searchParams.set('cursor', cursor);
        const response = await fetch(url, { signal: abort.signal });
        if (!response.ok) throw new Error();
        const page: ProjectPage = await response.json();
        if (abort.signal.aborted) return;
        const available = page.items.map(item => item.project).filter(item => !linkedIds.includes(item.id));
        setChoices(previous => cursor ? [...previous, ...available] : available);
        setNext(page.nextCursor);
      } catch {
        if (!abort.signal.aborted) setSearchError(true);
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }, query && !cursor ? 180 : 0);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [query, cursor, linkedIds, listEndpoint, searchable, retry]);

  function choose(item: Project) {
    setSelected(item);
    setRevision(null);
    write.clearFailure();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || archived || write.failureStatus === 409) return;
    const state = mode === 'unlink' ? 'unlinked' : 'linked';
    const input = { state, expectedRevision: revision, ...(state === 'linked' && { contribution }) };
    void write.submit<StrategyProjectLink>(endpoint.replace('{projectId}', encodeURIComponent(selected.id)), input, () => {
      const next = new URL(backPath, window.location.origin);
      next.searchParams.set('saved', mode === 'manage' ? 'updated' : state);
      window.location.assign(next.href);
    }, 'PUT');
  }

  const options = selected && !choices.some(item => item.id === selected.id) && !linkedIds.includes(selected.id)
    ? [selected, ...choices] : choices;
  return <section className="progress-panel project-link-form" aria-labelledby="project-link-heading"
    data-ready={Boolean(searchable && selected && contribution.trim()) || undefined}>
    <h2 id="project-link-heading">{mode === 'link' ? 'Link a project' : mode === 'manage' ? 'Manage project link' : 'Unlink this project?'}</h2>
    {searchable && <p className="subtle">{strategy} · Current strategy</p>}
    <form className="project-fields" onSubmit={submit} data-mode={mode}>
      {searchable ? <>
        <label>Search existing projects<input type="search" value={query} maxLength={240} onChange={event => {
          setQuery(event.currentTarget.value);
          setSearched(true);
          setCursor(undefined);
          setChoices([]);
          setNext(null);
          setSearchError(false);
          setLoading(true);
        }}/></label>
        <fieldset className="project-select" data-searched={searched || undefined}><legend>Available projects</legend>
          {options.map(item => <label key={item.id}><input type="radio" name="project" checked={selected?.id === item.id}
            onChange={() => choose(item)} /><span><strong>{item.title}</strong><br/><span className="subtle">
              {item.teamName && `${item.teamName} · `}{item.lastReportAt ? `Last report ${membershipShortDate(item.lastReportAt)}` : 'No reports yet'}
            </span></span></label>)}
          {loading && <p role="status">Searching projects…</p>}
          {searchError && <p role="alert">Project search is unavailable. <button type="button" className="project-text-button"
            onClick={() => { setLoading(true); setSearchError(false); setRetry(value => value + 1); }}>Retry</button></p>}
          {!loading && !searchError && !options.length && !next && <p className="subtle">No available projects match the search.</p>}
          {!loading && next && <button type="button" className="project-text-button" onClick={() => { setLoading(true); setCursor(next); }}>More projects</button>}
        </fieldset>
      </> : mode === 'manage' && <p><strong>{project?.title}</strong></p>}
      {mode === 'unlink' ? <div>
        <p>{project?.title} will be removed from this strategy’s current project list.</p>
        <p>Earlier reports on {strategy} remain readable. The project can still report to its other linked strategies.</p>
      </div> : <label>How does this project support the strategy?<textarea rows={2} value={contribution} required
        maxLength={8000} onChange={event => setContribution(event.currentTarget.value)} /></label>}
      {searchable && <p className="subtle">The project link supports coordination. Approved commitments are recorded in the strategy edition.</p>}
      {archived && <p className="subtle">Restore the archived project before changing the contribution.</p>}
      {write.error && <div className="project-feedback attention" role="alert"><p>{write.error}</p>
        {typeof currentRevision === 'number' && <button type="button" className="project-text-button" onClick={() => {
          setRevision(currentRevision);
          write.clearFailure();
        }}>Use saved revision {currentRevision} and keep my edits</button>}
        {write.failureStatus === 409 && <a href={backPath} target="_blank" rel="noopener">Review project links</a>}
      </div>}
      <div className="project-actions">
        <button type="submit" className="primary-action editorial-button" disabled={write.busy || archived || write.failureStatus === 409 ||
          !selected || mode !== 'unlink' && !contribution.trim()}>
          {mode === 'link' ? 'Link project' : mode === 'manage' ? 'Save contribution' : 'Unlink project'}
        </button>
        {createPath && <a href={createPath}>Create a project</a>}
        {mode === 'manage' && project && <a href={backPath + '&' + new URLSearchParams({ action: 'unlink', projectId: project.id })}>Review unlink</a>}
        <a href={backPath}>Cancel</a>
      </div>
    </form>
  </section>;
}
