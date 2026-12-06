import { useState, type FormEvent } from 'react';
import type { getBallot } from '../../../governance/src/ballot-detail.ts';
import type { Choice, getVoteReceipt } from '../../../governance/src/ballot-participation.ts';
import { classNames, membershipTime } from './membership-labels.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Detail = Awaited<ReturnType<typeof getBallot>>;
type Receipt = Awaited<ReturnType<typeof getVoteReceipt>>;
type Capacity = Detail['slots'][number];

export function ReceiptFacts({ receipt, link, capacity, candidate, mode, candidatePath }: {
  receipt: Receipt; link?: boolean; capacity?: Capacity; candidate?: { title: string; number: number };
  mode?: Detail['ballot']['mode']; candidatePath?: string;
}) {
  return <div className="vote-receipt">
    <h2>Vote received</h2>
    <p>{mode === 'sandbox' ? 'Your vote was recorded for this sandbox ballot.' : candidate ? `Your vote on v${candidate.number} was recorded.` : 'Your vote was recorded.'}</p>
    <dl>
      <div><dt>Candidate</dt><dd>{candidate && candidatePath ? <a href={candidatePath}>{candidate.title} · v{candidate.number}</a>
        : candidate ? `${candidate.title} · v${candidate.number}` : <code>{receipt.candidateVersionId}</code>}</dd></div>
      {capacity && <div><dt>Capacity</dt><dd>{classNames[capacity.class]} chamber{capacity.representedName && ` · ${capacity.representedName}`}</dd></div>}
      <div><dt>Received</dt><dd><time dateTime={receipt.receivedAt}>{membershipTime(receipt.receivedAt)}</time></dd></div>
      <div><dt>Receipt ID</dt><dd><code>{receipt.id}</code></dd></div>
    </dl>
    {link && <a className="secondary-action" href={receipt.path}>Open vote receipt <span aria-hidden="true"> →</span></a>}
  </div>;
}

export function BallotVote({ detail, endpoint, csrf, receiptTemplate }: { detail: Detail; endpoint: string; csrf: string; receiptTemplate: string }) {
  const available = detail.slots.filter(({ state }) => state === 'eligible');
  const accepted = detail.slots.filter(({ state, receiptId }) => state === 'accepted' && receiptId);
  const [capacity, setCapacity] = useState(available.length === 1 ? available[0].id : '');
  const [choice, setChoice] = useState<Choice>();
  const [saved, setSaved] = useState<Receipt[]>([]);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const active = available.filter(({ id, class: chamber }) => !saved.some((receipt) => id === receipt.participationId
    || detail.policy.rules.multiClass === 'one_slot_total'
    || available.find((slot) => slot.id === receipt.participationId)?.class === chamber));
  const aggregation = detail.policy.rules.aggregation;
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
    {saved.map((entry) => <div role="status" key={entry.id}><ReceiptFacts receipt={entry} link candidate={detail.candidate} candidatePath={detail.candidate.path} mode={detail.ballot.mode}
      capacity={detail.slots.find(({ id }) => id === entry.participationId)} /></div>)}
    {accepted.length > 0 && <section className="vote-recorded" aria-label="Vote received">
      <h3>Vote received</h3>
      {accepted.map((slot) => <div key={slot.id}>
        <p>{classNames[slot.class]} chamber{slot.representedName && ` · ${slot.representedName}`}</p>
        <a className="secondary-action" href={receiptTemplate.replace('RECEIPT_ID', slot.receiptId!)}>
          {accepted.length > 1 ? `Open ${classNames[slot.class].toLowerCase()} vote receipt` : 'Open vote receipt'}
        </a>
      </div>)}
    </section>}
    {active.length > 0 ? <form className="record-command" onSubmit={cast}>
      <fieldset className={singleCapacity ? 'single-capacity' : undefined}>
        <legend>{active.length === 1 ? 'Your voting capacity' : 'Choose your chamber'}</legend>
        {active.map((slot) => {
          const share = shares.find((item) => item.class === slot.class);
          const capital = detail.policy.rules.chambers.some((chamber) => chamber.class === slot.class && chamber.weightBy === 'eligible_capital_interest');
          const description = <span><span className="capacity-heading"><strong>{classNames[slot.class]} chamber</strong>
            {active.length === 1 && <small>Eligible</small>}</span>
            <span>{slot.representedName ? `Representing ${slot.representedName}` : 'Individual membership'}</span>
            <span className="capacity-facts"><span>Your weight in this chamber<strong>{slot.weight} {capital ? 'voting weight' : 'vote'}</strong></span>
              {share && total > 0 && <span>Chamber share of the combined result<strong>{new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 }).format(Number(share.weight) / total)}</strong></span>}</span>
            {aggregation.method === 'chamber_consent' && aggregation.requiredClasses.includes(slot.class) && <span>Consent from this chamber is required</span>}
          </span>;
          return singleCapacity ? <div className="capacity" key={slot.id}>{description}</div>
            : <label className="capacity" key={slot.id}><input type="radio" name="capacity" checked={capacity === slot.id}
              onChange={() => setCapacity(slot.id)} />{description}</label>;
        })}
      </fieldset>
      <fieldset className="vote-choices" disabled={!capacity || busy}><legend>Your choice</legend>
        <div className="vote-choice-options">{detail.choices.map((item) => <label className="check-option" key={item}>
          <input type="radio" name="vote-choice" required checked={choice === item} onChange={() => setChoice(item)} />
          {item === 'abstain' ? 'Abstain' : `${item === 'approve' ? 'Approve' : 'Reject'} v${detail.candidate.number}`}
        </label>)}</div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="command-actions"><button className="primary-action" disabled={!capacity || !choice || busy} type="submit">Cast vote</button>
        <a href="#how-votes-count">How votes count</a></div>
    </form> : !saved.length && !accepted.length && <p>{detail.ballot.state === 'scheduled' ? 'Voting starts when the ballot opens.'
      : detail.ballot.state === 'open' ? 'You have no available voting capacity on this ballot.' : 'Voting is closed.'}</p>}
  </>;
}
