import { amendmentVotingRules } from '../../../governance/src/voting-rules.ts';
import { useState, type FormEvent } from 'react';
import type { getBallot } from '../../../governance/src/ballot-detail.ts';
import type { Choice, getVoteReceipt } from '../../../governance/src/ballot-participation.ts';
import { chamberLabel, membershipDeadline } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Detail = Awaited<ReturnType<typeof getBallot>>;
type Receipt = Awaited<ReturnType<typeof getVoteReceipt>>;
type Capacity = Detail['slots'][number];

export function ReceiptFacts({ receipt, link, capacity, candidate, mode, candidatePath, linkLabel, stacked }: {
  receipt: Receipt; link?: boolean; capacity?: Capacity; candidate?: { title: string; number: number };
  mode?: Detail['ballot']['mode']; candidatePath?: string; linkLabel?: string; stacked?: boolean;
}) {
  const candidateLabel = candidate && `${candidate.title} · v${candidate.number}`;
  const chamber = receipt.class ?? capacity?.class;
  const capacityLabel = chamber && `${chamberLabel(chamber, receipt.chamberName ?? capacity?.chamberName, true)}${capacity?.representedName ? ` · ${capacity.representedName}` : ''}`;
  return <div className="vote-receipt">
    <h2>Vote received</h2>
    <p>{mode === 'sandbox' ? 'Your vote was recorded for this sandbox ballot.' : candidate ? `Your vote on v${candidate.number} was recorded.` : 'Your vote was recorded.'}</p>
    <dl className={stacked ? 'ballot-facts' : 'record-facts'}>
      <div><dt>Candidate</dt><dd>{candidateLabel && candidatePath ? <a href={candidatePath}>{candidateLabel}</a>
        : candidateLabel ?? <code>{receipt.candidateVersionId}</code>}</dd></div>
      {capacityLabel && <div><dt>Capacity</dt><dd>{capacityLabel}</dd></div>}
      <div><dt>Received</dt><dd><time dateTime={receipt.receivedAt}>{membershipDeadline(receipt.receivedAt)}</time></dd></div>
      <div><dt>Receipt ID</dt><dd>{link ? receipt.id : <code>{receipt.id}</code>}</dd></div>
    </dl>
    {link && <a className="secondary-action editorial-button" href={receipt.path}>{linkLabel ?? 'Open vote receipt'} <span aria-hidden="true">→</span></a>}
  </div>;
}

export function BallotVote({ detail, endpoint, csrf, receipts, focused }: {
  detail: Detail; endpoint: string; csrf: string; receipts: Receipt[]; focused?: boolean;
}) {
  const rules = detail.amendmentConsent ? amendmentVotingRules(detail.policy.rules, detail.amendmentConsent) : detail.policy.rules;
  const eligible = detail.slots.filter(({ state }) => state === 'eligible');
  const available = rules.chambers.flatMap((chamber) => eligible.filter((slot) => slot.class === chamber.class));
  const [capacity, setCapacity] = useState(available.length === 1 ? available[0].id : '');
  const [choice, setChoice] = useState<Choice>();
  const [saved, setSaved] = useState<Receipt[]>([]);
  const confirmed = [...receipts, ...saved];
  const { submit, busy, error } = useBrowserOperation(csrf);
  const active = available.filter(({ id, class: chamber }) => !saved.some((receipt) => id === receipt.participationId
    || rules.multiClass === 'one_slot_total'
    || available.find((slot) => slot.id === receipt.participationId)?.class === chamber));
  const aggregation = rules.aggregation;
  const singleCapacity = active.length === 1 && !saved.length;
  const shares = aggregation.method === 'weighted_class_share' ? aggregation.classWeights : [];
  const total = shares.reduce((sum, entry) => sum + Number(entry.weight), 0);
  function cast(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!capacity || !choice) return;
    void submit<Receipt>(endpoint, { candidateVersionId: detail.candidate.id, participationId: capacity, choice }, (result) => {
      setSaved((prior) => [...prior, result]);
      setCapacity('');
      setChoice(undefined);
    });
  }

  return <>
    {confirmed.map((entry, index) => {
      const slot = detail.slots.find(({ id }) => id === entry.participationId);
      return <div role={index >= receipts.length ? 'status' : undefined} key={entry.id}>
        <ReceiptFacts receipt={entry} link candidate={detail.candidate} candidatePath={detail.candidate.path} mode={detail.ballot.mode}
          capacity={slot} linkLabel={confirmed.length > 1 && slot ? `Open ${chamberLabel(slot.class, slot.chamberName).toLowerCase()} vote receipt` : undefined} />
      </div>;
    })}
    {active.length > 0 ? <form className="record-command" onSubmit={cast}>
      <fieldset className={singleCapacity ? 'single-capacity' : undefined}>
        <legend>{active.length === 1 ? 'Your voting capacity' : 'Choose your chamber'}</legend>
        {active.length > 1 && <p className="capacity-instructions">{rules.multiClass === 'one_slot_total'
          ? 'You have one vote on this ballot. Choose the capacity you want to use.'
          : 'Choose an eligible capacity to cast a vote in that chamber.'}</p>}
        <div className="capacity-options">{active.map((slot) => {
          const capacityChamber = chamberLabel(slot.class, slot.chamberName, true);
          const share = shares.find((item) => item.class === slot.class);
          const capital = detail.policy.rules.chambers.some((chamber) => chamber.class === slot.class && chamber.weightBy === 'eligible_capital_interest');
          const weight = `${slot.weight} ${capital ? 'voting weight' : slot.weight === '1' ? 'vote' : 'votes'}`;
          const chamberShare = share && total > 0 && new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 }).format(Number(share.weight) / total);
          const consent = aggregation.method === 'chamber_consent' && aggregation.requiredClasses.includes(slot.class);
          if (focused && singleCapacity) return <dl className="ballot-facts" key={slot.id}>
            <div><dt>Chamber</dt><dd>{capacityChamber}</dd></div>
            <div><dt>{slot.representedName ? 'Representing' : 'Capacity'}</dt><dd>{slot.representedName ?? 'Individual membership'}</dd></div>
            <div><dt>Your weight in this chamber</dt><dd>{weight}</dd></div>
            {chamberShare && <div><dt>Chamber share of the combined result</dt><dd>{chamberShare}</dd></div>}
            {consent && <div><dt>Chamber consent</dt><dd>Required under this policy</dd></div>}
          </dl>;
          return singleCapacity ? <div className="capacity" key={slot.id}>
            <span className="capacity-heading"><strong>{capacityChamber}</strong><small>Eligible</small></span>
            <p>{slot.representedName ? `Representing ${slot.representedName}` : 'Individual membership'}</p>
            <dl className="capacity-facts">
              <div><dt>Your weight in this chamber</dt><dd>{weight}</dd></div>
              {chamberShare && <div><dt>Chamber share of the combined result</dt><dd>{chamberShare}</dd></div>}
            </dl>
            {consent && <p>Consent from this chamber is required</p>}
          </div>
            : <label className="capacity" key={slot.id}><input type="radio" name="capacity" checked={capacity === slot.id}
              onChange={() => setCapacity(slot.id)} /><span><strong>{capacityChamber}</strong>
                <span>{`${slot.representedName ?? 'Individual membership'} · ${weight} within chamber`}</span>
                {chamberShare && <span>{`Chamber share of the combined result · ${chamberShare}`}</span>}
                {consent && <span>Consent from this chamber is required</span>}
              </span></label>;
        })}</div>
      </fieldset>
      <fieldset className="vote-choices" disabled={!capacity || busy}><legend>{focused ? 'Your vote' : 'Your choice'}</legend>
        <div className="vote-choice-options">{detail.choices.map((item) => {
          const label = item === 'abstain' ? 'Abstain' : `${item === 'approve' ? 'Approve' : 'Reject'} v${detail.candidate.number}`;
          const description = { approve: 'Adopt the exact candidate.', reject: 'Keep the current governing edition.', abstain: 'Participate without choosing a side.' }[item];
          return <label className={focused ? 'focused-vote-choice' : 'check-option'} key={item}>
            <input type="radio" name="vote-choice" required checked={choice === item} onChange={() => setChoice(item)} />
            {focused ? <span><strong>{label}</strong><small>{description}</small></span> : label}
          </label>;
        })}</div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="command-actions"><button className="primary-action editorial-button" disabled={!capacity || !choice || busy} type="submit">Cast vote</button>
        {!focused && <a href="#how-votes-count">How votes count</a>}</div>
    </form> : !confirmed.length && <p>{detail.ballot.state === 'scheduled' ? 'Voting starts when the ballot opens.'
      : detail.ballot.state === 'open' ? 'You have no available voting capacity on this ballot.' : 'Voting is closed.'}</p>}
  </>;
}
