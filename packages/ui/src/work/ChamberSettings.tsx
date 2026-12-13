import { useState, type FormEvent } from 'react';
import type { AdmissionMode, getManagedChamber } from '../../../access/src/membership/chamber-registry.ts';
import type { ChamberArchiveBlocker } from '../../../runtime/src/problem.ts';
import { membershipDate, membershipDeadline } from './membership-labels.ts';
import { ChamberAdmissionSettings, type ChamberAdmissionEndpoints } from './ChamberAdmissionSettings.tsx';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Chamber = Awaited<ReturnType<typeof getManagedChamber>>;
export const admissionModes = {
  administrator_review: { title: 'Administrator review', description: 'A membership administrator records the outcome.' },
  recorded_governance_decision: { title: 'Recorded governance decision',
    description: 'A membership administrator verifies the exact decision before applying it.' },
} satisfies Record<AdmissionMode, { title: string; description: string }>;

const blockerLabels = {
  active_holdings: ['Active holdings', 'Review holdings'],
  pending_invitations: ['Pending invitations', 'Review invitations'],
  governing_policy: ['Policy in force', 'Read policy'],
  future_policy: ['Future policy', 'Read policy'],
} as const;
const blockerCounts = ['zero', 'one', 'two', 'three', 'four'];

function blockerDescription({ kind, count }: ChamberArchiveBlocker) {
  const suffix = count === 1 ? '' : 's';
  if (kind === 'active_holdings') return `${count} active membership${suffix}`;
  if (kind === 'pending_invitations') return `${count} unexpired invitation${suffix}`;
  return `${count} policy edition${suffix}`;
}

function ChamberHeading({ title, description, editorial }: { title: string; description?: string; editorial?: boolean }) {
  return <header className={editorial ? "people-heading" : "workspace-heading"}><div><h1>{title}</h1>{description && <p>{description}</p>}</div></header>;
}

function ArchiveReview({ chamber, blockers, csrf, endpoint, historyPath }: {
  chamber: Chamber; blockers: ChamberArchiveBlocker[]; csrf: string; endpoint: string; historyPath: string;
}) {
  const write = useBrowserOperation(csrf);
  const archived = chamber.state === 'archived';
  const outstanding = (write.failureDetails?.chamberArchiveBlockers as ChamberArchiveBlocker[] | undefined) ?? blockers;
  const remaining = outstanding.length === 1 ? 'the blocker is' :
    `all ${blockerCounts[outstanding.length] ?? outstanding.length} blockers are`;

  return <>
    <ChamberHeading title={archived ? chamber.name : 'Review archive'}
      description={archived ? `Archived ${membershipDate(chamber.updatedAt)}` : chamber.name} />
    <div className="organization-settings chamber-settings">
      {archived && <div className="organization-banner" role="status"><h2>Chamber archived</h2><p>Existing records and addresses still work.</p></div>}
      {!archived && outstanding.length > 0 && <div className="organization-banner attention" role="alert">
        <h2>Resolve these blockers before archiving</h2><p>Return after {remaining} resolved.</p></div>}
      {write.error && !outstanding.length && <p role="alert">{write.error} <a href={chamber.path + '?archive=review'}>Review current settings</a></p>}
      {!archived && outstanding.length > 0
        ? <section className="organization-panel"><h2>Archive blockers</h2>
          <ul className="chamber-config-rows">{outstanding.map(blocker =>
            <li key={blocker.kind}><div><strong>{blockerLabels[blocker.kind][0]}</strong>
              {blocker.policy ? <p>{blocker.policy.title} · v{blocker.policy.editionNumber} · Effective{' '}
                <time dateTime={blocker.policy.effectiveAt}>{membershipDeadline(blocker.policy.effectiveAt)}</time>
                {blocker.count > 1 && ` · ${blockerDescription(blocker)}`}</p> : <p>{blockerDescription(blocker)}</p>}</div>
              {blocker.path && <a href={blocker.path}>{blockerLabels[blocker.kind][1]}{blocker.policy && ` v${blocker.policy.editionNumber}`}</a>}</li>)}</ul>
        </section>
        : <section className="organization-panel"><h2>Effect of archive</h2>
          <dl className="organization-addresses">
            <div><dt>New invitations</dt><dd>Unavailable</dd></div>
            <div><dt>Voting policy editor</dt><dd>Unavailable in new policy rules</dd></div>
            <div><dt>Existing decisions and receipts</dt><dd>Still readable at their saved addresses</dd></div>
          </dl>
          <div className="chamber-config-actions">
            {archived ? <a href={historyPath}>Read chamber history</a> : <>
              <button type="button" className="primary-action editorial-button chamber-archive" disabled={write.busy}
                onClick={() => void write.submit<Chamber>(endpoint, { expectedRevision: chamber.revision, state: 'archived' },
                  saved => window.location.replace(saved.path), 'PATCH')}>Archive {chamber.name}</button>
              <a href={chamber.path}>Keep active</a>
            </>}
          </div>
        </section>}
    </div>
  </>;
}

export function ChamberSettings({ chamber, endpoint, csrf, directory, holdingsPath, historyPath, archive, created, admissionEndpoints, admissionsOnly }: {
  chamber?: Chamber; endpoint: string; csrf: string; directory: string;
  holdingsPath?: string; historyPath?: string; archive?: boolean; created?: boolean; admissionEndpoints?: ChamberAdmissionEndpoints;
  admissionsOnly?: boolean;
}) {
  const [name, setName] = useState(chamber?.name ?? '');
  const [record, setRecord] = useState(chamber);
  const [mode, setMode] = useState<AdmissionMode>(chamber?.admissionMode ?? 'recorded_governance_decision');
  const [validation, setValidation] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const write = useBrowserOperation(csrf);
  const conflict = write.failureStatus === 409;
  const busy = write.busy || refreshing;
  const configurable = Boolean(record && !record.admission && record.source === 'teamseed_invitation');

  async function reviewSaved() {
    setRefreshing(true);
    setRefreshFailed(false);
    try {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error();
      const saved: Chamber = await response.json();
      setName(current => current === record?.name ? saved.name : current);
      setMode(current => current === record?.admissionMode ? saved.admissionMode ?? current : current);
      setRecord(saved);
      write.clearFailure();
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || conflict) return;
    setConfirmed(false);
    setValidation(!name.trim());
    if (!name.trim()) return;
    const values = record ? { expectedRevision: record.revision, name, ...(configurable && { admissionMode: mode }) }
      : { name };
    void write.submit<Chamber>(endpoint, values, next => {
      if (!record) {
        window.location.assign(next.path + '?created=1');
        return;
      }
      setRecord(next);
      setName(next.name);
      setMode(next.admissionMode ?? mode);
      setConfirmed(true);
    }, record ? 'PATCH' : 'POST');
  }

  if (record && historyPath && (archive || record.state === 'archived')) {
    return <ArchiveReview chamber={record} endpoint={endpoint} csrf={csrf} historyPath={historyPath}
      blockers={record.archiveBlockers ?? []} />;
  }
  const savedAdmission = record?.admission;
  const foundingAuthority = savedAdmission && 'firstAdmissionBylaw' in savedAdmission && savedAdmission.firstAdmissionBylaw;
  const admissionsEditor = record && admissionEndpoints && <ChamberAdmissionSettings chamber={record} endpoint={endpoint} csrf={csrf}
    endpoints={admissionEndpoints} focused={admissionsOnly} save={next => window.location.replace(next.path)} />;
  if (admissionsOnly && record) return <>
    <ChamberHeading editorial title={record.name} description="Manage the chamber’s name and how it admits members." />
    {admissionsEditor}
  </>;
  return <>
    <ChamberHeading title={record?.name ?? 'New chamber'} description={record
      ? 'Manage this chamber’s name and admissions.' : 'Name the chamber. You can configure admissions after saving.'} />
    <div className="organization-settings chamber-settings">
      {created && !confirmed && <div className="organization-banner" role="status"><h2>Chamber created</h2>
        <p>{record?.admission?.state === 'unconfigured' ? 'Set up admissions before inviting members.' : 'You can now invite members.'} For voting eligibility, include this chamber in an adopted policy.</p></div>}
      {confirmed && <div className="organization-banner" role="status"><h2>Chamber settings saved</h2>
        <p>{record?.name} is now the current name. The stable address still works.</p></div>}
      {conflict && <div className="organization-banner attention" role="alert"><h2>Chamber changed</h2>
        <p>{refreshFailed ? 'The saved settings could not be loaded. Try again.' : 'Someone saved a newer revision. Your changes are still here.'}</p>
        <div className="chamber-config-actions"><button type="button" className="secondary-action editorial-button"
          onClick={() => void reviewSaved()} disabled={busy}>Review saved settings</button></div></div>}
      {validation && <div className="organization-banner attention" role="alert"><h2>Enter a chamber name</h2>
        <p>Keep the admission rule selected and enter the name before trying again.</p></div>}
      {write.error && !conflict && <p role="alert">{write.error}</p>}
      <div className="organization-panels">
        <section className="organization-panel"><h2>Chamber settings</h2>
          <form noValidate onSubmit={save}>
            <label className="organization-field">Chamber name<input required maxLength={240} value={name}
              placeholder="For example, Delivery partners" aria-invalid={validation} onChange={event => {
                setName(event.target.value); setValidation(false); setConfirmed(false); if (!conflict) write.clearFailure();
              }} /></label>
            {configurable ? <fieldset><legend>Admission rule</legend><div className="organization-options">
              {(Object.entries(admissionModes) as [AdmissionMode, typeof admissionModes[AdmissionMode]][]).map(([value, info]) =>
                <label className="organization-option" key={value}><input type="radio" name="admission" checked={mode === value}
                  onChange={() => { setMode(value); setConfirmed(false); }} />
                  <span><strong>{info.title}</strong><small>{info.description}</small></span></label>)}
            </div></fieldset> : null}
            <div className="chamber-config-actions">
              <button className="primary-action editorial-button" type="submit" disabled={busy || conflict}>{record ? 'Save changes' : 'Create chamber'}</button>
              <a href={directory}>Cancel</a>
            </div>
          </form>
        </section>
        {foundingAuthority && record ? <section className="organization-panel">
          <h2>Chamber admissions</h2>
          <a href={record.path + '?view=admissions'}>Manage admissions</a>
        </section> : admissionsEditor}
        <section className="organization-panel"><h2>Voting eligibility</h2>
          {!record ? <p>An adopted voting policy must include the chamber before its members receive ballot slots.</p> :
            <><dl className="organization-addresses">
              <div><dt>Policy in force</dt><dd>{record.governingPolicy
                ? <a href={record.governingPolicy.path}>{record.governingPolicy.title} · v{record.governingPolicy.editionNumber}</a>
                : record.policyInForce ? 'Policy details unavailable' : 'Policy edition unavailable'}</dd></div>
              <div><dt>Coverage</dt><dd>{record.policyInForce ? 'Included in this edition' : 'Awaiting policy adoption'}</dd></div>
              {holdingsPath && <div><dt>Related membership</dt><dd><a href={holdingsPath}>View holdings</a></dd></div>}
              {record !== chamber && !confirmed && <div><dt>Current saved name</dt><dd>{record.name} · {membershipDate(record.updatedAt)}</dd></div>}
            </dl>
              <p>The current label appears in the directory. Opened ballots and historical records keep their recorded name.</p>
              <a className="chamber-archive-link" href={record.path + '?archive=review'}>Review archive</a></>}
        </section>
      </div>
    </div>
  </>;
}
