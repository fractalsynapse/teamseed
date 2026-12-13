import { Fragment, useState, type ReactNode } from 'react';
import type { FoundingAdmission, FoundingChamber, SetupEditing } from '../../../founding/src/model.ts';
import type { SectionLink } from '../../../founding/src/redesign-model.ts';
import type { Snapshot } from '../../../founding/src/draft-model.ts';
import { sectionText } from '../../../founding/src/section-layout.ts';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import { useDraftResource } from './useDraftResource.ts';
import { type SetupEndpoints, readDraftUrl } from './draft-browser.ts';
import { DraftPill, WordingPair } from './DraftReader.tsx';
import { SetupActions, SetupHeading, type SaveDraft } from './setup-controls.tsx';

function Admission({ chamber, update, title }: { chamber: FoundingChamber; update: (admission?: FoundingAdmission) => void;
  title: (link: SectionLink) => string }) {
  const choice = chamber.admission;
  const available = chamber.bylawSections ?? [];
  const source = choice?.bylawSection ?? available[0];
  return <details className="fold"><summary>Admission process</summary>
    <div className="stack">
      <label className="field">Admission process<select value={choice?.kind ?? ''} onChange={e => {
        if (!source || !e.target.value) return update();
        update(e.target.value === 'human_review' ? { kind: 'human_review', bylawSection: source, authorityLabel: '',
          initialReviewer: 'founding_administrator', requiresDecision: false } : { kind: 'connected_system', bylawSection: source, sourceLabel: '' });
      }}><option value="">Set up later</option><option value="human_review" disabled={!source}>Human review</option>
        <option value="connected_system" disabled={!source}>Connected system</option></select></label>
      {choice && <label className="field">Admission bylaw section<select value={choice.bylawSection.sectionId} onChange={e => {
        const link = available.find(item => item.sectionId === e.target.value);
        if (link) update({...choice, bylawSection:link});
      }}>{available.map(link => <option key={link.sectionId} value={link.sectionId}>{title(link)}</option>)}</select></label>}
      {choice?.kind === 'human_review' && <>
        <label className="field">Authorized role or body<input required value={choice.authorityLabel}
          onChange={e => update({...choice,authorityLabel:e.target.value})} /></label>
        <p>The founding administrator will be the initial reviewer. Continue only if they hold the designated authority.</p>
        <label className="setup-check"><input type="checkbox" checked={choice.requiresDecision}
          onChange={e => update({...choice,requiresDecision:e.target.checked})} /> Require a recorded governance decision</label>
      </>}
      {choice?.kind === 'connected_system' && <label className="field">Intended system<input required value={choice.sourceLabel}
        onChange={e => update({...choice,sourceLabel:e.target.value})} /></label>}
    </div>
  </details>;
}

export function Chambers({ saved, endpoints, save, back, busy, dirty, help }: { saved: SetupEditing; endpoints: SetupEndpoints; save: SaveDraft;
  back: () => void; busy: boolean; dirty: () => void; help?: ReactNode }) {
  const [chambers, setChambers] = useState(saved.draft.chambers);
  const [selected, select] = useState(chambers[0]?.class);
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState('');
  const [read, setRead] = useState<SectionLink>();
  const chamber = chambers.find(row => row.class === selected);
  const book = saved.draft.bylaws;
  const id = saved.documentDrafts.bylaws;
  const draft = useDraftResource<Snapshot>(id ? readDraftUrl(endpoints, 'bylaws', id) : undefined);
  const old = useDraftResource<Snapshot>(read && read.bylawsDraftId !== id ? readDraftUrl(endpoints, 'bylaws', read.bylawsDraftId) : undefined);
  const links = chamber?.bylawSections ?? [];
  const show = book?.sections.find(row => row.id === read?.sectionId);
  const historical = old.data?.document.sections.find(row => row.id === read?.sectionId);
  const terms = query.toLowerCase().replaceAll('§','').trim().split(/\s+/);
  const matches = book?.sections.filter(row => ['article','section'].includes(row.entryKind) && terms.every(term =>
    row.label.toLowerCase().includes(term)) && !links.some(link => link.sectionId === row.id && link.bylawsDraftId === id)) ?? [];
  function patch(value: Partial<FoundingChamber>) {
    setChambers(items => items.map(item => item.class === selected ? { ...item, ...value } : item)); dirty();
  }
  function changeLinks(next: SectionLink[]) {
    const citation = chamber?.admission && next.find(link => link.sectionId === chamber.admission!.bylawSection.sectionId);
    patch({ bylawSections:next, admission: chamber?.admission && citation ? { ...chamber.admission, bylawSection:citation } : undefined});
  }
  function addSection(sectionId: string) {
    if (!id) return;
    const next = [...links.filter(item => item.sectionId !== sectionId), {sectionId, bylawsDraftId:id}];
    changeLinks(next); setPicker(false); setQuery(''); setRead(undefined);
  }
  function title(link: SectionLink) {
    const label = book?.sections.find(row => row.id === link.sectionId)?.label ?? historical?.label;
    return label ? label.replace(/^(\d+\.)/, '§$1') : 'Earlier bylaw section';
  }
  const ready = chambers.length > 0 && chambers.every(row => row.name.trim() && row.bylawSections?.length &&
    row.bylawSections.every(link => link.bylawsDraftId === id) && (row.admission?.kind === 'human_review' ? row.admission.authorityLabel.trim()
      : row.admission?.kind === 'connected_system' ? row.admission.sourceLabel.trim() : true));

  return <section className="setup-step">
    <SetupHeading title="Chambers" lead="Create the stakeholder groups and link each one to its governing bylaw sections." help={help}>
      {draft.data && <DraftPill tone="positive">Bylaws · Draft {draft.data.draft.draftNumber}</DraftPill>}
    </SetupHeading>
    <form className="setup-step" onSubmit={e => {e.preventDefault(); if (ready) save({...saved.draft,chambers});}}>
      <div className="book chamber-grid"><aside className="outline chamber-list"><div className="outline-head"><h2>Your chambers</h2></div>
        <ul>{chambers.map(row => <li key={row.class} className={row.class === selected ? 'selected' : undefined}>
          <button type="button" aria-current={row.class === selected ? 'true' : undefined} onClick={() => {select(row.class);setPicker(false);setRead(undefined);}}>
            <strong>{row.name || 'New chamber'}</strong>{row.bylawSections?.[0] && <small>{title(row.bylawSections[0])}</small>}</button>
        </li>)}</ul>
        <button type="button" className="link" onClick={() => {
          const key = 'ch_' + crypto.randomUUID();
          setChambers([...chambers,{class:key,name:''}]);select(key);setRead(undefined);setPicker(false);dirty();
        }}>+ Add chamber</button>
      </aside>
        {chamber && <section className="panel stack"><div className="section-heading"><h2>{chamber.name || 'New chamber'}</h2>
          <DraftPill tone="positive">{links.length} linked {links.length === 1 ? 'section' : 'sections'}</DraftPill></div>
          <label className="field">Chamber name<input required value={chamber.name} maxLength={240} onChange={e => patch({name:e.target.value})} /></label>
          <div className="stack"><h3>Bylaw sections</h3>
            <ul className="plain-list">{links.map(link => <li key={link.sectionId}><strong>{title(link)}</strong>
              <span>{link.bylawsDraftId !== id && <DraftPill tone="attention">Review required</DraftPill>}
                <button type="button" className="link" onClick={() => setRead(link)}>Read</button>
                <button type="button" className="link danger" onClick={() => changeLinks(links.filter(item => item.sectionId !== link.sectionId))}>Remove</button></span>
            </li>)}</ul>
            <button type="button" className="secondary" onClick={() => setPicker(!picker)}>+ Link a section</button>
            {picker && <div className="picker stack"><label className="field">Search bylaw sections<input autoFocus value={query}
              onChange={e => setQuery(e.target.value)} /></label>
              {matches.length ? matches.slice(0, 8).map(row => {
                const article = book?.sections.find(item => item.id === row.parentId && item.entryKind === 'article');
                return <Fragment key={row.id}><div className="picker-match"><strong>{title({bylawsDraftId:id!,sectionId:row.id})}</strong>
                  <button type="button" className="primary" onClick={() => addSection(row.id)}>Link section</button></div>
                  {article && draft.data && <p>Found in Article {article.displayNumber} · Draft {draft.data.draft.draftNumber}</p>}</Fragment>;
                })
                : <p>No matching sections.</p>}
            </div>}
            {read && <section className="panel stack" aria-label="Linked bylaw section"><h3>{title(read)}</h3>
              {historical && old.data ? <><WordingPair oldLabel="Previously linked wording" newLabel="Current wording"
                before={sectionText(old.data.document.bodyMarkdown,historical)} after={show && book ? sectionText(book.bodyMarkdown,show) : ''} />
                {show && <button type="button" className="primary" onClick={() => addSection(show.id)}>Confirm current section</button>}</>
                : show && book && <div dangerouslySetInnerHTML={{__html: renderBookMarkdown(sectionText(book.bodyMarkdown,show)).html}} />}
              <button type="button" className="link" onClick={() => setRead(undefined)}>Close section</button>
            </section>}
          </div>
          <Admission chamber={chamber} update={admission => patch({admission})} title={title} />
          <button type="button" className="link danger" onClick={() => {
            if (!window.confirm('Remove this chamber from setup?')) return;
            const next = chambers.filter(row => row.class !== selected);
            setChambers(next);select(next[0]?.class);dirty();
          }}>Remove chamber</button>
        </section>}
      </div>
      <SetupActions busy={busy || !ready} back={back} backLabel="Back to bylaws" />
    </form>
  </section>;
}
