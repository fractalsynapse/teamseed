import type { ChamberRule, Threshold, VotingRules } from '../../../contracts/src/voting-rules.ts';
import { classNames } from './membership-labels.ts';
import { VotingSandbox } from './VotingSandbox.tsx';

function ThresholdFields({ label, value, update }: { label: string; value: Threshold; update: (value: Threshold) => void }) {
  return <div className="section-tools">
    <label>{label} comparison<select value={value.comparison} onChange={(event) => update({ ...value, comparison: event.target.value as Threshold['comparison'] })}>
      <option value="at_least">At least</option><option value="more_than">More than</option>
    </select></label>
    <label>{label} (%)<input type="number" min="0" max="100" step="0.01" required value={value.basisPoints / 100}
      onChange={(event) => update({ ...value, basisPoints: Math.round(Number(event.target.value) * 100) })} /></label>
  </div>;
}

export function VotingRuleFields({ rules, update }: { rules: VotingRules; update: (rules: VotingRules) => void }) {
  const { aggregation } = rules;
  const replaceChamber = (index: number, patch: Partial<ChamberRule>) =>
    update({ ...rules, chambers: rules.chambers.map((rule, position) => position === index ? { ...rule, ...patch } : rule) });
  return <div className="draft-target">
    <h2>Decision rule</h2>
    <label>How chambers combine<select value={aggregation.method} onChange={(event) =>
      update({ ...rules, aggregation: event.target.value === 'chamber_consent'
        ? { method: 'chamber_consent', requiredClasses: rules.chambers.map((rule) => rule.class) }
        : { method: 'weighted_class_share', classWeights: rules.chambers.map((rule) => ({ class: rule.class, weight: '1' })),
          approval: { basisPoints: 6000, comparison: 'at_least' }, requireAllClassQuorums: true } })}>
      <option value="weighted_class_share">Weighted chamber shares</option>
      <option value="chamber_consent">Consent from named chambers</option>
    </select></label>
    {aggregation.method === 'weighted_class_share' ? <>
      <ThresholdFields label="Combined approval" value={aggregation.approval} update={(approval) =>
        update({ ...rules, aggregation: { ...aggregation, approval } })} />
      <label className="confirm-base"><input type="checkbox" checked={aggregation.requireAllClassQuorums} onChange={(event) =>
        update({ ...rules, aggregation: { ...aggregation, requireAllClassQuorums: event.target.checked } })} />
        Every chamber must meet quorum</label>
    </> : rules.chambers.map(({ class: chamber }) => <label className="confirm-base" key={chamber}>
      <input type="checkbox" checked={aggregation.requiredClasses.includes(chamber)} onChange={(event) =>
        update({ ...rules, aggregation: { ...aggregation, requiredClasses: event.target.checked
          ? [...aggregation.requiredClasses, chamber] : aggregation.requiredClasses.filter((entry) => entry !== chamber) } })} />
      Require {classNames[chamber]} consent</label>)}
    <h2>Participation and disclosure</h2>
    <label>When eligible in several chambers<select value={rules.multiClass} onChange={(event) => update({ ...rules, multiClass: event.target.value as VotingRules['multiClass'] })}>
      <option value="one_slot_total">One slot per ballot</option><option value="one_slot_per_eligible_class">One slot per eligible chamber</option>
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
    <label className="confirm-base"><input type="checkbox" checked={rules.allowAbstention} onChange={(event) =>
      update({ ...rules, allowAbstention: event.target.checked })} />Offer abstention</label>
    <h2>Chamber rules</h2>
    {rules.chambers.map((rule, index) => <details key={rule.class}>
      <summary>{classNames[rule.class]}</summary>
      {aggregation.method === 'weighted_class_share' && <label>Relative chamber weight<input inputMode="decimal"
        value={aggregation.classWeights.find((entry) => entry.class === rule.class)?.weight ?? '0'} required
        pattern="(0|[1-9][0-9]{0,17})(\.[0-9]{1,9})?"
        onChange={(event) => update({ ...rules, aggregation: { ...aggregation, classWeights: [
          ...aggregation.classWeights.filter((entry) => entry.class !== rule.class), { class: rule.class, weight: event.target.value }] } })} /></label>}
      <label>Weight within chamber<select value={rule.weightBy} onChange={(event) => replaceChamber(index, { weightBy: event.target.value as ChamberRule['weightBy'] })}>
        <option value="eligible_member">Equal by eligible member</option><option value="eligible_capital_interest">Eligible capital interest</option>
      </select></label>
      <label>Quorum counts<select value={rule.quorumBy} onChange={(event) => replaceChamber(index, { quorumBy: event.target.value as ChamberRule['quorumBy'] })}>
        <option value="eligible_slots">Eligible voting slots</option><option value="eligible_weight">Eligible weight</option>
      </select></label>
      <label>Approval counts<select value={rule.approvalDenominator}
        onChange={(event) => replaceChamber(index, { approvalDenominator: event.target.value as ChamberRule['approvalDenominator'] })}>
        <option value="decisive_cast_weight">Approve and reject votes</option><option value="all_cast_weight">All votes cast</option>
        <option value="eligible_weight">All eligible weight</option>
      </select></label>
      <ThresholdFields label="Quorum" value={rule.quorum} update={(quorum) => replaceChamber(index, { quorum })} />
      {aggregation.method === 'chamber_consent' && <ThresholdFields label="Chamber approval" value={rule.approval}
        update={(approval) => replaceChamber(index, { approval })} />}
    </details>)}
  </div>;
}

export function DraftVotingSandbox({ rules, csrf, endpoint }: { rules: VotingRules; csrf: string; endpoint: string }) {
  return <details className="draft-target"><summary>Test draft with sample votes</summary>
    <p>Sandbox · Sample votes</p>
    <VotingSandbox rules={rules} csrf={csrf} endpoint={endpoint} />
  </details>;
}
