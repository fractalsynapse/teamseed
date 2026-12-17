import type { ChamberRule, Threshold, VotingRules } from '../../../governance/src/voting-rules.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import type { ChamberLabel } from '../../../access/src/membership/chamber-labels.ts';
import { chamberLabel, classNames } from './membership-labels.ts';
import { AmendmentRuleFields } from './AmendmentRuleFields.tsx';
import { VotingSandbox } from './VotingSandbox.tsx';
import { thresholdLabel } from './voting-labels.ts';

function ThresholdFields({ label, value, update }: { label: string; value: Threshold; update: (value: Threshold) => void }) {
  return <div className="policy-threshold-fields">
    <label>{label} comparison<select value={value.comparison} onChange={(event) => update({ ...value, comparison: event.target.value as Threshold['comparison'] })}>
      <option value="at_least">At least</option><option value="more_than">More than</option>
    </select></label>
    <label>{label} (%)<input type="number" min="0" max="100" step="0.01" required value={value.basisPoints / 100}
      onChange={(event) => update({ ...value, basisPoints: Math.round(Number(event.target.value) * 100) })} /></label>
  </div>;
}

export function useVotingRuleMethod(rules: VotingRules | undefined, update: (rules: VotingRules) => void) {
  const previous = useRef(new Map<VotingRules['aggregation']['method'], VotingRules['aggregation']>());
  return (method: VotingRules['aggregation']['method']) => {
    if (!rules || rules.aggregation.method === method) return;
    const { aggregation } = rules;
    previous.current.set(aggregation.method, aggregation);
    const saved = previous.current.get(method);
    if (saved?.method === 'weighted_class_share') return update({ ...rules, aggregation: { ...saved,
      classWeights: rules.chambers.map(rule => saved.classWeights.find(entry => entry.class === rule.class) ?? { class: rule.class, weight: '0.10' }) } });
    if (saved?.method === 'chamber_consent') {
      const required = saved.requiredClasses.filter(key => rules.chambers.some(rule => rule.class === key));
      return update({ ...rules, aggregation: { ...saved, requiredClasses: required.length ? required : [rules.chambers[0].class] } });
    }
    update({ ...rules, aggregation: method === 'chamber_consent'
      ? { method, requiredClasses: rules.chambers.map((rule) => rule.class) }
      : { method, classWeights: rules.chambers.map((rule) => ({ class: rule.class, weight: '1' })),
        approval: { basisPoints: 6000, comparison: 'at_least' }, requireAllClassQuorums: true } });
  };
}

export function PolicyAmendmentHeading({ base, edition, rules, toggle, workspaceName = 'the cooperative' }: {
  base?: BookEdition; edition?: BookEdition; rules: VotingRules; toggle?: () => void; workspaceName?: string;
}) {
  const { aggregation } = rules;
  const weighted = aggregation.method === 'weighted_class_share';
  const original = base?.votingRules?.aggregation;
  const oldThreshold = original?.method === 'weighted_class_share' ? original.approval.basisPoints : undefined;
  const newThreshold = weighted ? aggregation.approval.basisPoints : undefined;
  const switchingToConsent = original?.method === 'weighted_class_share' && !weighted;
  const title = switchingToConsent ? 'Switch to consent by required chambers'
    : oldThreshold !== undefined && newThreshold !== undefined && oldThreshold !== newThreshold
      ? `${newThreshold > oldThreshold ? 'Raise' : 'Lower'} the threshold to ${newThreshold / 100}%`
      : 'Amend the cooperative voting policy';
  const draftSource = edition ? ` · Version ${edition.number} draft` : base ? ` · Draft based on version ${base.number}` : '';
  const currentRule = switchingToConsent ? `Version ${base?.number} uses weighted chamber shares. `
    : oldThreshold !== undefined ? `Version ${base?.number} requires ${oldThreshold / 100}% combined approval. ` : '';
  return <div className="policy-amendment-heading">
    <header><div><h1>Draft a voting policy amendment</h1>
      <p>{`${base?.title ?? edition?.title ?? 'Cooperative voting policy'}${draftSource}`}</p></div>
      {toggle && <button className="secondary-action editorial-button" type="button" onClick={toggle}>{weighted ? 'Chamber-consent example' : 'Weighted-share example'}</button>}
    </header>
    <section className="draft-stage positive"><div><h2>{title}</h2>
      <p>{`${currentRule}This amendment would apply to new ballots across ${workspaceName} once approved and in force.`}</p></div>
      {base && <a href={base.path}>Read current policy</a>}
    </section>
  </div>;
}

export function VotingRuleFields({ rules, update, setMethod, availableChambers, savedLabels, focused, founding }: {
  rules: VotingRules; update: (rules: VotingRules) => void; setMethod: (method: VotingRules['aggregation']['method']) => void;
  availableChambers?: ChamberLabel[]; savedLabels?: ChamberLabel[];
  focused?: { wording: ReactNode; document: ReactNode; review: ReactNode; actions: ReactNode; error: string };
  founding?: boolean;
}) {
  const { aggregation } = rules;
  const totalWeight = aggregation.method === 'weighted_class_share' ? aggregation.classWeights.reduce((total, { weight }) => total + Number(weight), 0) : 0;
  const share = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
  const replaceChamber = (index: number, patch: Partial<ChamberRule>) =>
    update({ ...rules, chambers: rules.chambers.map((rule, position) => position === index ? { ...rule, ...patch } : rule) });
  const label = (key: string) => chamberLabel(key, availableChambers?.find(entry => entry.class === key)?.name
    ?? savedLabels?.find(entry => entry.class === key)?.name);
  const remaining = availableChambers?.filter(entry => rules.chambers.every(rule => rule.class !== entry.class)) ?? [];
  const canRemove = rules.chambers.length > 1 && availableChambers?.some(entry => !Object.hasOwn(classNames, entry.class));
  function addChamber(key: string) {
    if (!remaining.some(chamber => chamber.class === key)) return;
    const approval = { basisPoints: 6000, comparison: 'at_least' as const };
    const rule: ChamberRule = { class: key, weightBy: 'eligible_member', approval,
      quorum: { basisPoints: 5000, comparison: 'at_least' }, quorumBy: 'eligible_slots', approvalDenominator: 'all_cast_weight' };
    update({ ...rules, chambers: [...rules.chambers, rule], aggregation: aggregation.method === 'weighted_class_share'
      ? { ...aggregation, classWeights: [...aggregation.classWeights, { class: key, weight: '0.10' }] } : aggregation });
  }
  function removeChamber(key: string) {
    if (rules.chambers.length === 1) return;
    update({ ...rules, chambers: rules.chambers.filter(rule => rule.class !== key),
      aggregation: aggregation.method === 'weighted_class_share'
        ? { ...aggregation, classWeights: aggregation.classWeights.filter(entry => entry.class !== key) }
        : { ...aggregation, requiredClasses: aggregation.requiredClasses.filter(entry => entry !== key) } });
  }
  const [selected, selectChamber] = useState(rules.chambers[0].class);
  const selectedIndex = Math.max(0, rules.chambers.findIndex(rule => rule.class === selected));
  const currentChamber = rules.chambers[selectedIndex];
  const weightOf = (key: string) => aggregation.method === 'weighted_class_share'
    ? aggregation.classWeights.find(entry => entry.class === key)?.weight ?? '0' : undefined;
  const shareOf = (key: string) => totalWeight > 0 ? share.format(Number(weightOf(key)) / totalWeight) : '—';
  const requires = (key: string) => aggregation.method === 'chamber_consent' && aggregation.requiredClasses.includes(key);
  const setRequired = (key: string, checked: boolean) => {
    if (aggregation.method !== 'chamber_consent') return;
    update({ ...rules, aggregation: { ...aggregation, requiredClasses: checked
      ? [...aggregation.requiredClasses, key] : aggregation.requiredClasses.filter(entry => entry !== key) } });
  };
  const relativeWeight = (rule: ChamberRule) => aggregation.method === 'weighted_class_share' && <label>Relative chamber weight<input inputMode="decimal"
    value={weightOf(rule.class)} required pattern="(0|[1-9][0-9]{0,17})(\.[0-9]{1,9})?"
    onChange={event => update({ ...rules, aggregation: { ...aggregation, classWeights: [
      ...aggregation.classWeights.filter(entry => entry.class !== rule.class), { class: rule.class, weight: event.target.value }] } })} /></label>;
  const method = <label>{focused || founding ? 'Decision rule' : 'How chambers combine'}<select value={aggregation.method} onChange={event => setMethod(event.target.value as VotingRules['aggregation']['method'])}>
    <option value="weighted_class_share">Weighted chamber shares</option>
    <option value="chamber_consent">{focused || founding ? 'Chamber consent' : 'Consent by required chambers'}</option>
  </select></label>;
  const amendment = <AmendmentRuleFields rule={rules.bylawAmendment} ordinary={rules.chambers}
    chambers={availableChambers ?? rules.chambers.map(rule => ({ class: rule.class, name: label(rule.class) }))}
    change={bylawAmendment => update({ ...rules, bylawAmendment })} />;
  const add = (focused || founding || remaining.length > 0) && <label>Add active chamber<select value="" disabled={remaining.length === 0} onChange={event => {
    addChamber(event.target.value);
    selectChamber(event.target.value);
  }}>
    <option value="">{remaining.length ? 'Choose a chamber' : 'All active chambers are included'}</option>
    {remaining.map(entry => <option key={entry.class} value={entry.class}>{entry.name}</option>)}
  </select></label>;
  const decisionSettings = aggregation.method === 'weighted_class_share' && <>
    <ThresholdFields label="Combined approval" value={aggregation.approval} update={approval => update({ ...rules, aggregation: { ...aggregation, approval } })} />
    <label className="confirm-base"><input type="checkbox" checked={aggregation.requireAllClassQuorums} onChange={event =>
      update({ ...rules, aggregation: { ...aggregation, requireAllClassQuorums: event.target.checked } })} />Every chamber must meet quorum</label>
  </>;
  const participation = <>
    <div className="policy-field-grid">
    <label>When eligible in several chambers<select value={rules.multiClass} onChange={(event) => update({ ...rules, multiClass: event.target.value as VotingRules['multiClass'] })}>
      <option value="one_slot_total">One chamber per ballot</option><option value="one_slot_per_eligible_class">One slot per eligible chamber</option>
    </select></label>
    <label>Aggregate tally visibility<select value={rules.tallyVisibility} onChange={(event) =>
      update({ ...rules, tallyVisibility: event.target.value as VotingRules['tallyVisibility'] })}>
      <option value="operator_only">Operators only</option><option value="members_after_finalization">Members after finalization</option>
      <option value="publishable_after_review">Publishable after review</option>
    </select></label>
    <label>Adopted changes take effect<select value={rules.effectiveTiming} onChange={(event) =>
      update({ ...rules, effectiveTiming: event.target.value as VotingRules['effectiveTiming'] })}>
      <option value="on_finalization">On finalization</option><option value="scheduled_in_ballot">On the ballot’s effective date</option>
    </select></label>
    </div>
    <label className="confirm-base"><input type="checkbox" checked={rules.allowAbstention} onChange={(event) =>
      update({ ...rules, allowAbstention: event.target.checked })} />Offer abstention</label>
  </>;
  const chamberSettings = (rule: ChamberRule, index: number) => <>
    <div className="policy-field-grid">
      <label>Weight within chamber<select value={rule.weightBy} onChange={(event) => replaceChamber(index, { weightBy: event.target.value as ChamberRule['weightBy'] })}>
        <option value="eligible_member">Equal by eligible member</option><option value="eligible_capital_interest">Eligible capital interest</option>
      </select></label>
      {!focused && !founding && relativeWeight(rule)}
      <label>Quorum counts<select value={rule.quorumBy} onChange={(event) => replaceChamber(index, { quorumBy: event.target.value as ChamberRule['quorumBy'] })}>
        <option value="eligible_slots">Eligible voting slots</option><option value="eligible_weight">Eligible weight</option>
      </select></label>
      <label>Approval counts<select value={rule.approvalDenominator}
        onChange={(event) => replaceChamber(index, { approvalDenominator: event.target.value as ChamberRule['approvalDenominator'] })}>
        <option value="decisive_cast_weight">Approve and reject votes</option><option value="all_cast_weight">All votes cast</option>
        <option value="eligible_weight">All eligible weight</option>
      </select></label>
    </div>
      <ThresholdFields label="Quorum" value={rule.quorum} update={(quorum) => replaceChamber(index, { quorum })} />
      {aggregation.method === 'chamber_consent' && <ThresholdFields label="Chamber approval" value={rule.approval}
        update={(approval) => replaceChamber(index, { approval })} />}
      {canRemove ?
        <button className="secondary-action" type="button" onClick={() => removeChamber(rule.class)}>Remove {label(rule.class)}</button> : null}
  </>;
  if (founding) return <div className="founding-voting-fields">
    {method}
    <div className="setup-split">{add}<label>Chamber to edit<select value={currentChamber.class} onChange={event => selectChamber(event.target.value)}>
      {rules.chambers.map(rule => <option key={rule.class} value={rule.class}>{label(rule.class)}</option>)}
    </select></label></div>
    {aggregation.method === 'weighted_class_share' ? <div className="setup-split">{relativeWeight(currentChamber)}
      <p className="setup-inset">Resulting share <strong>{shareOf(currentChamber.class)}</strong></p></div>
      : <label className="setup-check"><input type="checkbox" checked={requires(currentChamber.class)}
        onChange={event => setRequired(currentChamber.class, event.target.checked)} />Require {label(currentChamber.class)}’ consent</label>}
    <details><summary>Voting settings</summary>{decisionSettings}{participation}</details>
    <details><summary>Selected chamber settings</summary>{chamberSettings(currentChamber, selectedIndex)}</details>
  </div>;
  if (focused) return <div className="organization-panels">
    <section className="organization-panel" aria-label="Draft voting rules"><h2>Draft voting rules</h2>
      <div className="focused-policy-fields">{method}{add}
        <label>Chamber to edit<select value={currentChamber.class} onChange={event => selectChamber(event.target.value)}>
          {rules.chambers.map(rule => <option key={rule.class} value={rule.class}>{label(rule.class)}</option>)}
        </select></label>
        {aggregation.method === 'weighted_class_share' ? relativeWeight(currentChamber) :
          <label>Chambers required for consent<input readOnly value={rules.chambers.filter(rule => requires(rule.class)).map(rule => label(rule.class)).join(', ')} /></label>}
        {focused.wording}
        {focused.error && <p role="alert">{focused.error}</p>}
        {focused.actions}
        <details className="policy-disclosure"><summary>Voting settings</summary><div>{decisionSettings}{participation}{amendment}</div></details>
        <details className="policy-disclosure"><summary>Selected chamber settings</summary><div>{chamberSettings(currentChamber, selectedIndex)}</div></details>
        <details className="policy-disclosure"><summary>Sections and document details</summary><div>{focused.document}</div></details>
        {focused.review && <details className="policy-disclosure"><summary>Review handoff</summary><div>{focused.review}</div></details>}
      </div>
    </section>
    <section className="organization-panel" aria-label="Chambers in this draft"><h2>Chambers in this draft</h2>
      <ul className="chamber-config-rows">{rules.chambers.map(rule => <li key={rule.class}>
        <div><strong>{label(rule.class)}</strong><p>{aggregation.method === 'weighted_class_share' ? shareOf(rule.class) :
          `Approval ${thresholdLabel(rule.approval).toLowerCase()} · Quorum ${thresholdLabel(rule.quorum).toLowerCase()}`}</p></div>
        {aggregation.method === 'weighted_class_share' ? <span className="chamber-config-status neutral">Included</span> :
          <label className="required-flag"><input type="checkbox" aria-label={`${label(rule.class)} required`} checked={requires(rule.class)}
            onChange={event => setRequired(rule.class, event.target.checked)} /> Required</label>}
      </li>)}</ul>
    </section>
  </div>;
  return <div className="voting-rule-editor">
    <div className="voting-rule-panel"><h2>Decision rule</h2>
      {method}
      <p>{aggregation.method === 'weighted_class_share' ? 'Apply each chamber’s approval rate to its share of the combined result.' : 'Each required chamber must meet its approval and quorum rules.'}</p>
      {aggregation.method === 'weighted_class_share' ? decisionSettings : <fieldset className="required-chambers"><legend>Required chambers</legend>
        <div className="required-chamber-options">{rules.chambers.map(({ class: chamber }) => <label className="confirm-base" key={chamber}>
          <input type="checkbox" checked={requires(chamber)} onChange={event => setRequired(chamber, event.target.checked)} />{label(chamber)}</label>)}</div>
      </fieldset>}
    </div>
    <div className="voting-rule-panel"><h2>Participation and disclosure</h2>{participation}{amendment}</div>
    <section className="voting-rule-panel chamber-rules">
      <header><h2>Chamber rules</h2><p>Review vote weight and quorum within each chamber.</p></header>{add}
      {rules.chambers.map((rule, index) => {
        const classSummary = aggregation.method === 'weighted_class_share' && totalWeight > 0 ? `${shareOf(rule.class)} of result` :
          requires(rule.class) ? 'Consent required' : '';
        return <details key={`${aggregation.method}-${rule.class}`} open={rule.class === 'investor' || aggregation.method === 'chamber_consent' && rule.class === 'supplier'}>
          <summary><strong>{label(rule.class)}</strong><span>{classSummary && `${classSummary} · `}{rule.quorum.basisPoints / 100}% quorum</span></summary>
          {chamberSettings(rule, index)}
        </details>;
      })}
    </section>
  </div>;
}

export function DraftVotingSandbox({ rules, csrf, endpoint, close, action, edition, chamberLabels }: {
  rules: VotingRules; csrf: string; endpoint: string; close: () => void; action?: ReactNode; edition?: number; chamberLabels?: ChamberLabel[];
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.querySelector('h2')?.focus(); }, []);
  return <section ref={panel} className="draft-review amendment-sandbox" aria-label="Draft policy sandbox">
    <div className="draft-stage"><div><h2 tabIndex={-1}>{edition ? `Test draft v${edition}` : 'Test draft rules'}</h2><p>Use sample votes to evaluate the proposed rule.</p></div><strong>Sandbox</strong></div>
    <VotingSandbox rules={rules} csrf={csrf} endpoint={endpoint} chamberLabels={chamberLabels} compactResult
      runSample={rules.chambers.every(({ weightBy }) => weightBy === 'eligible_member')} />
    <div className="draft-stage-actions"><button type="button" className="secondary-action editorial-button" onClick={close}>Edit draft rules</button>{action}</div>
  </section>;
}
