import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { diffWordsWithSpace, type Change } from 'diff';
import type { DraftComparison, DraftContent, DraftKind, DraftHistory, DraftSummary, SectionChange, Snapshot } from '../../../founding/src/draft-model.ts';
import { encodeBody, sectionText } from '../../../founding/src/section-layout.ts';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import { membershipDeadline } from '../work/membership-labels.ts';
import { comparisonUrl, foundingDocumentsPath, foundingPath, historyUrl, kindLabel, readDraftUrl, type DraftRoute, type SetupEndpoints } from './draft-browser.ts';
import { getDraftData, useDraftResource } from './useDraftResource.ts';
import { SetupHeading } from './setup-controls.tsx';

export function DraftPill({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={`draft-tag ${tone}`}>{children}</span>;
}
export type VisitDraft = (route: DraftRoute) => void;
const articleLabel = (label?: string) => label?.replace(/^(Article [IVXLCDM]+)\. /, '$1 · ');
const clauseLabel = (label?: string) => label?.replace(/^(\d+\.\d+)(?= )/, '§$1');

export function DraftLink({ route, visit, children, current, className }: { route: DraftRoute; visit: VisitDraft; children: ReactNode; current?: boolean; className?: string }) {
  function click(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    visit(route);
  }
  return <a className={className} href={foundingPath(route)} onClick={click} aria-current={current ? 'page' : undefined}>{children}</a>;
}

function DraftStatus({ error, retry, back }: { error?: string; retry: () => void; back: VisitDraft }) {
  return error ? <section className="setup-note attention" role="alert"><h2>{error}</h2><div className="setup-actions">
    <button type="button" className="text-action" onClick={retry}>Retry</button><DraftLink route={{}} visit={back}>Back to founding documents</DraftLink>
  </div></section> : <p role="status">Loading draft…</p>;
}

function DraftHistoryScope({ row, endpoints }: { row: DraftSummary; endpoints: SetupEndpoints }) {
  const { data: document } = useDraftResource<Snapshot>(!row.parentDraftId ? readDraftUrl(endpoints, row.kind, row.id) : undefined);
  const { data: comparison } = useDraftResource<DraftComparison>(row.parentDraftId ? comparisonUrl(endpoints, row.kind, row.parentDraftId, row.id) : undefined);
  if (document) {
    const count = document.document.sections.filter(section => /^Article /.test(section.label)).length;
    if (count) return <p className="draft-meta">All {count} articles</p>;
  }
  if (!comparison) return null;
  const sections = new Map(comparison.sections.map(row => [row.sectionId, row.after ?? row.before!]));
  const affected = new Set<string>();
  for (const row of comparison.sections) {
    if (row.change === 'unchanged' && !row.moved && !row.renumbered) continue;
    let section = row.after ?? row.before!;
    while (section.parentId && sections.has(section.parentId)) section = sections.get(section.parentId)!;
    const article = /^Article ([IVXLCDM]+)\b/.exec(section.label)?.[1];
    if (article) affected.add(article);
  }
  return affected.size ? <p className="draft-meta">Articles {Array.from(affected).join(', ')}</p> : null;
}

function DraftTimeline({ data, kind, visit, endpoint, endpoints, focused = false }: { data: DraftHistory; kind: DraftKind; visit: VisitDraft;
  endpoint: string; endpoints: SetupEndpoints; focused?: boolean }) {
  const [more, setMore] = useState<DraftSummary[]>([]);
  const [cursor, setCursor] = useState(data.nextCursor);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const all = [...data.items, ...more];
  const current = data.currentDraftId;
  const latest = all.find(row => row.id === current);
  async function nextPage() {
    if (!cursor || busy) return;
    setBusy(true);
    try {
      const page = await getDraftData<DraftHistory>(endpoint + '?' + new URLSearchParams({ cursor }));
      setMore([...more, ...page.items]);
      setCursor(page.nextCursor);
      setError('');
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section className={focused ? 'setup-step' : 'setup-panel'}>
    {focused ? <SetupHeading title="Bylaws draft history" lead="Open a saved draft or compare it with another draft." /> :
      <div className="draft-heading"><h2>Draft history</h2>{current &&
        <DraftLink visit={visit} route={{ view:'read',document:kind,draft:current }}>Open current draft</DraftLink>}</div>}
    {all.map(row => {
      const base = row.id === current ? row.parentDraftId : row.id;
      if (focused) return <article className="panel stack" key={row.id}>
        <div className="section-heading"><h2>Draft {row.draftNumber}</h2>{row.id === current && <DraftPill tone="positive">Current saved draft</DraftPill>}</div>
        <p>{row.note ?? (row.parentDraftId ? 'Saved by ' + row.savedBy : row.draftNumber > 1 ? 'Imported as the founding baseline.' : 'First saved draft.')}</p>
        <div className="local-nav"><DraftLink className="link" route={{view:'read',draft:row.id}} visit={visit}>Read exact draft</DraftLink>
          {base && current ? <DraftLink className="link" route={{view:'changes',from:base,to:current}} visit={visit}>Compare with another draft</DraftLink> :
            <button type="button" className="link" disabled>Compare with another draft</button>}</div>
      </article>;
      return <article className="draft-history-row" key={row.id}><div className="draft-heading"><h3>Draft {row.draftNumber}</h3>
        {row.id === current ? <DraftPill tone="positive">Current draft</DraftPill> : !row.parentDraftId && <DraftPill>{row.draftNumber > 1 ? 'Imported baseline' : 'Baseline'}</DraftPill>}</div>
        <p className="draft-meta">{row.savedBy}{row.sourceSuggestion ? ' · agent-assisted' : ''} · <time dateTime={row.savedAt}>
          {membershipDeadline(row.savedAt).replace(/, \d{4} at /, ', ')}</time>{row.parentDraftId && ` · From draft ${row.draftNumber - 1}`}</p>
        {row.note && <p>{row.note}</p>}
        <DraftHistoryScope row={row} endpoints={endpoints} />
        <div className="setup-actions"><DraftLink route={{ view: 'read', document: kind, draft: row.id }} visit={visit}>Read draft {row.draftNumber}</DraftLink>
          {base && current && <DraftLink route={{ view: 'changes', document: kind, from: base, to: current }} visit={visit}>
            Compare with {row.id === current ? 'draft ' + (row.draftNumber - 1) : latest ? 'draft ' + latest.draftNumber : 'current draft'}</DraftLink>}</div>
      </article>;
    })}
    {!all.length && <p>No drafts saved yet.</p>}
    {error && <p role="alert">{error}</p>}
    {cursor && <button className="text-action" type="button" disabled={busy} onClick={() => void nextPage()}>Load earlier drafts</button>}
    {focused && !cursor && (all.at(-1)?.draftNumber ?? 1) > 1 && <p className="note">The original numbering starts at Draft {all.at(-1)?.draftNumber}.</p>}
    {focused && <div className="actions"><DraftLink className="primary back-to-book" route={{}} visit={visit}>Back to Founding bylaws</DraftLink></div>}
  </section>;
}

function BookContents({ doc }: { doc: DraftContent }) {
  const heads = doc.sections.filter(section => !section.parentId || doc.sections.some(row => row.parentId === section.id));
  return <ol>{heads.map(section => <li key={section.id}><a href={'#' + section.id}>{section.label}</a></li>)}</ol>;
}

export function MarkdownSections({ document }: { document: DraftContent }) {
  const byOffset = new Map(document.sections.map(section => [section.startByte, section.id]));
  const anchors = new Map<number, string>();
  let offset = 0;
  for (const [line, text] of (document.bodyMarkdown.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) ?? []).entries()) {
    const id = byOffset.get(offset);
    if (id) anchors.set(line, id);
    offset += encodeBody(text).byteLength;
  }
  return <div className="draft-reader-section" dangerouslySetInnerHTML={{ __html: renderBookMarkdown(document.bodyMarkdown, 'founding-', { sectionAnchors: anchors }).html }} />;
}

function FullDraft({ snapshot, kind, visit }: { snapshot: Snapshot; kind: DraftKind; visit: VisitDraft }) {
  const { draft, document, votingRules } = snapshot;
  useEffect(() => {
    const hash = location.hash.slice(1);
    if (/^clause_[A-Za-z0-9_-]+$/.test(hash)) window.document.getElementById(hash)?.scrollIntoView({ block: 'nearest' });
  }, [draft.id]);
  return <div className="draft-grid">
    <aside className="draft-outline draft-desktop-contents"><h3>Contents</h3><BookContents doc={document} /></aside>
    <section className="setup-panel draft-book">
      <div className="draft-heading"><h2>Draft {draft.draftNumber}</h2>{draft.parentDraftId &&
        <DraftLink route={{ view: 'changes', document: kind, from: draft.parentDraftId, to: draft.id }} visit={visit}>Compare with draft {draft.draftNumber - 1}</DraftLink>}</div>
      <details className="draft-mobile-contents"><summary>Contents</summary><BookContents doc={document} /></details>
      <div className="draft-book-scroll" tabIndex={0} aria-label={`Complete Draft ${draft.draftNumber}`}><MarkdownSections document={document} /></div>
      {votingRules && <details><summary>Voting rules</summary><PolicyRules rules={votingRules} /></details>}
    </section>
  </div>;
}

export function PolicyRules({ rules }: { rules: NonNullable<Snapshot['votingRules']> }) {
  const { aggregation } = rules;
  const threshold = (value: { comparison: string; basisPoints: number }) =>
    (value.comparison === 'at_least' ? 'At least ' : 'More than ') + value.basisPoints / 100 + '%';
  return <div><p>{aggregation.method === 'chamber_consent' ? 'Chamber consent' : 'Weighted chamber shares'}</p>
    {aggregation.method === 'weighted_class_share' ? <p>Combined approval {threshold(aggregation.approval)} · {aggregation.requireAllClassQuorums ? 'All chamber quorums required' : 'Any weighted chamber quorum'}</p>
      : <p>Required consent: {aggregation.requiredClasses.join(', ')}</p>}
    <ul>{rules.chambers.map(chamber => <li key={chamber.class}><strong>{chamber.class}</strong> · Approval {threshold(chamber.approval)}
      {' · Quorum ' + threshold(chamber.quorum) + ' · ' + chamber.quorumBy.replaceAll('_', ' ') + ' · ' + chamber.approvalDenominator.replaceAll('_', ' ')}
      {' · ' + chamber.weightBy.replaceAll('_', ' ')}
      {aggregation.method === 'weighted_class_share' && ' · Relative weight ' + (aggregation.classWeights.find(row => row.class === chamber.class)?.weight ?? '0')}</li>)}</ul>
    <p>{[rules.multiClass, rules.tallyVisibility, rules.effectiveTiming].map(value => value.replaceAll('_', ' ')).join(' · ')} · {rules.allowAbstention ? 'Abstention allowed' : 'Abstention unavailable'}</p>
  </div>;
}

export function WordingPair({ before, after, oldLabel, newLabel, edits }: { before: string; after: string;
  oldLabel: string; newLabel: string; edits?: Change[] }) {
  const diff = edits ?? diffWordsWithSpace(before, after);
  return <div className="draft-panes">{([{ isNew: false, label: oldLabel }, { isNew: true, label: newLabel }]).map(({ isNew, label }) =>
    <section key={label}><h3>{label}</h3><p className="draft-diff-wording">{diff.filter(part => isNew ? !part.removed : !part.added).map((part, index) =>
      part.added ? <ins key={index}>{part.value}</ins> : part.removed ? <del key={index}>{part.value}</del> : part.value)}</p></section>)}</div>;
}

export function excerptChanges(...wording: string[]) {
  const texts = wording.map(text => text.trimEnd().replace(/^\*\*\d+(?:\.\d+)+ [^*]+\*\*\s*/, ''));
  const prefix = texts.reduce((left, right) => {
    let index = 0;
    while (index < left.length && left[index] === right[index]) index++;
    return left.slice(0, index);
  });
  if (prefix.length < 240) return { texts, context: '' };
  const endings = [...prefix.matchAll(/(?:[.!?][”\"]?\s+|\n\n+)/g)];
  const previous = endings.at(-2);
  if (!previous) return { texts, context: '' };
  const end = previous.index + previous[0].length;
  return { texts: texts.map(text => text.slice(end)), context: prefix.slice(0, end).trim() };
}

function Comparison({ data, from, to, choices, kind, visit, loadMore }: {
  data: DraftComparison; from: Snapshot; to: Snapshot; choices: DraftSummary[]; kind: DraftKind; visit: VisitDraft; loadMore?: () => void;
}) {
  const [all, setAll] = useState(false);
  const filtered = data.sections.filter(section => all || section.change !== 'unchanged' || section.moved || section.renumbered);
  const [active, setActive] = useState(filtered[0]?.sectionId);
  const [showIndex, setShowIndex] = useState(false);
  const index = filtered.findIndex(item => item.sectionId === active);
  const current = filtered[index] ?? filtered[0];
  const affected = data.sections.filter(section => section.change !== 'unchanged' || section.moved || section.renumbered);
  const sections = new Map([...from.document.sections, ...to.document.sections].map(section => [section.id, section]));
  const article = (change: SectionChange) => {
    let row = change.after ?? change.before!;
    while (row.parentId && sections.has(row.parentId)) row = sections.get(row.parentId)!;
    return row.id;
  };
  const groups = Map.groupBy(filtered, article);
  const counts = Map.groupBy(affected, article);
  const label = (change: SectionChange) => clauseLabel((change.after ?? change.before)?.label);
  const working = current ? excerptChanges(current.before ? sectionText(from.document.bodyMarkdown, current.before) : '',
    current.after ? sectionText(to.document.bodyMarkdown, current.after) : '') : undefined;
  const numbered = data.sections.filter(section => /^\d+\.\d+ /.test((section.after ?? section.before)!.label));
  const count = (word: SectionChange['change']) => affected.filter(row => row.change === word).length;
  const pick = (change: SectionChange) => setActive(change.sectionId);
  const select = (oldId: string, newId: string) => visit({ view: 'changes', document: kind, from: oldId, to: newId });
  return <>
    <section className="setup-panel"><h2>Compare drafts</h2><div className="draft-filters">
      <label className="setup-field">Compare from<select value={from.draft.id} onChange={e => select(e.target.value, to.draft.id)}>
        {choices.map(row => <option key={row.id} value={row.id}>Draft {row.draftNumber}</option>)}</select></label>
      <label className="setup-field">Compare to<select value={to.draft.id} onChange={e => select(from.draft.id, e.target.value)}>
        {choices.map(row => <option key={row.id} value={row.id}>Draft {row.draftNumber}</option>)}</select></label>
      <label className="setup-field">Show<select value={all ? 'all' : 'changed'} onChange={e => setAll(e.target.value === 'all')}>
        <option value="changed">Changed sections</option><option value="all">All sections</option></select></label>
    </div>
    <p><strong>{affected.length} changed sections across {counts.size} articles</strong> · {count('changed')} edited · {count('added')} added
      {count('removed') > 0 && ` · ${count('removed')} removed`}
      {affected.some(row => row.renumbered) && ` · ${affected.filter(row => row.renumbered).length} renumbered`} · {(numbered.length ? numbered : data.sections).filter(row => row.change === 'unchanged' && !row.moved && !row.renumbered).length} unchanged</p>
    {loadMore && <button className="text-action" type="button" onClick={loadMore}>Load earlier drafts in selectors</button>}
    {data.titleChanged && <p>Title changed to {to.document.title}</p>}{data.summaryChanged && <p>Summary changed to {to.document.summary}</p>}
    {data.rulesChanged && from.votingRules && to.votingRules && <details><summary>Voting rules changed</summary><div className="draft-panes">
      <section><h3>Draft {from.draft.draftNumber}</h3><PolicyRules rules={from.votingRules} /></section>
      <section><h3>Draft {to.draft.draftNumber}</h3><PolicyRules rules={to.votingRules} /></section></div></details>}
    </section>
    {current && <div className="draft-grid"><aside className="draft-outline" aria-label="Changed articles">
      <h3 className="draft-wide-label">Changed articles</h3><button className="text-action draft-compact-toggle" type="button" aria-expanded={showIndex} onClick={() => setShowIndex(!showIndex)}>Changed articles · {groups.size}</button>
      <div className={showIndex ? 'draft-article-rows show' : 'draft-article-rows'}>{[...groups].map(([id, items]) => <details key={id} open={items.some(item => item.sectionId === current.sectionId) || undefined}>
        <summary><span>{articleLabel(sections.get(id)?.label)}</span><DraftPill>{items.length}</DraftPill></summary><ul>{items.map(item => <li key={item.sectionId}>
          <button type="button" className="text-action" aria-current={item.sectionId === current.sectionId ? 'location' : undefined}
            onClick={() => { pick(item); setShowIndex(false); }}>{label(item)}</button><DraftPill>{item.change.replace(/^./, letter => letter.toUpperCase())}</DraftPill></li>)}</ul></details>)}</div>
    </aside><section className="setup-panel" aria-label="Compared wording"><p className="draft-meta">{articleLabel(sections.get(article(current))?.label)}</p>
      <div className="draft-heading"><h2>{label(current)}</h2><DraftPill tone={current.change === 'added' ? 'positive' : ''}>
        {current.change === 'unchanged' && current.renumbered ? 'Renumbered' : current.change.replace(/^./, letter => letter.toUpperCase())}
        {current.moved ? ' · moved' : ''}</DraftPill></div>
      <p className="draft-meta">{all ? 'Section' : 'Changed section'} {filtered.indexOf(current) + 1} of {filtered.length}</p>
      {working?.context && <details><summary>Show unchanged wording in {label(current)?.split(' ')[0]}</summary><p>{working.context}</p></details>}
      <WordingPair before={working!.texts[0]} after={working!.texts[1]} oldLabel={`Draft ${from.draft.draftNumber}`} newLabel={`Draft ${to.draft.draftNumber}`} />
      <div className="setup-actions">{filtered.indexOf(current) > 0 && <button className="text-action" type="button" onClick={() => pick(filtered[filtered.indexOf(current) - 1])}>Previous change</button>}
        {filtered.indexOf(current) < filtered.length - 1 && <button className="text-action" type="button" onClick={() => pick(filtered[filtered.indexOf(current) + 1])}>Next change</button>}
        <DraftLink visit={visit} route={{ view: 'read', document: kind, draft: current.after ? to.draft.id : from.draft.id, section: current.sectionId }}>Read in full document</DraftLink></div>
    </section></div>}
  </>;
}

export function DraftReader({ endpoints, route, visit }: { endpoints: SetupEndpoints; route: DraftRoute; visit: VisitDraft }) {
  const kind = route.document ?? 'bylaws';
  const path = historyUrl(endpoints, kind);
  const history = useDraftResource<DraftHistory>(path);
  const [extra, setExtra] = useState<{ kind: DraftKind; items: DraftSummary[]; cursor: string | null }>();
  const readId = route.draft ?? history.data?.currentDraftId ?? undefined;
  const toId = route.to ?? history.data?.currentDraftId ?? undefined;
  const fromId = route.from ?? history.data?.items.find(row => row.id === toId)?.parentDraftId ?? undefined;
  const snapshot = useDraftResource<Snapshot>(route.view !== 'changes' && readId ? readDraftUrl(endpoints, kind, readId) : undefined);
  const from = useDraftResource<Snapshot>(route.view === 'changes' && fromId ? readDraftUrl(endpoints, kind, fromId) : undefined);
  const to = useDraftResource<Snapshot>(route.view === 'changes' && toId ? readDraftUrl(endpoints, kind, toId) : undefined);
  const compare = useDraftResource<DraftComparison>(route.view === 'changes' && fromId && toId ? comparisonUrl(endpoints, kind, fromId, toId) : undefined);
  const current = history.data?.items[0];
  const title = snapshot.data?.document.title ?? to.data?.document.title ?? current?.title ?? kindLabel(kind);

  async function moreChoices() {
    const cursor = extra?.kind === kind ? extra.cursor : history.data?.nextCursor;
    if (!cursor) return;
    const page = await getDraftData<DraftHistory>(path + '?' + new URLSearchParams({ cursor }));
    setExtra({ kind, cursor: page.nextCursor, items: [...(extra?.kind === kind ? extra.items : []), ...page.items] });
  }
  if (kind === 'bylaws' && route.view === 'history') return history.data
    ? <DraftTimeline key={path} data={history.data} kind={kind} visit={visit} endpoint={path} endpoints={endpoints} focused />
    : <DraftStatus error={history.error} retry={history.retry} back={visit} />;
  return <div className="founding-draft-flow book-draft-flow">
    <DraftLink visit={visit} route={{}}>← Back to founding documents</DraftLink>
    <div className="draft-heading"><h1>{title}</h1><DraftPill tone="positive">Founding draft</DraftPill></div>
    <p className="setup-lead">Private to the founding setup{(snapshot.data ?? to.data)?.document.sections.some(row => /^Article /.test(row.label)) &&
      ` · ${(snapshot.data ?? to.data)!.document.sections.filter(row => /^Article /.test(row.label)).length} articles`}{current && ` · Draft ${current.draftNumber} is current`}</p>
    <nav className="draft-tabs" aria-label="Draft views">{(['read', 'changes', 'history'] as const).map((view, index) =>
      <DraftLink key={view} visit={visit} route={{ view, document: kind, draft: view === 'read' ? readId : undefined }}
        current={route.view === view}>{['Full document', 'Changes', 'Draft history'][index]}</DraftLink>)}</nav>
    {route.view === 'history' ? history.data ? <DraftTimeline key={path} data={history.data} kind={kind} visit={visit} endpoint={path} endpoints={endpoints} /> :
      <DraftStatus error={history.error} retry={history.retry} back={visit} />
      : route.view === 'read' ? snapshot.data ? <FullDraft snapshot={snapshot.data} kind={kind} visit={visit} />
        : history.data && !readId ? <p>No draft saved yet.</p> : <DraftStatus error={snapshot.error ?? history.error} retry={snapshot.retry} back={visit} />
      : compare.data && from.data && to.data ? <Comparison key={fromId + ':' + toId} data={compare.data} from={from.data} to={to.data} kind={kind} visit={visit}
        choices={[...new Map([...history.data?.items ?? [], ...extra?.kind === kind ? extra.items : [], from.data.draft, to.data.draft].map(row => [row.id, row])).values()]}
        loadMore={(extra?.kind === kind ? extra.cursor : history.data?.nextCursor) ? () => void moreChoices().catch(() => {}) : undefined} />
      : history.data && !fromId ? <p>Save two drafts to compare them. <a href={foundingDocumentsPath}>Back to founding documents</a></p>
        : <DraftStatus error={compare.error ?? from.error ?? to.error ?? history.error} retry={() => { compare.retry(); from.retry(); to.retry(); }} back={visit} />}
  </div>;
}
