import { useState } from 'react';
import type { BylawAmendmentRule, ChamberRule } from '../../../governance/src/voting-rules.ts';
import { chamberLabel } from './membership-labels.ts';
import { thresholdLabel } from './voting-labels.ts';
import { approvalCountOptions, multipleChamberOptions } from '../founding/voting-copy.ts';

type Choice = { class: string; name: string };
const weights = [['eligible_member', 'Equal member weights'], ['eligible_capital_interest', 'Eligible capital interest']] as const;
const quorumOptions = [['eligible_slots', 'Eligible slots'], ['eligible_weight', 'Eligible weight']] as const;

export function AmendmentRuleSummary({ rule, chambers }: { rule: BylawAmendmentRule; chambers: Choice[] }) {
  return <div>
    <p>Each required chamber must meet quorum and approve by strictly more than half of the voting power counted for approval.</p>
    <ul>{rule.chambers.map(chamber => <li key={chamber.class}>
      <strong>{nameOf(chambers, chamber.class)}</strong> · {weights.find(([key]) => key === chamber.weightBy)?.[1]}
      {'. '}{thresholdLabel(chamber.approval)} approval ({approvalCountOptions.find(([key]) => key === chamber.approvalDenominator)?.[1]}).
      {' '}{thresholdLabel(chamber.quorum)} quorum ({quorumOptions.find(([key]) => key === chamber.quorumBy)?.[1]}).
    </li>)}</ul>
    <p>{multipleChamberOptions.find(([key]) => key === rule.multiClass)?.[1]}.</p>
    {rule.caretaker && <p>During caretaker, a chamber becomes required after it reaches {rule.caretaker.minimumEligibleMembers}
      {' '}eligible {rule.caretaker.minimumEligibleMembers === 1 ? 'member' : 'members'}. The exception ends when every chamber activates or
      one year after the recorded start of business, whichever comes first.</p>}
  </div>;
}

function nameOf(chambers: Choice[], key: string) {
  return chamberLabel(key, chambers.find(row => row.class === key)?.name);
}

function select<T extends string>(label: string, value: T, update: (value: T) => void, options: readonly (readonly [T, string])[]) {
  return <label className="field">{label}<select value={value} onChange={event => update(event.currentTarget.value as T)}>
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </select></label>;
}

function defaultChamber(key: string, ordinary: Partial<ChamberRule> = {}): ChamberRule {
  return { class: key, weightBy: ordinary.weightBy ?? 'eligible_member',
    quorum: ordinary.quorum ?? { comparison: 'at_least', basisPoints: 5000 }, quorumBy: ordinary.quorumBy ?? 'eligible_slots',
    approvalDenominator: ordinary.approvalDenominator ?? 'decisive_cast_weight', approval: { comparison: 'more_than', basisPoints: 5000 } };
}

export function AmendmentRuleFields({ rule, chambers, ordinary, change, founding = false }: {
  rule?: BylawAmendmentRule; chambers: Choice[]; ordinary: (Partial<ChamberRule> & { class: string })[];
  change?: (rule?: BylawAmendmentRule) => void; founding?: boolean;
}) {
  const [selection, setSelection] = useState('');
  if (!change) return rule ? <details className="fold"><summary>Bylaw amendments</summary><AmendmentRuleSummary rule={rule} chambers={chambers} /></details> : null;
  const configured = rule?.chambers ?? [];
  const current = configured.find(chamber => chamber.class === selection) ?? configured[0];
  function enable() {
    change?.({ multiClass: 'one_slot_per_eligible_class',
      chambers: chambers.map(({ class: key }) => defaultChamber(key, ordinary.find(chamber => chamber.class === key))) });
  }
  function updateChamber(patch: Partial<ChamberRule>) {
    if (rule && current) change?.({ ...rule, chambers: configured.map(row => row.class === current.class ? { ...row, ...patch } : row) });
  }
  return <details className="fold policy-disclosure" open={rule ? true : undefined}><summary>Bylaw amendments</summary>
    <div className="stack">
      <p>Set a separate chamber consent rule for revisions to the governing bylaws.</p>
      <label className="voting-checkbox confirm-base"><input type="checkbox" checked={Boolean(rule)}
        disabled={chambers.length === 0 || Boolean(rule?.caretaker && !founding)}
        onChange={event => event.currentTarget.checked ? enable() : change()} /> Use amendment-specific chamber consent</label>
      {rule && <>
        <fieldset><legend>Chambers whose consent is required</legend>{chambers.map(({ class: key, name }) => {
          const checked = configured.some(chamber => chamber.class === key);
          return <label className="voting-checkbox confirm-base" key={key}><input type="checkbox" checked={checked}
            disabled={Boolean(rule.caretaker && !founding) || (checked && configured.length === 1)}
            onChange={event => change({ ...rule, chambers: event.currentTarget.checked
              ? [...configured, defaultChamber(key, ordinary.find(chamber => chamber.class === key))]
              : configured.filter(row => row.class !== key) })} /> {name}</label>;
        })}</fieldset>
        {current && <>
          {select('Amendment chamber to edit', current.class, setSelection, configured.map(chamber => [chamber.class, nameOf(chambers, chamber.class)]))}
          {select('Amendment vote weights', current.weightBy, weightBy => updateChamber({ weightBy }), weights)}
          {select('Amendment approval counts', current.approvalDenominator, approvalDenominator => updateChamber({ approvalDenominator }), approvalCountOptions)}
          {select('Amendment approval comparison', current.approval.comparison, comparison => updateChamber({
            approval: { comparison, basisPoints: comparison === 'more_than' ? Math.min(current.approval.basisPoints, 9999) : Math.max(current.approval.basisPoints, 5001) },
          }), [['more_than', 'More than'], ['at_least', 'At least']])}
          <label className="field">Amendment approval (%)<input type="number" required step="0.01"
            min={current.approval.comparison === 'more_than' ? 50 : 50.01} max={current.approval.comparison === 'more_than' ? 99.99 : 100}
            value={current.approval.basisPoints / 100} onChange={event => updateChamber({
              approval: { ...current.approval, basisPoints: Math.round(event.currentTarget.valueAsNumber * 100) },
            })} /></label>
          {select('Amendment quorum counts', current.quorumBy, quorumBy => updateChamber({ quorumBy }), quorumOptions)}
          {select('Amendment quorum comparison', current.quorum.comparison, comparison => updateChamber({ quorum: { ...current.quorum, comparison } }),
            [['at_least', 'At least'], ['more_than', 'More than']])}
          <label className="field">Amendment quorum (%)<input type="number" required step="0.01" min="0" max="100" value={current.quorum.basisPoints / 100}
            onChange={event => updateChamber({ quorum: { ...current.quorum, basisPoints: Math.round(event.currentTarget.valueAsNumber * 100) } })} /></label>
        </>}
        {select('Amendment eligibility in multiple chambers', rule.multiClass, multiClass => change({ ...rule, multiClass }), multipleChamberOptions)}
        {founding && <label className="voting-checkbox confirm-base"><input type="checkbox" checked={Boolean(rule.caretaker)}
          onChange={event => change({ ...rule, caretaker: event.currentTarget.checked ? { minimumEligibleMembers: 1 } : undefined })} /> Enable caretaker activation</label>}
        {rule.caretaker && <>
          <p>Chambers become required as they reach the minimum. The exception ends once all activate or one year after recorded business commencement.</p>
          <label className="field">Minimum eligible members per chamber<input type="number" required min="1" step="1" readOnly={!founding}
            value={rule.caretaker.minimumEligibleMembers} onChange={event => change({ ...rule, caretaker: { minimumEligibleMembers: event.currentTarget.valueAsNumber } })} /></label>
        </>}
      </>}
    </div>
  </details>;
}
