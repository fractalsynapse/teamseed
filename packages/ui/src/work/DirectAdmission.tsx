import { useState, type FormEvent } from 'react';
import type { DirectAdmissionOption } from '../../../access/src/membership/direct-admission.ts';
import type { getMembershipSubject } from '../../../access/src/membership/subjects.ts';
import { bylawSectionLabel } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Subject = Awaited<ReturnType<typeof getMembershipSubject>>['subject'];
type Mode = DirectAdmissionOption['modes'][number];
const modeLabels: Record<Mode, string> = {
  authorized_review: 'Human review', binding_decision: 'Binding governance decision', founding_decision: 'First-admission decision',
};
const blockedLabels = {
  source_managed: 'Record eligibility through this chamber’s connected source.',
  not_configured: 'Configure the chamber’s admission rule before recording an admission.',
  reviewer_required: 'Ask one of the chamber’s assigned reviewers to record the admission.',
  independent_reviewer_required: 'An independent assigned reviewer must record this admission.',
  authority_unavailable: 'Review the current admission bylaw with an authorized chamber administrator.',
  holding_exists: 'This holder already has a membership record in this chamber.',
};
const selectionKey = (chamberId: string, mode?: Mode) => [chamberId, mode ?? ''].join(':');
const defaultMode = (option?: DirectAdmissionOption) => option?.modes.includes('founding_decision') ? 'founding_decision' : option?.modes[0];

export function DirectAdmission({ subject, options, preselected, csrf, endpoint, optionsEndpoint, decisions, nextDecisions, canManageChambers, cooperativeName, reviewerName }: {
  subject: Subject; options: DirectAdmissionOption[]; preselected?: string; csrf: string; endpoint: string; optionsEndpoint: string;
  decisions: { id: string; title: string; path: string }[]; nextDecisions?: string; canManageChambers: boolean; cooperativeName: string; reviewerName: string;
}) {
  const [chamber, setChamber] = useState(() => options.find(item => item.chamberId === preselected)?.chamberId
    ?? options.find(item => item.modes.length)?.chamberId ?? options[0]?.chamberId ?? '');
  const [available, setAvailable] = useState(options);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const selected = available.find(option => option.chamberId === chamber);
  const [mode, setMode] = useState<Mode | undefined>(() => defaultMode(selected));
  const [confirmed, setConfirmed] = useState(false);
  const [decisionId, setDecisionId] = useState('');
  const write = useBrowserOperation(csrf);
  const founding = mode === 'founding_decision';
  const organization = subject.holderKind === 'organization';
  const title = founding ? 'Record first admission' : organization ? 'Add existing organization to a chamber' : 'Add existing person to a chamber';
  const citation = founding ? selected?.firstAdmissionBylaw : selected?.bylaw;
  const recovery = write.failureDetails?.nextPath;

  async function refreshRequirements() {
    setRefreshing(true);
    setRefreshError('');
    try {
      const reply = await fetch(optionsEndpoint);
      if (!reply.ok) throw new Error();
      const { items }: { items: DirectAdmissionOption[] } = await reply.json();
      const current = items.find(item => item.chamberId === chamber);
      setAvailable(items);
      setMode(mode && current?.modes.includes(mode) ? mode : defaultMode(current));
      setConfirmed(false);
      write.clearFailure();
    } catch {
      setRefreshError('The current chamber requirements are unavailable. Your entries are still here.');
    } finally {
      setRefreshing(false);
    }
  }

  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !mode || !confirmed || !selected.modes.includes(mode)) return;
    const fields = new FormData(event.currentTarget);
    const authorization = mode === 'founding_decision' ? { mode, decisionOn: fields.get('decisionOn'), reference: fields.get('reference') }
      : mode === 'binding_decision' ? { mode, decisionId } : { mode, reason: fields.get('reason') };
    void write.submit<{ path: string }>(endpoint, { holderKind: subject.holderKind, holderId: subject.holderId, chamberId: chamber,
      expectedChamberRevision: selected.revision, eligibilityEvidenceRef: fields.get('eligibilityEvidenceRef'),
      memberAcceptanceRef: fields.get('memberAcceptanceRef'), confirmedEvidence: confirmed, authorization },
    receipt => window.location.assign(receipt.path));
  }

  return <>
    <div className="people-heading"><div><h1>{title}</h1>
      <p>{founding ? 'Review the exact holder, chamber rule, and evidence before admitting a member.'
        : organization ? 'Use the organization already recorded in this cooperative.' : `Use the verified account that is already in ${cooperativeName}.`}</p></div></div>
    <div className="people-split">
      <form className="people-panel people-admission-form" onSubmit={record}>
        <div><h2>Admission details</h2><p>{founding ? 'Choose the chamber the decision names.' : 'Choose a chamber and verify the two records.'}</p></div>
        <label className="people-field">Chamber<select aria-label="Chamber" value={selectionKey(chamber, mode)} onChange={event => {
          const [chamberId, approval] = event.target.value.split(':');
          const updated = available.find(option => option.chamberId === chamberId);
          setChamber(chamberId);
          setMode(updated?.modes.find(item => item === approval));
          setConfirmed(false);
          setDecisionId('');
          write.clearFailure();
        }}>
          {!available.length && <option value={selectionKey('')}>No active chambers</option>}
          {available.map(option => <option value={selectionKey(option.chamberId, defaultMode(option))} key={option.chamberId}>{option.chamberName}</option>)}
          {available.some(option => option.modes.length > 1) && <optgroup label="Other approval paths">
            {available.flatMap(option => option.modes.filter(item => item !== defaultMode(option)).map(item =>
              <option key={selectionKey(option.chamberId, item)} value={selectionKey(option.chamberId, item)}>
                {option.chamberName} · {modeLabels[item]}
              </option>))}
          </optgroup>}
        </select></label>
        {selected?.blockedReason && <div className="people-callout">
          <p>{blockedLabels[selected.blockedReason]}</p>
          {selected.sourceLabel && <strong>{selected.sourceLabel}</strong>}
          {selected.existingHoldingPath ? <a href={selected.existingHoldingPath}>Open membership record</a>
            : canManageChambers && <a href={selected.settingsPath}>Open Chamber settings</a>}
        </div>}
        {mode && <>
          {founding && <div className="people-pair">
            <label className="people-field">Decision date<input name="decisionOn" type="date" required /></label>
            <label className="people-field">Founding decision reference<input name="reference" required maxLength={8000} /></label>
          </div>}
          {mode === 'binding_decision' && <div className="people-callout">
            <label className="people-field">Effective binding decision<select required value={decisionId} onChange={event => {
              setDecisionId(event.target.value); setConfirmed(false);
            }}><option value="">Choose the exact decision</option>
              {decisions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select></label>
            {decisions.find(item => item.id === decisionId) && <a href={decisions.find(item => item.id === decisionId)?.path}>Read decision</a>}
            {nextDecisions && <a href={nextDecisions}>More decisions</a>}
          </div>}
          <label className="people-field">Eligibility evidence reference<input name="eligibilityEvidenceRef" required maxLength={8000} /></label>
          <label className="people-field">Member acceptance reference<input name="memberAcceptanceRef" required maxLength={8000} />
            {organization && <small>Include who accepted and the record authorizing that person to act for the organization.</small>}</label>
          {mode === 'authorized_review' && <label className="people-field">Admission reason<textarea name="reason" rows={2} required maxLength={8000} /></label>}
          <label className="people-check"><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
            <span>{mode === 'authorized_review' ? `I verified this ${organization ? 'organization’s' : 'person’s'} eligibility and acceptance.`
              : founding ? 'I reviewed the decision, verified eligibility, and confirmed acceptance for this member.'
                : 'I reviewed the decision, verified eligibility, and confirmed acceptance for this holder and chamber.'}</span></label>
        </>}
        {write.error && <div role="alert"><p>{write.error}</p>
          {typeof recovery === 'string' && recovery.startsWith(subject.path + '?') ?
            <button type="button" className="secondary-action editorial-button" onClick={() => void refreshRequirements()} disabled={refreshing}>Review current requirements</button>
            : typeof recovery === 'string' && recovery.startsWith('/work/') && <a href={recovery}>Review the current record</a>}
          {refreshError && <p>{refreshError}</p>}</div>}
        <div className="people-actions"><a href={subject.path} className="people-cancel editorial-button">Cancel</a>
          {mode && <button className="primary-action editorial-button" disabled={!confirmed || write.busy}>
            {founding ? 'Record first admission' : `Admit ${subject.displayName}`}</button>}</div>
      </form>
      <aside className="people-context">
        <div className="people-heading"><h2>{subject.displayName}</h2><span className="people-chip active">{organization ? 'Registered' : 'Verified'}</span></div>
        <p>{organization ? 'Organization' : 'Individual'} · {subject.activeChamberCount || 'No'} active chamber {subject.activeChamberCount === 1 ? 'membership' : 'memberships'}</p>
        {mode && <div className="people-callout"><strong>{modeLabels[mode]}</strong>
          {mode === 'authorized_review' ? <small>Assigned reviewer {reviewerName}</small>
            : selected?.authorityLabel && <small>{founding ? 'Decision authority' : 'Authorized body'} · {selected.authorityLabel}</small>}
          {citation && <a href={citation.path}>{bylawSectionLabel(citation)}</a>}
        </div>}
        {mode && <p>{founding ? 'Membership starts when you record it. Teamseed uses the saved rule and voting policy for future eligibility.'
          : `${organization ? 'The organization keeps the same record.' : `${subject.displayName} will use the same account.`} Membership takes effect when you record the admission.`}</p>}
      </aside>
    </div>
  </>;
}
