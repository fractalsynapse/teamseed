import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { evaluateVotingPolicy } from '../../../governance/src/policy-evaluation.ts';
import { amendmentVotingRules, type AmendmentScenario, type VotingRules } from '../../../governance/src/voting-rules.ts';
import type { ChamberLabel } from '../../../access/src/membership/chamber-labels.ts';
import { displayApproval } from '../../../governance/src/voting-tally.ts';
import { chamberLabel } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import type { SandboxInput, SectionLink } from '../../../founding/src/redesign-model.ts';

type Result = Awaited<ReturnType<typeof evaluateVotingPolicy>>;
const outcomes = { adopted: 'Adopted in this test', rejected: 'Rejected in this test', no_quorum: 'Quorum was not met in this test' };
const focusedOutcomes = { adopted: 'Adopted in this sample', rejected: 'Rejected in this sample', no_quorum: 'Quorum was not met in this sample' };
const samples = {
  supplier: { eligible: '25', approve: '12', reject: '4', abstain: '2' },
  customer: { eligible: '16', approve: '8', reject: '2', abstain: '1' },
  employee: { eligible: '15', approve: '6', reject: '4', abstain: '0' },
  investor: { eligible: '6', approve: '3', reject: '1', abstain: '1' },
};
const emptySample = { eligible: '0', approve: '0', reject: '0', abstain: '0' };

export function VotingSandbox({ endpoint, csrf, rules, chamberLabels, compactResult = false, runSample = false, editorial = false, focused = false, founding }: {
  endpoint: string; csrf: string; rules: VotingRules; chamberLabels?: ChamberLabel[]; compactResult?: boolean; runSample?: boolean; editorial?: boolean; focused?: boolean;
  founding?: Omit<SandboxInput, 'chambers'>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [result, setResult] = useState<Result>();
  const [approval, setApproval] = useState<ReturnType<typeof displayApproval>>();
  const [editingSample, setEditingSample] = useState(false);
  const [scenario, setScenario] = useState<'ordinary' | AmendmentScenario['phase']>('ordinary');
  const samplingAmendment = scenario !== 'ordinary' && rules.bylawAmendment;
  const sampleChambers = samplingAmendment ? samplingAmendment.chambers : rules.chambers;
  const [separateApprovals, setSeparateApprovals] = useState<{ section: SectionLink; status: 'not_evaluated' }[]>([]);
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
  const nameOf = (chamber: string, currentName?: string) => chamberLabel(chamber,
    chamberLabels?.find(item => item.class === chamber)?.name ?? currentName);
  useEffect(() => { if (runSample) form.current?.requestSubmit(); }, [runSample]);
  const aggregation = rules.aggregation.method === 'weighted_class_share' ? 'weighted' : 'combined';
  const combined = approval?.combined == null ? null : `${percent.format(approval.combined)} ${aggregation} approval`;
  const quorum = result?.classTallies.length && result.classTallies.every((row) => row.quorumMet)
    ? result.classTallies.length === 4 ? 'Quorum met in all four chambers' : 'Quorum met in every chamber'
    : 'One or more chambers missed quorum';
  function evaluate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(undefined);
    const values = new FormData(event.currentTarget);
    const chambers = sampleChambers.map(({ class: chamber, weightBy }) => {
      const field = (key: string) => String(values.get(`${chamber}-${key}`) ?? '0');
      const eligibleSlots = Number(field('eligible'));
      const [approve, reject, abstain] = ['approve', 'reject', 'abstain'].map(field);
      const equalWeight = weightBy === 'eligible_member';
      return { class: chamber, eligibleSlots, approve, reject, abstain,
        eligibleWeight: equalWeight ? String(eligibleSlots) : field('weight'),
        castSlots: equalWeight ? Number(approve) + Number(reject) + Number(abstain) : Number(field('cast')) };
    });
    const amendmentScenario = scenario === 'ordinary' ? undefined : {
      phase: scenario, asOf: new Date(String(values.get('amendment-as-of'))).toISOString(),
      ...(scenario === 'caretaker' && { previouslyActivatedClasses: values.getAll('activated-chamber').map(String) }),
    };
    const receive = (evaluated: Result) => {
      setResult(evaluated);
      const selected = evaluated.amendmentConsent ? amendmentVotingRules(rules, evaluated.amendmentConsent) : rules;
      setApproval(selected.chambers.length ? displayApproval(selected,
        chambers.filter(sample => selected.chambers.some(chamber => chamber.class === sample.class))) : undefined);
      if (compactResult || focused) setEditingSample(false);
    };
    const sample = { chambers, ...(amendmentScenario && { amendmentScenario }) };
    if (founding) void submit<{evaluation: Result; separateApprovals: typeof separateApprovals}>(endpoint, { ...founding, ...sample }, report => {
      setSeparateApprovals(report.separateApprovals); receive(report.evaluation);
    });
    else void submit<Result>(endpoint, { rules, ...sample }, receive);
  }

  const sampleForm = <form ref={form} className="record-command sandbox-form" onSubmit={evaluate} hidden={compactResult && Boolean(result) && !editingSample}>
    {rules.bylawAmendment && <label>Rule to test<select value={scenario} onChange={event => {
      setScenario(event.currentTarget.value as typeof scenario); setResult(undefined); setApproval(undefined);
    }}><option value="ordinary">Ordinary voting</option><option value="standard">Bylaw amendment</option>
      {rules.bylawAmendment.caretaker && <option value="caretaker">Bylaw amendment during caretaker</option>}</select></label>}
    {samplingAmendment && <label>Sample date and time<input name="amendment-as-of" type="datetime-local" required /></label>}
    {scenario === 'caretaker' && <fieldset><legend>Chambers already activated before this sample</legend>
      {sampleChambers.map(chamber => <label key={chamber.class} className="check-option">
        <input type="checkbox" name="activated-chamber" value={chamber.class} />{nameOf(chamber.class)}
      </label>)}
      <p>Enter zero votes for any chamber still below the activation minimum.</p>
    </fieldset>}
    {sampleChambers.map(({ class: chamber, weightBy }) => {
      const capital = weightBy === 'eligible_capital_interest';
      const entry = !samplingAmendment && Object.hasOwn(samples, chamber) ? samples[chamber as keyof typeof samples] : emptySample;
      const choices = rules.allowAbstention ? ['approve', 'reject', 'abstain'] as const : ['approve', 'reject'] as const;
      const fields = [{ key: 'eligible', label: 'Eligible slots', value: entry.eligible, integer: true },
        ...(capital ? [{ key: 'weight', label: 'Eligible weight', value: '0', integer: false },
          { key: 'cast', label: 'Cast slots', value: '0', integer: true }] : []),
        ...choices.map((key) => ({
          key, label: `${key[0].toUpperCase()}${key.slice(1)}`, value: capital ? '0' : entry[key], integer: !capital,
        }))];
      return <fieldset key={scenario + chamber}>
        <legend>{nameOf(chamber)}</legend>
        <div className="sample-fields">{fields.map(({ key, label, value, integer }) => <label key={key}>{label}
          <input name={`${chamber}-${key}`} type="text" inputMode={integer ? 'numeric' : 'decimal'} required
            pattern={integer ? '(0|[1-9][0-9]{0,14})' : '(0|[1-9][0-9]{0,17})(\\.[0-9]{1,9})?'} defaultValue={value} />
        </label>)}</div>
      </fieldset>;
    })}
    {error && <p role="alert">{error}</p>}
    <div><button className={editorial ? 'primary-action editorial-button' : 'primary-action'} type="submit" disabled={busy}>{busy ? 'Testing…' : 'Test policy'}</button></div>
  </form>;

  const consentNote = result?.amendmentConsent && <p>Required chambers{' '}
    {result.amendmentConsent.requiredClasses.map(key => nameOf(key)).join(', ') || 'None'}.{' '}
    {result.amendmentConsent.exemptClasses.length > 0 && `Exempt: ${result.amendmentConsent.exemptClasses.map(key => nameOf(key)).join(', ')}.`}</p>;

  if (focused) return <>
    <section className="organization-panel record-review" aria-label="Sample votes" hidden={Boolean(result) && !editingSample}>
      <h2>Sample votes</h2><p>Enter sample counts to evaluate the rule.</p>{sampleForm}
    </section>
    {result && !editingSample && <div className="organization-panels">
      <section className="organization-panel record-review" aria-label="Sample results">
        <h2>Sample results</h2><p>Outcome with these sample votes</p>
        <div className="focused-sample-outcome" role="status">
          <span className={`chamber-config-status${result.outcome === 'adopted' ? '' : ' attention'}`}>{focusedOutcomes[result.outcome]}</span>
        </div>
        {consentNote}
        <button type="button" className="secondary-action editorial-button focused-sample-edit" onClick={() => setEditingSample(true)}>Edit sample votes</button>
      </section>
      <section className="organization-panel" aria-label="Sample electorate"><h2>Sample electorate</h2>
        <ul className="chamber-config-rows">{result.classTallies.map(row => <li key={row.class}>
          <div><strong>{nameOf(row.class, row.chamberName)}</strong><p>{row.eligibleSlots} eligible</p></div>
          <span className={`chamber-config-status${row.quorumMet ? '' : ' attention'}`}>{row.quorumMet ? 'Quorum met' : 'Below quorum'}</span>
        </li>)}</ul>
      </section>
    </div>}
  </>;

  return <>
    {result && <div className="sandbox-result" role="status">
      <h3>{compactResult && combined ? combined : outcomes[result.outcome]}</h3>
      {consentNote}
      {founding && <p>Policy tally for sample votes only.{separateApprovals.length === 1 ? ' One separate approval still needs verification.'
        : separateApprovals.length > 1 ? ` ${separateApprovals.length} separate approvals still need verification.` : ''}</p>}
      {compactResult && <p>{combined && `${outcomes[result.outcome]}. `}{result.classTallies.length > 0 && result.classTallies.every(({ quorumMet }) => quorumMet)
        ? 'All chambers meet quorum.' : 'One or more chambers missed quorum.'}</p>}
      {!compactResult && <p className="sample-summary">
        {combined && <strong>{combined}</strong>}
        {combined ? ` · ${quorum}` : quorum}
      </p>}
      <ul>{result.classTallies.map((row) => {
        const chamberApproval = approval?.individual.get(row.class);
        const rate = chamberApproval == null ? '' : `${percent.format(chamberApproval)} approval · `;
        const tally = [rate, row.castSlots, ' of ', row.eligibleSlots, ' voted', row.quorumMet ? '' : ' · Below quorum'];
        return <li key={row.class}>
          <strong>{nameOf(row.class, row.chamberName)}</strong>
          <span>{compactResult ? tally : tally.join('')}</span>
        </li>;
      })}</ul>
    </div>}
    {compactResult && result && !editingSample && <button type="button" className="secondary-action" onClick={() => setEditingSample(true)}>Edit sample votes</button>}
    {sampleForm}
  </>;
}
