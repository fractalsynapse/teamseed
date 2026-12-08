import type { ChamberRule, Threshold, VotingRules } from '../../../contracts/src/voting-rules.ts';
import { useEffect, useRef, type ReactNode } from 'react';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import type { ChamberLabel } from '../../../access/src/membership/chamber-labels.ts';
import { chamberLabel, classNames } from './membership-labels.ts';
import { VotingSandbox } from './VotingSandbox.tsx';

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

export function PolicyAmendmentHeading({ base, edition, rules, toggle }: {
  base?: BookEdition; edition?: BookEdition; rules: VotingRules; toggle?: () => void;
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
      <p>{`${currentRule}This amendment would apply to new ballots across Fractal Synapse once approved and in force.`}</p></div>
      {base && <a href={base.path}>Read current policy</a>}
    </section>
  </div>;
}

export function VotingRuleFields({ rules, update, setMethod, availableChambers, savedLabels }: {
  rules: VotingRules; update: (rules: VotingRules) => void; setMethod: (method: VotingRules['aggregation']['method']) => void;
  availableChambers?: ChamberLabel[]; savedLabels?: ChamberLabel[];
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
  return <div className="voting-rule-editor">
    <div className="voting-rule-panel">
    <h2>Decision rule</h2>
    <label>How chambers combine<select value={aggregation.method} onChange={(event) => setMethod(event.target.value as VotingRules['aggregation']['method'])}>
      <option value="weighted_class_share">Weighted chamber shares</option>
      <option value="chamber_consent">Consent by required chambers</option>
    </select></label>
    <p>{aggregation.method === 'weighted_class_share' ? 'Apply each chamber’s approval rate to its share of the combined result.' : 'Each required chamber must meet its approval and quorum rules.'}</p>
    {aggregation.method === 'weighted_class_share' ? <>
      <ThresholdFields label="Combined approval" value={aggregation.approval} update={(approval) =>
        update({ ...rules, aggregation: { ...aggregation, approval } })} />
      <label className="confirm-base"><input type="checkbox" checked={aggregation.requireAllClassQuorums} onChange={(event) =>
        update({ ...rules, aggregation: { ...aggregation, requireAllClassQuorums: event.target.checked } })} />
        Every chamber must meet quorum</label>
    </> : <fieldset className="required-chambers"><legend>Required chambers</legend>
      <div className="required-chamber-options">{rules.chambers.map(({ class: chamber }) => <label className="confirm-base" key={chamber}>
        <input type="checkbox" checked={aggregation.requiredClasses.includes(chamber)} onChange={(event) =>
          update({ ...rules, aggregation: { ...aggregation, requiredClasses: event.target.checked
            ? [...aggregation.requiredClasses, chamber] : aggregation.requiredClasses.filter((entry) => entry !== chamber) } })} />
        {label(chamber)}</label>)}</div>
    </fieldset>}
    </div>
    <div className="voting-rule-panel">
    <h2>Participation and disclosure</h2>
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
    </div>
    <section className="voting-rule-panel chamber-rules">
    <header><h2>Chamber rules</h2><p>Review vote weight and quorum within each chamber.</p></header>
    {remaining.length > 0 && <label>Add active chamber<select value="" onChange={event => addChamber(event.target.value)}>
      <option value="">Choose a chamber</option>
      {remaining.map(entry => <option key={entry.class} value={entry.class}>{entry.name}</option>)}
    </select></label>}
    {rules.chambers.map((rule, index) => {
      const weight = aggregation.method === 'weighted_class_share' ? aggregation.classWeights.find((entry) => entry.class === rule.class)?.weight ?? '0' : undefined;
      const classSummary = aggregation.method === 'weighted_class_share' && totalWeight > 0 ? `${share.format(Number(weight) / totalWeight)} of result` :
        aggregation.method === 'chamber_consent' && aggregation.requiredClasses.includes(rule.class) ? 'Consent required' : '';
      return <details key={`${aggregation.method}-${rule.class}`} open={rule.class === 'investor' || aggregation.method === 'chamber_consent' && rule.class === 'supplier'}>
      <summary><strong>{label(rule.class)}</strong><span>{classSummary && `${classSummary} · `}{rule.quorum.basisPoints / 100}% quorum</span></summary>
      <div className="policy-field-grid">
      <label>Weight within chamber<select value={rule.weightBy} onChange={(event) => replaceChamber(index, { weightBy: event.target.value as ChamberRule['weightBy'] })}>
        <option value="eligible_member">Equal by eligible member</option><option value="eligible_capital_interest">Eligible capital interest</option>
      </select></label>
      {aggregation.method === 'weighted_class_share' && <label>Relative chamber weight<input inputMode="decimal"
        value={weight} required
        pattern="(0|[1-9][0-9]{0,17})(\.[0-9]{1,9})?"
        onChange={(event) => update({ ...rules, aggregation: { ...aggregation, classWeights: [
          ...aggregation.classWeights.filter((entry) => entry.class !== rule.class), { class: rule.class, weight: event.target.value }] } })} /></label>}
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
    </details>})}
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
