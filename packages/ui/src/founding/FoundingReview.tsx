import { useState, type ReactNode } from 'react';
import type { SetupEditing, SetupStep } from '../../../founding/src/model.ts';
import type { ExactCompletion } from '../../../founding/src/redesign-model.ts';
import { type SetupEndpoints, readDraftUrl } from './draft-browser.ts';
import { DraftLink, DraftPill, type VisitDraft } from './DraftReader.tsx';
import { SetupHeading, type SaveDraft } from './setup-controls.tsx';
import { useDraftResource } from './useDraftResource.ts';
import type { Snapshot } from '../../../founding/src/draft-model.ts';
import { missingVotingRuleGuidance } from './voting-copy.ts';

export function FoundingReview({ saved, endpoints, save, visit, navigate, record, busy, dirty, help }: {
  saved: SetupEditing; endpoints: SetupEndpoints; save: SaveDraft; visit: VisitDraft; navigate: (step: SetupStep) => void;
  record: (input: ExactCompletion) => void; busy: boolean; dirty: () => void; help?: ReactNode;
}) {
  const [attestation, setAttestation] = useState(false);
  const id = saved.documentDrafts.bylaws;
  const exact = useDraftResource<Snapshot>(id ? readDraftUrl(endpoints, 'bylaws', id) : undefined);
  const configuration = saved.votingConfiguration;
  const ratification = saved.ratifications.bylaws;
  const approval = saved.configurationApproval;
  const votingIssue = configuration && (configuration.chamberRegistrySha256 !== saved.chamberRegistrySha256
    ? 'Review the updated chambers and save the voting policy again.'
    : !configuration.rules ? missingVotingRuleGuidance(configuration.configuration, saved.draft.chambers, configuration.missingFields)[0]
    : configuration.configuration.separateApprovalSections?.some(link => link.bylawsDraftId !== id)
      ? 'Choose the current bylaw sections for separate member approvals.' : undefined);
  const unresolved = saved.draft.bylaws?.sections.find(row => row.entryKind === 'notes' || row.entryKind === 'unclassified');
  const showResolution = unresolved && (ratification || configuration?.rules);
  const [date, setDate] = useState(ratification?.ratifiedOn ?? '');
  const [reference, setReference] = useState(ratification?.ratificationReference ?? '');
  const [approvedOn, setApprovedOn] = useState(approval?.approvedOn ?? '');
  const [approvalReference, setApprovalReference] = useState(approval?.approvalReference ?? '');
  const savedEvidence = date === ratification?.ratifiedOn && reference === ratification?.ratificationReference
    && approvedOn === approval?.approvedOn && approvalReference === approval?.approvalReference;
  const ready = saved.nextStep === 'review' && !unresolved && Boolean(id && ratification?.draftId === id && saved.purposeAndObjectivesSha256
    && configuration?.rules && approval?.configurationId === configuration.id && savedEvidence);
  const evidenceEntered = Boolean(date && reference.trim() && approvedOn && approvalReference.trim());
  function editEvidence(update: (value: string) => void, value: string) {
    update(value); setAttestation(false); dirty();
  }
  const row = (name: string, description: string, status: string, action: ReactNode) => <li>
    <div><strong>{name}</strong><p>{description}</p></div><DraftPill>{status}</DraftPill>{action}</li>;
  const headings = saved.draft.bylaws?.sections ?? [];
  const count = headings.filter(item => item.entryKind === 'article').length;
  const objectives = saved.draft.purposeAndObjectives?.objectives.length ?? 0;
  const objectiveCount = ['No core objectives','One core objective','Two core objectives','Three core objectives'][objectives]
    ?? `${objectives} core objectives`;
  return <section className="setup-step">
    <SetupHeading title="Review founding setup" lead="Check the saved versions and their approval evidence before recording setup." help={help} />
    <section className="panel stack"><h2>What will be recorded</h2><ul className="review-list">
      {row('Purpose & objectives', saved.draft.purposeAndObjectives
        ? 'One purpose · ' + objectiveCount : 'Enter the purpose and objectives.',
      saved.draft.purposeAndObjectives ? 'Saved' : 'Incomplete',
      <button className="link" type="button" onClick={() => navigate('purpose-objectives')}>Read purpose & objectives</button>)}
      {row('Founding bylaws', id ? 'Draft ' + (exact.data?.draft.draftNumber ?? '') + ' · ' + count + ' articles · ' +
        headings.filter(item => item.entryKind === 'section').length + ' numbered clauses' +
        (showResolution ? ' · Resolve “' + unresolved.label + '” before recording.' : '') : 'Save the bylaw book.',
      showResolution ? 'Changes needed' : ratification ? 'Evidence saved' : 'Evidence needed',
      id ? showResolution ? <span className="local-nav">
        <DraftLink className="link" route={{ step:'bylaws', section:unresolved.id }} visit={visit}>
          {unresolved.entryKind === 'notes' ? 'Resolve drafting notes' : 'Review unclassified wording'}
        </DraftLink>
        <DraftLink className="link" route={{view:'read',draft:id}} visit={visit}>Read exact draft</DraftLink>
      </span> : <DraftLink className="link" route={{view:'read',draft:id}} visit={visit}>Read exact draft</DraftLink>
        : <button className="link" onClick={() => navigate('bylaws')}>Open bylaws</button>)}
      {row('Chambers', saved.draft.chambers.map(row => row.name).join(', ') || 'Set up the chambers.',
        saved.chamberLinkIssues.length ? 'Review links' : saved.draft.chambers.length ? 'Saved' : 'Incomplete',
        <button type="button" className="link" onClick={() => navigate('chambers')}>Review chamber links</button>)}
      {row('Voting policy', configuration ? 'Configuration ' + configuration.number + (votingIssue ? ' · ' + votingIssue : '')
        : 'Complete and save the required voting rules.',
      configuration?.rules && !votingIssue ? approval ? 'Evidence saved' : 'Evidence needed' : 'Incomplete',
        configuration ? <span className="local-nav">
          <button type="button" className="link" onClick={() => navigate('voting-policy')}>Edit voting policy</button>
          <DraftLink route={{step:'voting-policy',configuration:configuration.id}} visit={visit}>Read exact configuration</DraftLink>
        </span>
        : <button type="button" className="link" onClick={() => navigate('voting-policy')}>Finish voting policy</button>)}
    </ul></section>
    {id && <form className="stack" onSubmit={event => {
      event.preventDefault();
      setAttestation(false);
      save(saved.draft, { ratifications: { bylaws: { draftId:id, ratifiedOn:date, ratificationReference:reference }},
        ...(configuration?.rules && !votingIssue && approvedOn && approvalReference.trim() &&
          {configurationApproval: {configurationId:configuration.id,approvedOn,approvalReference}}) }, true);
    }}>
      <section className="panel stack"><h2>Bylaw ratification</h2>
        <p>Evidence will be tied to {exact.data ? 'exact Draft ' + exact.data.draft.draftNumber : 'the exact saved draft'}.</p>
        <div className="two"><label className="field">Ratified on<input type="date" required value={date} onChange={e => editEvidence(setDate,e.target.value)} /></label>
          <label className="field">Approval reference<input required maxLength={8000} value={reference}
            placeholder="e.g. Founding meeting minutes, item 4" onChange={e => editEvidence(setReference,e.target.value)} /></label></div>
        {(!configuration?.rules || votingIssue) && date && reference.trim() &&
          <button className="secondary" disabled={busy}>Save ratification evidence</button>}
      </section>
      {configuration?.rules && !votingIssue && <section className="panel stack"><h2>Voting configuration approval</h2>
        <p>Evidence will be tied to exact configuration {configuration.number}.</p>
        <div className="two"><label className="field">Approved on<input type="date" value={approvedOn} onChange={e => editEvidence(setApprovedOn,e.target.value)} /></label>
          <label className="field">Configuration approval reference<input maxLength={8000} value={approvalReference}
            onChange={e => editEvidence(setApprovalReference,e.target.value)} /></label></div>
        <button className="secondary" disabled={busy || !date || !reference.trim()}>Save approval evidence</button>
      </section>}
    </form>}
    {showResolution && <p className="note">Resolve the flagged wording in Founding bylaws and save the new draft. The earlier draft stays in Draft history.
      Review any affected citations and save ratification evidence for the new exact draft.</p>}
    {!showResolution && evidenceEntered && !savedEvidence && <p className="note">Save approval evidence before confirming the founding setup.</p>}
    {ready && <label className="setup-check"><input type="checkbox" checked={attestation} onChange={e => setAttestation(e.target.checked)} />
      <span>I confirm this exact founding setup.</span></label>}
    <div className="actions"><button type="button" className="link" onClick={() => navigate('voting-policy')}>Back to voting policy</button>
      <button type="button" className="primary" disabled={!ready || !attestation || busy} onClick={() => {
        if (ready && id && configuration && saved.purposeAndObjectivesSha256) record({
          expectedRevision:saved.revision, bylawsDraftId:id, purposeAndObjectivesSha256:saved.purposeAndObjectivesSha256,
          chamberRegistrySha256:saved.chamberRegistrySha256, votingConfigurationId:configuration.id, confirmRatified:true,
        });
      }}>Record founding setup</button></div>
  </section>;
}
