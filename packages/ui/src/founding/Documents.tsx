import { useState } from 'react';
import type { VotingRules } from '../../../contracts/src/voting-rules.ts';
import type { FoundingDocument, FoundingDraft } from '../../../founding/src/model.ts';
import { useVotingRuleMethod, VotingRuleFields } from '../work/VotingRuleFields.tsx';

const blank: FoundingDocument = { title: '', summary: '', bodyMarkdown: '', ratifiedOn: '', ratificationReference: '' };

function initialRules(chambers: FoundingDraft['chambers']): VotingRules {
  const reviewed = chambers.filter(entry => entry.admissionMode === 'administrator_review');
  const included = reviewed.length ? reviewed : chambers;
  const approval = { basisPoints: 6000, comparison: 'at_least' as const };
  return { chambers: included.map(entry => ({ class: entry.class, weightBy: 'eligible_member', approval,
    quorum: { basisPoints: 5000, comparison: 'at_least' }, quorumBy: 'eligible_slots', approvalDenominator: 'all_cast_weight' })),
  aggregation: { method: 'weighted_class_share', classWeights: included.map(entry => ({ class: entry.class, weight: '1' })), approval, requireAllClassQuorums: true },
  multiClass: 'one_slot_total', allowAbstention: true, tallyVisibility: 'members_after_finalization', effectiveTiming: 'scheduled_in_ballot' };
}

function DocumentFields({ value, update }: { value: FoundingDocument; update: (document: FoundingDocument) => void }) {
  return <>
    <label className="setup-field">Title<input required maxLength={240} value={value.title} onChange={e => update({ ...value, title: e.target.value })} /></label>
    <label className="setup-field">Summary<input required maxLength={8000} value={value.summary} onChange={e => update({ ...value, summary: e.target.value })} /></label>
    <label className="setup-field">Document text<textarea required rows={3} value={value.bodyMarkdown} onChange={e => update({ ...value, bodyMarkdown: e.target.value })} /></label>
    <div className="setup-split">
      <label className="setup-field">Ratified on<input required type="date" value={value.ratifiedOn} onChange={e => update({ ...value, ratifiedOn: e.target.value })} /></label>
      <label className="setup-field">Ratification reference<input required maxLength={8000} value={value.ratificationReference}
        onChange={e => update({ ...value, ratificationReference: e.target.value })} /></label>
    </div>
  </>;
}

export function FoundingDocuments({ draft, save, back, busy }: { draft: FoundingDraft; save: (draft: FoundingDraft) => void; back: () => void; busy: boolean }) {
  const [bylaws, setBylaws] = useState(draft.bylaws ?? blank);
  const [policy, setPolicy] = useState(draft.policy?.document ?? blank);
  const [rules, setRules] = useState(draft.policy?.rules ?? initialRules(draft.chambers));
  const setMethod = useVotingRuleMethod(rules, setRules);
  return <form className="setup-form" onSubmit={event => { event.preventDefault(); save({ ...draft, bylaws, policy: { document: policy, rules } }); }}>
    <section className="setup-panel"><h2>Bylaws</h2><DocumentFields value={bylaws} update={setBylaws} /></section>
    <section className="setup-panel"><h2>Initial voting policy</h2><DocumentFields value={policy} update={setPolicy} />
      <VotingRuleFields founding rules={rules} update={setRules} setMethod={setMethod} availableChambers={draft.chambers} />
      <div className="setup-actions"><button className="primary-action" disabled={busy}>Save and review</button>
        <button className="text-action" type="button" onClick={back}>Back to chambers</button></div>
    </section>
  </form>;
}
