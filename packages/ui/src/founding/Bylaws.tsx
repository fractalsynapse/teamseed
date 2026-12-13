import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { SetupEditing } from '../../../founding/src/model.ts';
import type { ImportPreview } from '../../../founding/src/redesign-model.ts';
import type { Snapshot } from '../../../founding/src/draft-model.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { FoundingMarkdown } from './FoundingMarkdown.tsx';
import { DraftLink, DraftPill, DraftReader, type VisitDraft } from './DraftReader.tsx';
import { AgentHandoff, type ImportedDraft } from './AgentHandoff.tsx';
import { type DraftRoute, type SetupEndpoints, readDraftUrl } from './draft-browser.ts';
import { useDraftResource } from './useDraftResource.ts';
import { SetupActions, SetupHeading, type SaveDraft } from './setup-controls.tsx';
import { entriesFrom, insertBookSection, removeBookSection, reorderBook, rewrite, serializeBook, wording, type Entry } from './working-book.ts';
import { workingContent } from './suggestion-review.ts';

const caption = (entry: Entry) => entry.entryKind === 'article' ? 'Article ' + entry.displayNumber + '. ' + (entry.title || 'Untitled article')
  : entry.entryKind === 'section' ? '§' + entry.displayNumber + ' ' + (entry.title || 'Untitled section')
  : entry.entryKind === 'preamble' ? 'Preamble' : entry.title ?? 'Untitled';
const quote = (value: string) => value.toLowerCase().replaceAll('§', '');

function Outline({ entries, selected, select, add, open }: { entries: Entry[]; selected?: Entry; select: (id: string) => void;
  add: () => void; open?: () => void }) {
  const [query, setQuery] = useState('');
  const matches = (entry: Entry) => quote(caption(entry) + ' ' + entry.text).includes(quote(query));
  const belongs = (entry: Entry, id: string): boolean => entry.parentId === id ||
    Boolean(entry.parentId && entries.some(parent => parent.id === entry.parentId && belongs(parent, id)));
  function link(entry: Entry) {
    return <button type="button" aria-current={selected?.id === entry.id ? 'location' : undefined}
      onClick={() => select(entry.id)}>{caption(entry)}</button>;
  }
  return <aside className="outline" aria-label="Bylaws contents"><div className="outline-head"><h2>{open ?
    <button type="button" className="outline-title" onClick={open}>Contents</button> : 'Contents'}</h2>
    <p>{entries.filter(row => row.entryKind === 'article').length} articles · {entries.filter(row => row.entryKind === 'section').length} numbered clauses</p>
    <label className="field">Find a title or clause<input value={query} placeholder="e.g. 2.3 or customer" onChange={e => setQuery(e.target.value)} /></label></div>
    {entries.filter(row => row.parentId === null).map(entry => {
      const children = entries.filter(row => belongs(row, entry.id) && matches(row));
      if (!children.length && !matches(entry)) return null;
      const label = entry.entryKind === 'notes' ? 'Drafting notes' : caption(entry);
      return <details className="fold" key={entry.id}
        open={Boolean(query || (selected && (selected.id === entry.id || belongs(selected, entry.id))))}>
        <summary onClick={event => {
          if (!children.length || (open && !event.currentTarget.parentElement?.hasAttribute('open'))) {
            event.preventDefault();
            event.currentTarget.parentElement?.setAttribute('open','');
            select(entry.id);
          }
        }}>{label}</summary>
        {children.length > 0 && <ul>{children.map(row => <li key={row.id}>{link(row)}</li>)}</ul>}
      </details>;
    })}
    <button type="button" className="link" onClick={add}>+ Add article</button>
  </aside>;
}

function Reorder({ entries, parent, selected, close, apply }: { entries: Entry[]; parent: Entry | null; selected?: string;
  close: () => void; apply: (rows: Entry[]) => void }) {
  const [working, setWorking] = useState(entries);
  const [current, setCurrent] = useState(selected);
  const rows = working.filter(row => parent ? row.entryKind === 'section' && row.parentId === parent.id : row.entryKind === 'article');
  const index = rows.findIndex(row => row.id === current);
  function move(offset: number) {
    const target = index + offset;
    if (index < 0 || target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setWorking(reorderBook(working, parent?.id ?? null, next));
  }
  return <section className="panel stack"><div><h2>{parent ? 'Reorder sections in Article ' + parent.displayNumber : 'Reorder articles'}</h2>
    <p>Select {parent ? 'a section' : 'an article'}, then move it up or down. The draft numbers update in this preview.</p></div>
    <ol className="reorder-list">{rows.map(row => {
      const oldNumber = entries.find(item => item.id === row.id)?.displayNumber;
      return <li key={row.id} className={current === row.id ? 'selected' : undefined}><label><input type="radio" name="moving"
        checked={current === row.id} onChange={() => setCurrent(row.id)} /><span>{caption(row)}</span></label>
        {oldNumber !== row.displayNumber && <span className="old-number">was §{oldNumber}</span>}</li>;
    })}</ol><div className="local-nav reorder-controls"><button type="button" className="secondary" disabled={index <= 0}
      onClick={() => move(-1)}>↑ Move up</button><button type="button" className="secondary" disabled={index < 0 || index >= rows.length - 1}
        onClick={() => move(1)}>↓ Move down</button></div>
    <p className="note">Review references to renumbered sections before recording the bylaws.</p>
    <div className="actions"><button type="button" className="link" onClick={close}>Cancel</button>
      <button type="button" className="primary" onClick={() => apply(working)}>Apply order</button></div>
  </section>;
}

function Import({ saved, endpoints, close, accept, savedNumber, previewing, help }: { saved: SetupEditing; endpoints: SetupEndpoints;
  close: () => void; savedNumber?: number; previewing: (active: boolean) => void; help?: ReactNode;
  accept: (preview: ImportPreview) => void }) {
  const [file, setFile] = useState<File>();
  const [number, setNumber] = useState('');
  const [preview, setPreview] = useState<ImportPreview>();
  const [failure, setFailure] = useState('');
  const request = useBrowserOperation(saved.csrfToken);
  async function read(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    try {
      if (file.size > 262144 * 4) throw new Error('Choose a Markdown file with no more than 262,144 characters.');
      const bodyMarkdown = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true }).decode(await file.arrayBuffer());
      if (bodyMarkdown.length > 262144) throw new Error('Choose a Markdown file with no more than 262,144 characters.');
      await request.submit<ImportPreview>(endpoints.importBook,
        { expectedRevision: saved.revision, bodyMarkdown, ...(number && { sourceDraftNumber: Number(number) }) }, result => {
          setPreview(result); previewing(true);
        });
    } catch (error) { setFailure(error instanceof Error ? error.message : 'The file could not be read.'); }
  }
  const [expanded, setExpanded] = useState(false);
  const articles = preview?.candidate.sections.filter(row => row.entryKind === 'article') ?? [];
  const clauseRows = preview?.candidate.sections.filter(row => row.entryKind === 'section') ?? [];
  return preview ? <>
    <SetupHeading title="Review Markdown import" lead="Check the articles and sections Teamseed found in your file." help={help}>
      {preview.matchesCurrent && <DraftPill tone="positive">Matches saved {savedNumber ? `Draft ${savedNumber}` : 'draft'}</DraftPill>}
    </SetupHeading>
    <section className="panel stack" aria-label="Markdown structure">
      <h2>{preview.candidate.title}</h2><p>{preview.matchesCurrent && savedNumber ? `Draft ${savedNumber} · ` : ''}{articles.length} articles · {clauseRows.length} numbered clauses</p>
      <ol className="plain-list">{(expanded ? articles : articles.slice(0, 4)).map(row => <li key={row.id}><strong>{row.label}</strong>
        <span>{clauseRows.filter(clause => clause.parentId === row.id).length} clauses</span></li>)}</ol>
      {articles.length > 4 && <button className="link" type="button" onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show first four articles' : `View all ${articles.length} articles`}</button>}
      <details className="fold"><summary>Review preamble and drafting notes</summary><ul>
        {preview.candidate.sections.filter(row => row.entryKind === 'notes' || row.entryKind === 'preamble')
          .map(row => <li key={row.id}>{row.title ?? row.label}</li>)}</ul></details>
    </section>
    {preview.matchesCurrent ? <p className="note">The file and its section structure match your saved {savedNumber ? `Draft ${savedNumber}` : 'draft'}. You can return to the existing draft.</p>
      : preview.issues.some(issue => issue.code === 'ambiguous_boundary' || issue.code === 'no_recognized_articles') &&
        <p className="note">Review the unclassified wording in the editor and assign section boundaries before continuing.</p>}
    <div className="actions"><button type="button" className="link" onClick={() => { setPreview(undefined); setFile(undefined); previewing(false); }}>Choose a different file</button>
      <button type="button" className="primary" onClick={() => preview.matchesCurrent ? close() : accept(preview)}>
        {preview.matchesCurrent ? `Return to ${savedNumber ? `Draft ${savedNumber}` : 'saved draft'}` : 'Use this import'}</button></div>
  </> : <form className="panel file-picker stack" onSubmit={read}><div><h2>Import bylaws</h2>
    <p>Choose a Markdown file to preview its articles and sections.</p></div>
    <label className="field file-control">Markdown file<input type="file" accept=".md,.markdown,text/markdown"
      onChange={e => {setFile(e.target.files?.[0]); setFailure('');}} /><span className="file-selection" aria-hidden="true"><span>Choose file</span>
        <strong>{file?.name ?? 'No file selected'}</strong></span></label>
    {!saved.documentDrafts.bylaws && <label className="field">Existing draft number <input type="number" min={1} max={1000000} value={number}
      placeholder="Optional" onChange={e => setNumber(e.target.value)} /></label>}
    <p>Your current draft stays saved while you review the import.</p>
    {(failure || request.error) && <p role="alert">{failure || request.error}</p>}
    <SetupActions busy={request.busy || !file} primary="Review import" back={close} backLabel="Cancel" />
  </form>;
}

export function Bylaws({ saved, save, endpoints, busy, dirty, visit, route, help }: { saved: SetupEditing; save: SaveDraft; endpoints: SetupEndpoints;
  busy: boolean; dirty: () => void; visit: VisitDraft; route: DraftRoute; help?: ReactNode }) {
  const [entries, setEntries] = useState(() => entriesFrom(saved.draft.bylaws));
  const [title, setTitle] = useState(saved.draft.bylaws?.title ?? (saved.draft.organizationName ?? 'Founding') + ' bylaws');
  const [selectedId, setSelected] = useState(route.section);
  const [mode, setMode] = useState<'edit' | 'contents' | 'import' | 'order' | 'articles'>('edit');
  const [number, setNumber] = useState<number>();
  const [suggestionId, setSuggestionId] = useState<string>();
  const [error, setError] = useState('');
  const [importPreview, setImportPreview] = useState(false);
  const id = saved.documentDrafts.bylaws;
  const exact = useDraftResource<Snapshot>(id ? readDraftUrl(endpoints, 'bylaws', id) : undefined);
  useEffect(() => {
    if (route.section) {
      setSelected(route.section);
    } else if (/^#clause_[A-Za-z0-9_-]{1,100}$/.test(window.location.hash)) {
      setSelected(window.location.hash.slice(1));
    }
  }, [route.section]);
  const selected = entries.find(row => row.id === selectedId) ?? entries.find(row => row.entryKind === 'article') ?? entries[0];
  let article: Entry | undefined = selected;
  while (article?.parentId) article = entries.find(row => row.id === article?.parentId);
  if (article?.entryKind !== 'article') article = undefined;
  const changed = JSON.stringify(entries) !== JSON.stringify(entriesFrom(saved.draft.bylaws)) || (id && title !== saved.draft.bylaws?.title);
  const original = selected && entriesFrom(saved.draft.bylaws).find(row => row.id === selected.id);
  const preceding = selected && entries[entries.indexOf(selected) - 1];
  function update(next: Entry[], active = selected?.id) { setEntries(next); setSelected(active); dirty(); }
  function add(kind: 'article' | 'section') {
    const added = insertBookSection(entries, kind, article, selected);
    update(added.entries, added.id); setMode('edit');
  }
  function importSuggestion(imported: ImportedDraft) {
    const existing = saved.draft.bylaws;
    const prior = existing && { ...existing, summary: '' };
    const candidate = workingContent(imported.document.bodyMarkdown, prior);
    const assignments = new Map(imported.bindings?.map(row => [row.position, row.sectionId]));
    const ids = new Map(candidate.sections.map(row => [row.id, assignments.get(row.position) ??
      (row.id.startsWith('clause_') ? row.id : 'clause_' + crypto.randomUUID())]));
    const sections = candidate.sections.map(row => ({ ...row, id: ids.get(row.id)!, parentId: row.parentId ? ids.get(row.parentId)! : null }));
    setTitle(imported.document.title); setSuggestionId(imported.suggestionId);
    update(entriesFrom({ ...candidate, sections }));
    visit({ step: 'bylaws' });
  }
  if (route.handoff) return <AgentHandoff {...{ saved, endpoints, route, visit }} deliver={importSuggestion}
    working={{ documents: { bylaws: { title, summary: exact.data?.document.summary ?? 'Governing bylaws', bodyMarkdown: entries.map(row => row.text).join('') },
      voting_policy: { title: 'Voting policy', summary: '', bodyMarkdown: '' } }, rules: saved.votingConfiguration?.rules ?? undefined, hasEdits: () => Boolean(changed) }} />;
  if (route.view) return <DraftReader {...{ endpoints, route, visit }} />;
  const select = (value: string) => { setSelected(value); setMode('edit'); };
  const counts = entries.filter(row => row.entryKind === 'article').length;
  const explicit = (entry: Entry) => ['article', 'section'].includes(entry.entryKind);
  const sectionHeading = selected && <div><p className="context">{article && `Article ${article.displayNumber} · ${article.title}`}</p>
    <h2>{caption(selected)}</h2></div>;
  const titleField = selected && explicit(selected) && <label className="field">Section title<input maxLength={180} value={selected.title ?? ''}
    placeholder="Enter a section title" onChange={e => update(entries.map(row => row.id === selected.id ? rewrite(row, e.target.value) : row))} /></label>;
  const ready = title.trim() && counts > 0 && entries.every(row => row.entryKind !== 'unclassified' && (!explicit(row) || row.title?.trim())) &&
    entries.some(row => row.entryKind === 'section' ? wording(row).trim() : row.entryKind === 'article' && wording(row).trim());
  async function persist() {
    setError('');
    try {
      const book = await serializeBook(title, entries);
      save({ ...saved.draft, bylaws: book }, (number || suggestionId) ? { documentEdits: { bylaws: {
        ...(number && !id && { firstDraftNumber: number }), ...(suggestionId && { sourceSuggestionId: suggestionId }),
      } } } : undefined);
    } catch { setError('The bylaw sections could not be prepared. Review their boundaries and retry.'); }
  }

  return <section className="setup-step">
    {!importPreview && <SetupHeading title="Founding bylaws" lead={mode === 'contents' ? 'Find an article or clause and open it in the editor.' :
      'Edit one section at a time. Read the saved bylaws as a single book.'} help={help}>
      {changed ? <DraftPill tone="attention">Unsaved changes</DraftPill> : exact.data && <DraftPill tone="positive">Saved · Draft {exact.data.draft.draftNumber}</DraftPill>}
    </SetupHeading>}
    {mode !== 'contents' && !importPreview && <div className="local-nav bylaw-utilities"><button type="button" className="secondary" onClick={() => setMode('import')}>Import bylaws (.md)</button>
      {id && <><DraftLink route={{ view: 'read', draft: id }} visit={visit}>Read full bylaws</DraftLink>
        <DraftLink route={{ view: 'history' }} visit={visit}>Draft history</DraftLink></>}
      <DraftLink route={{ handoff: '1' }} visit={visit}>Agent drafts</DraftLink></div>}
    {mode === 'import' ? <Import {...{ saved, endpoints, help }} savedNumber={exact.data?.draft.draftNumber} previewing={setImportPreview}
      close={() => {setMode('edit');setImportPreview(false);}} accept={preview => {
      const imported = entriesFrom(preview.candidate);
      setTitle(preview.candidate.title); setNumber(preview.sourceDraftNumber); setMode('edit');setImportPreview(false);
      update(imported, imported.find(row => row.entryKind === 'article')?.id);
    }} /> : mode === 'contents' ? <section className="contents-dialog"><div className="section-heading"><h2>Jump to a section</h2>
      <button type="button" className="link" onClick={() => setMode('edit')}>Close contents</button></div>
      <Outline {...{entries, selected, select}} add={() => add('article')} />
    </section> : <div className="book">
      <div className="compact-outline"><button type="button" className="secondary" onClick={() => setMode('contents')}>Contents · {counts} articles</button></div>
      <Outline {...{entries, selected, select}} add={() => add('article')} open={() => setMode('contents')} />
      {mode === 'order' || mode === 'articles' ? <Reorder key={mode} entries={entries} parent={mode === 'articles' ? null : article ?? null}
        selected={mode === 'articles' ? article?.id : selected?.id} close={() => setMode('edit')} apply={next => {update(next); setMode('edit');}} />
        : <form className="stack" onSubmit={e => {e.preventDefault(); if (ready) void persist();}}>
          <div className="section-actions">{article && <><button type="button" className="secondary" onClick={() => add('section')}>+ Add section to Article {article.displayNumber}</button>
            <button type="button" className="link" onClick={() => setMode('order')}>Reorder sections</button>
            {selected?.entryKind === 'article' && counts > 1 && <button type="button" className="link" onClick={() => setMode('articles')}>Reorder articles</button>}</>}</div>
          {!id && <label className="field">Bylaws title<input value={title} maxLength={240} onChange={e => {setTitle(e.target.value); dirty();}} /></label>}
          {selected ? <section className="panel stack editor-panel" key={selected.id}>
            {sectionHeading}
            {selected.entryKind === 'notes' && <p className="note">
              Review these notes. Move any governing wording to its section, then use <strong>Remove section</strong> and <strong>Save and continue</strong>.
              Draft history keeps this saved copy.</p>}
            {!original && selected.entryKind === 'section' && <p className="note">{preceding && preceding.parentId === selected.parentId && article
              ? `Added after ${caption(preceding)}. Later sections in Article ${article.displayNumber} have new numbers in this draft.`
              : 'New section in this draft. Check references to sections whose numbers changed.'}</p>}
            {selected.entryKind === 'unclassified' && <button className="secondary" type="button" onClick={() => {
              const value = { ...selected, title: selected.title ?? 'Article title', entryKind:'article' as const, parentId:null, displayNumber:'I' };
              const next = entries.map(row => row.id === value.id ? rewrite(value, value.title, wording(selected)) : row);
              update(reorderBook(next, null, next.filter(row => row.entryKind === 'article')), value.id);
            }}>Use this wording as an article</button>}
            {titleField}
            <FoundingMarkdown label={caption(selected)} value={wording(selected)} before={original ? wording(original) : undefined}
              savedDraftNumber={exact.data?.draft.draftNumber} placeholder="Write this section…"
              fullHeader={{heading:<SetupHeading title="Edit bylaw section" lead={exact.data ? `Founding bylaws · Draft ${exact.data.draft.draftNumber}` : 'Founding bylaws'}>
                {changed ? <DraftPill tone="attention">Unsaved changes</DraftPill> : exact.data && <DraftPill tone="positive">Saved · Draft {exact.data.draft.draftNumber}</DraftPill>}
              </SetupHeading>,fields:<>{sectionHeading}{titleField}</>}}
              update={value => update(entries.map(row => row.id === selected.id ? rewrite(row, row.title, value) : row))} />
            <div className="adjacent">{[-1, 1].map(offset => {
              const next = entries[entries.indexOf(selected) + offset];
              return <button key={offset} className="link" type="button" disabled={!next}
                onClick={() => next && select(next.id)}>{offset < 0 ? 'Previous section' : 'Next section'}</button>;
            })}</div>
            <div className="remove-section"><button className="link danger" type="button" onClick={() => {
              const impacted = saved.draft.chambers.filter(chamber => chamber.bylawSections?.some(link => link.sectionId === selected.id ||
                entries.some(row => row.id === link.sectionId && row.parentId === selected.id)));
              if (window.confirm('Remove this section?' + (impacted.length ? ' Review links in ' + impacted.map(row => row.name).join(', ') + '.' : ''))) {
                update(removeBookSection(entries, selected), '');
              }
            }}>Remove section</button></div>
          </section> : <p className="note">Add an article or import the bylaws to get started.</p>}
          {error && <p role="alert">{error}</p>}
          <SetupActions busy={busy || !ready} />
        </form>}
    </div>}
  </section>;
}
