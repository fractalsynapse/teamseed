import { useState, type ReactNode } from 'react';
import type { SetupEditing } from '../../../founding/src/model.ts';
import { FoundingMarkdown } from './FoundingMarkdown.tsx';
import { SetupActions, SetupHeading, type SaveDraft } from './setup-controls.tsx';

export function Purpose({ saved, save, busy, dirty, help, templateImported }: { saved: SetupEditing; save: SaveDraft; busy: boolean; dirty: () => void; help?: ReactNode; templateImported?: boolean }) {
  const initial = saved.draft.purposeAndObjectives;
  const [name, setName] = useState(saved.draft.organizationName ?? '');
  const [purpose, setPurpose] = useState(initial?.bodyMarkdown ?? '');
  const [objectives, setObjectives] = useState(initial?.objectives ?? []);
  const [open, setOpen] = useState(initial?.objectives[0]?.id);
  const [removed, setRemoved] = useState<{ item: typeof objectives[number]; index: number }>();
  const filled = name.trim() && purpose.trim() && objectives.every(item => item.title.trim() && item.bodyMarkdown.trim());
  const form = <form className="setup-step" onSubmit={event => {
      event.preventDefault();
      if (filled) save({ ...saved.draft, organizationName: name, purposeAndObjectives: { bodyMarkdown: purpose, objectives } });
    }}>
      <label className="field organization-name">Cooperative name<input required maxLength={240} value={name} onChange={e => {setName(e.target.value); dirty();}} /></label>
      <section className="stack"><h2>Purpose</h2><FoundingMarkdown label="Purpose wording" value={purpose} before={initial?.bodyMarkdown}
        update={text => {setPurpose(text); dirty();}} /></section>
      <section className="stack">
        <div className="section-heading"><div><h2>Core objectives</h2>
          <p>Include public benefit objectives if they apply to your cooperative.</p></div>
          <button className="secondary" type="button" onClick={() => {
            const id = 'founding_objective_' + crypto.randomUUID();
            setObjectives([...objectives, {id, title:'', bodyMarkdown:''}]); setOpen(id); dirty();
          }}>+ Add objective</button>
        </div>
        {removed && <p className="note" role="status">Removed {removed.item.title || 'the new objective'}. <button type="button" className="link" onClick={() => {
          setObjectives([...objectives.slice(0, removed.index), removed.item, ...objectives.slice(removed.index)]);
          setRemoved(undefined); dirty();
        }}>Undo removal</button></p>}
        <div className="objective-list">{objectives.map((item, index) => {
          const expanded = open === item.id;
          const patch = (value: Partial<typeof item>) => { setObjectives(list => list.map(row => row.id === item.id ? {...row, ...value} : row)); dirty(); };
          return <section className="objective" key={item.id}>
            <h3><button className="objective-bar" type="button" aria-expanded={expanded} aria-controls={item.id}
              onClick={() => setOpen(expanded ? undefined : item.id)}><span>{item.title || 'New objective'}</span>
              <span>{expanded ? 'Hide editor' : 'Open editor'}</span></button></h3>
            <div className="objective-body stack" id={item.id} hidden={!expanded}>
              <label className="field">Objective title<input value={item.title} maxLength={240} onChange={event => patch({title:event.target.value})} /></label>
              <FoundingMarkdown label={(item.title || 'New objective') + ' wording'} before={initial?.objectives.find(row => row.id === item.id)?.bodyMarkdown}
                value={item.bodyMarkdown} update={bodyMarkdown => patch({bodyMarkdown})} />
              <button type="button" className="link danger" onClick={() => {
                setRemoved({item,index}); setObjectives(objectives.filter(row => row.id !== item.id)); dirty();
              }}>Remove objective</button>
            </div>
          </section>;
        })}</div>
      </section>
      <SetupActions busy={busy || !filled} />
    </form>;
  return <section className="setup-step">
    <SetupHeading title="Purpose & objectives" lead="Write why your cooperative exists and what it is working toward." help={help} />
    {templateImported ? <>
      <div className="setup-note" role="status">
        <strong>Template added to your founding draft</strong>
        <p>Bylaws, chamber references, and voting rules are ready to edit.</p>
      </div>
      <div className="setup-template-purpose">
        {form}
        <aside className="setup-panel" aria-labelledby="template-inputs-heading">
          <h2 id="template-inputs-heading">Founding inputs</h2>
          <dl className="xml-setup-records">
            <div><dt>Bylaws</dt><dd>{saved.draft.bylaws?.title}</dd></div>
            <div><dt>Voting rules</dt><dd>Review the imported rules in Voting policy.</dd></div>
            <div><dt>Chambers</dt><dd>{saved.draft.chambers.map(chamber => chamber.name).join(', ')}</dd></div>
          </dl>
          {saved.draft.chambers.some(chamber => chamber.bylawSections?.length) && <details>
            <summary>Linked bylaw sections</summary>
            <ul>{saved.draft.chambers.flatMap(chamber => (chamber.bylawSections ?? []).flatMap(link => {
              const section = saved.draft.bylaws?.sections.find(item => item.id === link.sectionId);
              return section ? [<li key={chamber.class + '/' + section.id}>{chamber.name} · {section.label}</li>] : [];
            }))}</ul>
          </details>}
        </aside>
      </div>
    </> : form}
  </section>;
}
