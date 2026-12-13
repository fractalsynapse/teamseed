import { useEffect, useMemo, useState } from 'react';
import type { AdmissionConfiguration } from '../../../access/src/membership/admission-policy.ts';
import type { getManagedChamber } from '../../../access/src/membership/chamber-registry.ts';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import { bylawSectionLabel } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import './page-styles/people-memberships.css';

type Chamber = Awaited<ReturnType<typeof getManagedChamber>>;
type Bylaw = { documentId: string; versionId: string; title: string; number: number; bodyMarkdown: string };
type Mode = 'later' | 'human_review' | 'connected_system';
export type ChamberAdmissionEndpoints = { documents: string; edition: string; holder: string; people: string; organizations: string };

export function ChamberAdmissionSettings({ chamber, endpoint, endpoints, csrf, save, focused }: {
  chamber: Chamber; endpoint: string; endpoints: ChamberAdmissionEndpoints; csrf: string; save: (row: Chamber) => void;
  focused?: boolean;
}) {
  const admission = chamber.admission;
  const bylaw = admission?.bylaw;
  const manual = admission?.state === 'human_review' && 'reviewerIds' in admission ? admission : undefined;
  const connected = admission?.state === 'connected_system' && 'connection' in admission ? admission.connection : undefined;
  const [mode, setMode] = useState<Mode>(manual ? 'human_review' : connected ? 'connected_system' : 'later');
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<{ id: string; listedEdition: { versionId: string }; title: string }[]>([]);
  const [edition, setEdition] = useState<Bylaw>();
  const first = admission && 'firstAdmissionBylaw' in admission ? admission.firstAdmissionBylaw : undefined;
  const firstClosed = admission && 'firstAdmissionClosed' in admission && admission.firstAdmissionClosed;
  const [firstSectionId, setFirstSectionId] = useState(first?.sectionId ?? '');
  const [sectionId, setSectionId] = useState(bylaw?.sectionId ?? '');
  const [authorityLabel, setAuthorityLabel] = useState(manual?.authorityLabel ?? '');
  const [reviewerIds, setReviewers] = useState<string[]>(manual?.reviewerIds ?? []);
  const [reviewerNames, setReviewerNames] = useState<Record<string, string>>({});
  const [peopleQuery, setPeopleQuery] = useState('');
  const [people, setPeople] = useState<{ id: string; displayName: string }[]>([]);
  const [requiresDecision, setRequiresDecision] = useState(manual?.requiresDecision ?? false);
  const [connectionId, setConnectionId] = useState(connected?.id ?? '');
  const [loadError, setLoadError] = useState('');
  const write = useBrowserOperation(csrf);
  const headings = useMemo(() => edition ? renderBookMarkdown(edition.bodyMarkdown).headings : [], [edition]);

  async function openEdition(documentId: string, versionId: string, retainSection = false) {
    setLoadError('');
    try {
      const response = await fetch(endpoints.edition.replace('{documentId}', documentId).replace('{versionId}', versionId));
      if (!response.ok) throw new Error();
      const result = await response.json();
      setEdition({ ...result, versionId });
      if (!retainSection) { setSectionId(''); setFirstSectionId(''); }
    } catch { setLoadError('The selected bylaw edition is unavailable.'); }
  }
  useEffect(() => { if (bylaw) void openEdition(bylaw.documentId, bylaw.versionId, true); }, [bylaw?.path]);

  async function lookup(path: string, params: URLSearchParams) {
    setLoadError('');
    try {
      const response = await fetch(path + '?' + params);
      if (!response.ok) throw new Error();
      return (await response.json()).items;
    } catch { setLoadError('The lookup is temporarily unavailable.'); return []; }
  }
  useEffect(() => {
    if (!first || !manual?.reviewerIds.length) return;
    let current = true;
    void Promise.all(manual.reviewerIds.map(async id => {
      const response = await fetch(endpoints.people + '?' + new URLSearchParams({ purpose: 'filter', participantId: id }));
      const item = response.ok ? (await response.json()).items.find((person: { id: string }) => person.id === id) : undefined;
      return [id, item?.displayName ?? id];
    })).then(items => { if (current) setReviewerNames(Object.fromEntries(items)); }).catch(() => {});
    return () => { current = false; };
  }, [chamber.revision, endpoints.people]);
  const valid = mode === 'later' || Boolean(edition && sectionId && (mode === 'human_review'
    ? authorityLabel.trim() && reviewerIds.length : connectionId));
  async function update() {
    if (!valid) return;
    const citation = edition && { documentId: edition.documentId, versionId: edition.versionId, sectionId };
    const firstCitation = firstSectionId === first?.sectionId ? first : citation && { ...citation, sectionId: firstSectionId };
    const firstSelection = firstCitation && { documentId: firstCitation.documentId, versionId: firstCitation.versionId,
      sectionId: firstCitation.sectionId };
    const admission: AdmissionConfiguration = !citation || mode === 'later' ? null : mode === 'human_review'
      ? { kind: mode, bylaw: citation, authorityLabel, reviewerIds, requiresDecision,
        ...(requiresDecision && firstSectionId && { firstAdmissionBylaw: firstSelection }) }
      : { kind: mode, bylaw: citation, connectionId };
    await write.submit<Chamber>(endpoint, { expectedRevision: chamber.revision, admission }, save, 'PATCH');
  }
  const founding = mode === 'human_review' && requiresDecision;
  return <div className={first ? 'people-split people-authority-columns' : undefined}>
    <section className={first ? 'people-panel people-authority-panel' : 'organization-panel'}><div><h2>Chamber admissions</h2>
    <p>{admission?.state === 'connection_required' && 'sourceLabel' in admission
      ? `${admission.sourceLabel} needs a connection before it can submit eligibility.`
      : admission?.state === 'unconfigured' ? 'Admissions not set up.' : 'Use the governing bylaws to choose who can record an admission.'}</p></div>
    <form className={first ? 'people-editor-form' : undefined} onSubmit={event => { event.preventDefault(); void update(); }}>
      <label className={first ? "people-field" : "organization-field"}>Who admits members?<select value={mode} onChange={event => setMode(event.target.value as Mode)}>
        <option value="later">Set up later</option><option value="human_review">Human review</option><option value="connected_system">Connected system</option>
      </select></label>
      {mode !== 'later' && <div className={first ? 'people-callout' : undefined}>
        <details open={!first || undefined}><summary>{first ? 'Admission bylaw' : 'Choose admission bylaw'}</summary>
          <label className="organization-field">Find bylaws<input value={query} onChange={event => setQuery(event.target.value)} /></label>
          <button type="button" className="secondary-action editorial-button" onClick={async () => setOptions(
            await lookup(endpoints.documents, new URLSearchParams({ types: 'bylaw', edition: 'effective', ...(query.trim() && { q: query.trim() }) })))}>Find bylaws</button>
          {options.length > 0 && <ul>{options.map(option => <li key={option.id}><button className="text-action" type="button"
            onClick={() => void openEdition(option.id, option.listedEdition.versionId)}>{option.title}</button></li>)}</ul>}
          {edition && <label className="organization-field">Bylaw section<select value={sectionId} onChange={event => setSectionId(event.target.value)}>
            <option value="">Choose a section</option>{headings.map(section => <option key={section.id} value={section.id}>{section.title}</option>)}
          </select></label>}
        </details>
        {bylaw && <><small>{bylawSectionLabel(bylaw, edition?.versionId === bylaw.versionId ? edition.title : undefined)}</small>
          <a href={bylaw.path}>Read section</a></>}
      </div>}
      {mode === 'human_review' && <>
        <label className={first ? "people-field" : "organization-field"}>Authorized role or body<input value={authorityLabel} onChange={event => setAuthorityLabel(event.target.value)} /></label>
        <div className={first ? 'people-callout' : undefined}>
          <details open={!first || undefined}><summary>{first ? reviewerIds.length === 1 ? 'Assigned reviewer' : 'Assigned reviewers'
            : 'Choose reviewers'}</summary>
            <label className="organization-field">Find reviewers<input value={peopleQuery} onChange={event => setPeopleQuery(event.target.value)} /></label>
            <button type="button" className="secondary-action editorial-button" onClick={async () => setPeople(
              await lookup(endpoints.people, new URLSearchParams({ purpose: 'filter', ...(peopleQuery.trim() && { q: peopleQuery.trim() }) })))}>Find reviewers</button>
            {people.map(person => <label className="organization-option" key={person.id}><input type="checkbox" checked={reviewerIds.includes(person.id)}
              onChange={event => setReviewers(current => event.target.checked ? [...current, person.id] : current.filter(id => id !== person.id))} />{person.displayName}</label>)}
            <p>{reviewerIds.length} {reviewerIds.length === 1 ? 'reviewer' : 'reviewers'} selected</p>
          </details>
          {first && <ul className="people-reviewers">{reviewerIds.map(id => {
            const reviewer = people.find(person => person.id === id)?.displayName ?? reviewerNames[id];
            return <li key={id}><small>{reviewer && reviewer !== id ? `${reviewer} · Membership administrator` : id}</small></li>;
          })}</ul>}
        </div>
        <label className={first ? 'people-check' : 'organization-option'}><input type="checkbox" checked={requiresDecision}
          onChange={event => setRequiresDecision(event.target.checked)} />Require a binding decision for admission or decline</label>
        {requiresDecision && <>
          <div><h3>First admission authority</h3><p>Use an existing founding decision only when the bylaws authorize it.</p></div>
          <div className="people-callout">
            {first && <><strong>First-admission bylaw</strong><small>{bylawSectionLabel(first, edition?.versionId === first.versionId ? edition.title : undefined)}</small></>}
            <details open={!first || undefined}><summary className="people-change-section">{first ? 'Change bylaw section' : 'Choose a first-admission bylaw'}</summary>
              {first && <a href={first.path}>Read first-admission section</a>}
              {edition && <label className="organization-field">First-admission bylaw (optional)<select value={firstSectionId}
                onChange={event => setFirstSectionId(event.target.value)}>
                <option value="">Use the regular decision rule</option>
                {headings.map(section => <option key={section.id} value={section.id}>{section.title}</option>)}
              </select></label>}
            </details>
          </div>
        </>}
      </>}
      {mode === 'connected_system' && <label className="organization-field">Provisioned connection<select value={connectionId}
        onChange={event => setConnectionId(event.target.value)}>
        <option value="">Choose a connection</option>
        {(chamber.availableAdmissionConnections ?? []).map(connection => <option value={connection.id} key={connection.id} disabled={!connection.enabled}>{connection.label}</option>)}
      </select></label>}
      {(write.error || loadError) && <p role="alert">{write.error || loadError}</p>}
      <div className={first ? 'people-actions' : undefined}>
        {focused && <a className="people-cancel editorial-button" href={chamber.path}>Cancel</a>}
        <button className="primary-action editorial-button" disabled={!valid || write.busy}>Save admissions</button>
      </div>
    </form>
    {connected?.enabled && <ExternalHolderMapping csrf={csrf} endpoint={endpoints.holder} chamberId={chamber.id} />}
  </section>
    {first && founding && <aside className="people-context">
      <div><h2>First admission</h2><p>{firstClosed ? 'The first membership has taken effect. Later admissions use the regular rule.'
        : 'Open until the first member in this founding chamber takes effect.'}</p></div>
      <p>The named reviewer records the decision, eligibility evidence, and the member’s acceptance. Later admissions use the regular rule.</p>
    </aside>}
  </div>;
}

function ExternalHolderMapping({ csrf, endpoint, chamberId }: { csrf: string; endpoint: string; chamberId: string }) {
  const write = useBrowserOperation(csrf);
  const [recorded, setRecorded] = useState(false);
  return <details><summary>Verify an external holder</summary>
    <p><code>POST /api/v1/chambers/{chamberId}/membership-eligibility</code></p>
    <p><code>teamseed_record_chamber_eligibility</code></p>
    <form onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const external = String(data.get('external'));
      void write.submit(endpoint.replace('{externalHolderId}', encodeURIComponent(external)),
        { holderKind: data.get('kind'), holderId: data.get('holder'), evidenceRef: data.get('evidence') }, () => setRecorded(true), 'PUT');
    }}>
      <label className="organization-field">External holder ID<input name="external" required pattern="[A-Za-z0-9_\\-]+" /></label>
      <label className="organization-field">Holder type<select name="kind"><option value="individual">Individual</option><option value="organization">Organization</option></select></label>
      <label className="organization-field">Verified Teamseed holder ID<input name="holder" required /></label>
      <label className="organization-field">Verification reference<input name="evidence" required /></label>
      {write.error && <p role="alert">{write.error}</p>}
      {recorded && <p role="status">Holder mapping verified.</p>}
      <button className="secondary-action editorial-button" disabled={write.busy}>Save holder mapping</button>
    </form>
  </details>;
}
