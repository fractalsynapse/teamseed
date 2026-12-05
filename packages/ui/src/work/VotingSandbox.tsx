import { useState, type FormEvent } from 'react';
import type { evaluateVotingPolicy } from '../../../governance/src/policy-evaluation.ts';
import type { VotingRules } from '../../../governance/src/voting-tally.ts';
import { classNames } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Result = Awaited<ReturnType<typeof evaluateVotingPolicy>>;
const outcomes = { adopted: 'Adopted in this test', rejected: 'Rejected in this test', no_quorum: 'Quorum was not met in this test' };
const samples = {
  supplier: { eligible: '25', approve: '12', reject: '4', abstain: '2' },
  customer: { eligible: '16', approve: '8', reject: '2', abstain: '1' },
  employee: { eligible: '15', approve: '6', reject: '4', abstain: '0' },
  investor: { eligible: '6', approve: '3', reject: '1', abstain: '1' },
};

export function VotingSandbox({ endpoint, csrf, rules }: { endpoint: string; csrf: string; rules: VotingRules }) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [result, setResult] = useState<Result>();
  function evaluate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(undefined);
    const values = new FormData(event.currentTarget);
    const chambers = rules.chambers.map(({ class: chamber, weightBy }) => {
      const field = (key: string) => String(values.get(`${chamber}-${key}`) ?? '0');
      const eligibleSlots = Number(field('eligible'));
      const [approve, reject, abstain] = ['approve', 'reject', 'abstain'].map(field);
      const equalWeight = weightBy === 'eligible_member';
      return { class: chamber, eligibleSlots, approve, reject, abstain,
        eligibleWeight: equalWeight ? String(eligibleSlots) : field('weight'),
        castSlots: equalWeight ? Number(approve) + Number(reject) + Number(abstain) : Number(field('cast')) };
    });
    void submit<Result>(endpoint, { rules, chambers }, setResult);
  }

  return <>
    {result && <div className="sandbox-result" role="status">
      <h3>{outcomes[result.outcome]}</h3>
      <ul>{result.classTallies.map((row) => <li key={row.class}>
        <strong>{classNames[row.class]}</strong> · {row.castSlots} of {row.eligibleSlots} voted · {row.quorumMet ? 'Quorum met' : 'Below quorum'}
      </li>)}</ul>
    </div>}
    <form className="record-command sandbox-form" onSubmit={evaluate}>
      {rules.chambers.map(({ class: chamber, weightBy }) => {
        const capital = weightBy === 'eligible_capital_interest';
        const entry = samples[chamber];
        const choices = rules.allowAbstention ? ['approve', 'reject', 'abstain'] as const : ['approve', 'reject'] as const;
        const fields = [{ key: 'eligible', label: 'Eligible slots', value: entry.eligible, integer: true },
          ...(capital ? [{ key: 'weight', label: 'Eligible weight', value: '0', integer: false },
            { key: 'cast', label: 'Cast slots', value: '0', integer: true }] : []),
          ...choices.map((key) => ({
            key, label: `${key[0].toUpperCase()}${key.slice(1)}`, value: capital ? '0' : entry[key], integer: !capital,
          }))];
        return <fieldset key={chamber}>
          <legend>{classNames[chamber]}</legend>
          <div className="sample-fields">{fields.map(({ key, label, value, integer }) => <label key={key}>{label}
            <input name={`${chamber}-${key}`} type="text" inputMode={integer ? 'numeric' : 'decimal'} required
              pattern={integer ? '(0|[1-9][0-9]{0,14})' : '(0|[1-9][0-9]{0,17})(\\.[0-9]{1,9})?'} defaultValue={value} />
          </label>)}</div>
        </fieldset>;
      })}
      {error && <p role="alert">{error}</p>}
      <div><button className="primary-action" type="submit" disabled={busy}>{busy ? 'Testing…' : 'Test policy'}</button></div>
    </form>
  </>;
}
