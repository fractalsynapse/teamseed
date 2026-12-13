import { useId, type ReactNode } from 'react';
import type { Configuration, ConfigurationChamber } from '../../../founding/src/redesign-model.ts';
import { AmendmentRuleFields } from '../work/AmendmentRuleFields.tsx';
import { approvalCountOptions, effectiveTimingOptions, multipleChamberOptions, tallyVisibilityOptions } from './voting-copy.ts';

export type VotingChamberLabel = { class: string; name: string };

type Threshold = Configuration['approval'];
const comparisons = [['at_least', 'At least'], ['more_than', 'More than']] as const;
function selection<T extends string>(label: string, current: T | undefined, values: readonly (readonly [T, string])[],
  update: (value: T | undefined) => void, hint?: { id: string; text: string }) {
  const field = <label className="field">{label}<select value={current ?? ''} aria-describedby={hint?.id}
    onChange={e => update(e.target.value ? e.target.value as T : undefined)}>
    <option value="">Choose…</option>{values.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>;
  return hint ? <div>{field}<p className="voting-field-hint" id={hint.id}>{hint.text}</p></div> : field;
}
function threshold(label: string, value: Threshold, update: (next: Threshold) => void) {
  return <div className="threshold-pair">
    {selection(label + ' comparison', value?.comparison ?? 'at_least', comparisons, comparison => {
      if (comparison) update({ basisPoints: value?.basisPoints ?? 0, comparison });
    })}
    <label className="field">{label} (%)<input type="number" min={0} max={100} step=".01" placeholder="Enter threshold"
      value={value ? value.basisPoints / 100 : ''} onChange={e => update(e.target.value === '' ? undefined
        : { comparison: value?.comparison ?? 'at_least', basisPoints: Math.round(Number(e.target.value) * 100) })} /></label>
  </div>;
}
export function VotingConfigurationFields({ configuration, registry, change, children }: {
  configuration: Configuration; registry: VotingChamberLabel[]; change?: (patch: Partial<Configuration>) => void; children?: ReactNode;
}) {
  const hintId = useId();
  const weighted = configuration.method !== 'chamber_consent';
  const included = configuration.chambers.filter(row => row.participation === 'included');
  const total = included.reduce((sum, row) => sum + Number(row.relativeWeight ?? 0), 0);
  function update(patch: Partial<Configuration>) { change?.(patch); }
  function chamber(key: string, patch: Partial<ConfigurationChamber>) {
    update({ chambers: configuration.chambers.map(row => row.class === key ? { ...row, ...patch } : row) });
  }

  return <section className="panel stack"><h2>Decision rule</h2>
    <div className="radio-grid">{[
      ['weighted_class_share','Weighted chamber shares','Combine results using the share of each participating chamber.'],
      ['chamber_consent','Chamber consent','Require the participating chambers you select to approve separately.'],
    ].map(([value,label,help]) => <label key={value}><input type="radio" name="method" checked={configuration.method === value}
      onChange={() => update({method:value as Configuration['method'], ...(value === 'chamber_consent' && {
        chambers:configuration.chambers.map(chamber => chamber.participation === 'included'
          ? {...chamber,consentRequired:chamber.consentRequired ?? false} : chamber),
      })})} /> <strong>{label}</strong><small>{help}</small></label>)}</div>
    <h2>Participating chambers</h2>
    {!weighted && <p>Check <strong>Require consent</strong> for each chamber that must meet quorum and approve the decision. Leave it unchecked to count that chamber’s votes without requiring its approval.</p>}
    <table className={weighted ? undefined : 'consent-chambers'}>
      <colgroup><col /><col /><col />{weighted && <col />}</colgroup>
      <thead><tr><th>Chamber</th><th>Participation</th><th>{weighted ? 'Relative weight' : 'Consent'}</th>{weighted && <th>Calculated share</th>}</tr></thead>
      <tbody>{registry.map(item => {
        const row = configuration.chambers.find(candidate => candidate.class === item.class) ?? { class:item.class };
        return <tr key={item.class}><th scope="row">{item.name}</th><td data-label="Participation">
          <select aria-label={item.name + ' participation'} value={row.participation ?? ''} onChange={e => chamber(item.class,
            {participation:e.target.value as ConfigurationChamber['participation'] || undefined,
              ...(configuration.method === 'chamber_consent' && e.target.value === 'included' && {consentRequired:row.consentRequired ?? false})})}><option value="">Choose…</option>
            <option value="included">Participates</option><option value="excluded">Excluded</option></select></td>
          <td data-label={weighted ? 'Relative weight' : 'Consent'}>{weighted ?
            <input aria-label={item.name + ' relative weight'} inputMode="decimal" placeholder="Set weight" value={row.relativeWeight ?? ''}
              disabled={row.participation === 'excluded'} pattern="(0|[1-9][0-9]{0,17})(\.[0-9]{1,9})?"
              onChange={e => chamber(item.class,{relativeWeight:e.target.value || undefined})} /> :
            row.participation === 'included' ? <label className="voting-checkbox">
              <input type="checkbox" aria-label={'Require consent from ' + item.name} checked={row.consentRequired ?? false}
                onChange={e => chamber(item.class,{consentRequired:e.target.checked})} />
              <span>Require consent</span>
            </label> : <span>—</span>}</td>
          {weighted && <td data-label="Share"><span>{total > 0 && row.participation === 'included' && row.relativeWeight
            ? new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:2}).format(Number(row.relativeWeight)/total) : '—'}</span></td>}</tr>;
      })}</tbody>
    </table>
    <details className="fold" open><summary>Approval and quorum</summary><div className="stack">
      {weighted && <div className="two">{threshold('Overall approval',configuration.approval,approval => update({approval}))}
        {selection('Quorum requirement', configuration.requireAllClassQuorums === undefined ? undefined :
          configuration.requireAllClassQuorums ? 'true' : 'false',
          [['true','All participating chambers'],['false','Any weighted chamber']] as const, value => update({requireAllClassQuorums:value === 'true'}))}</div>}
      {included.map(row => <fieldset key={row.class} className="rule-fields"><legend>{registry.find(item => item.class === row.class)?.name}</legend>
        {threshold('Chamber approval',row.approval,approval => chamber(row.class,{approval}))}
        {threshold('Required quorum',row.quorum,quorum => chamber(row.class,{quorum}))}
        {selection('Vote weights',row.weightBy,[['eligible_member','Equal member weights'],['eligible_capital_interest','Eligible capital interest']] as const,
          weightBy => chamber(row.class,{weightBy}))}
        {selection('Quorum counts',row.quorumBy,[['eligible_slots','Eligible slots'],['eligible_weight','Eligible weight']] as const,
          quorumBy => chamber(row.class,{quorumBy}))}
        {selection('Approval counts',row.approvalDenominator,approvalCountOptions,approvalDenominator => chamber(row.class,{approvalDenominator}), {
          id: hintId + '-' + row.class, text: 'Approval percentage is the share of the selected votes or voting power that approved.',
        })}
      </fieldset>)}
    </div></details>
    <details className="fold"><summary>Abstentions, ties, and members in multiple chambers</summary><div className="stack">
      <label className="voting-checkbox"><input type="checkbox" checked={configuration.allowAbstention ?? false}
        aria-describedby={hintId + '-abstention'}
        onChange={e => update({allowAbstention:e.target.checked})} /> <span>Offer abstention</span></label>
      <p id={hintId + '-abstention'}>{configuration.allowAbstention
        ? 'Voters can choose Approve, Reject, or Abstain. A cast abstention counts toward quorum.'
        : 'Voters can choose Approve or Reject. A member who skips the ballot adds no turnout.'}</p>
      <p>This setting applies to all chambers. Each chamber’s <strong>Approval counts</strong> setting determines the effect on its approval percentage.</p>
      {selection('Eligible in multiple chambers',configuration.multiClass,multipleChamberOptions,multiClass => update({multiClass}), {
        id: hintId + '-multiple-chambers', text: 'Choose whether someone eligible in several chambers can vote in one of them or in each.',
      })}
      {selection('Tally visibility',configuration.tallyVisibility,tallyVisibilityOptions,tallyVisibility => update({tallyVisibility}), {
        id: hintId + '-tally-visibility', text: 'Choose who can see the combined vote totals for each chamber after finalization. Individual votes stay private.',
      })}
      {selection('Effective timing',configuration.effectiveTiming,effectiveTimingOptions,effectiveTiming => update({effectiveTiming}), {
        id: hintId + '-effective-timing', text: 'Choose when an adopted edition becomes the version in force.',
      })}
      <AmendmentRuleFields rule={configuration.bylawAmendment} ordinary={configuration.chambers}
        chambers={registry} founding change={change && (bylawAmendment => update({ bylawAmendment }))} />
    </div></details>
    {children}
  </section>;
}
