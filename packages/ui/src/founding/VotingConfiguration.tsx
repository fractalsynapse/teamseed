import { useState, type ReactNode } from 'react';
import type { VotingRules } from '../../../governance/src/voting-rules.ts';
import type { SetupEditing } from '../../../founding/src/model.ts';
import type { Configuration } from '../../../founding/src/redesign-model.ts';
import type { Snapshot } from '../../../founding/src/draft-model.ts';
import { configurationFromRules, projectConfiguration } from '../../../founding/src/configuration-rules.ts';
import { VotingSandbox } from '../work/VotingSandbox.tsx';
import { useDraftResource } from './useDraftResource.ts';
import { readDraftUrl, type DraftRoute, type SetupEndpoints } from './draft-browser.ts';
import { AgentHandoff } from './AgentHandoff.tsx';
import { DraftLink, DraftPill, type VisitDraft } from './DraftReader.tsx';
import { VotingConfigurationFields } from './VotingConfigurationFields.tsx';
import { ConfigurationReader } from './ConfigurationReader.tsx';
import { SetupActions, SetupHeading, type SaveDraft } from './setup-controls.tsx';
import { missingVotingRuleGuidance } from './voting-copy.ts';

export function VotingConfiguration({ saved, save, endpoints, visit, route, back, review, help, busy, dirty }: { saved: SetupEditing; save: SaveDraft;
  endpoints: SetupEndpoints; visit: VisitDraft; route: DraftRoute; back: () => void; review: () => void; help?: ReactNode; busy: boolean; dirty: () => void }) {
  const registry = saved.draft.chambers;
  const existing = saved.votingConfiguration;
  const [configuration, setConfiguration] = useState<Configuration>(() => ({
    method: 'weighted_class_share', allowAbstention: true, multiClass: 'one_slot_total', tallyVisibility: 'members_after_finalization',
    effectiveTiming: 'scheduled_in_ballot', requireAllClassQuorums:true, ...existing?.configuration,
    chambers: registry.map(chamber => existing?.configuration.chambers.find(item => item.class === chamber.class) ?? { class: chamber.class }),
  }));
  const [testing, setTesting] = useState(false);
  const [suggestionId, setSuggestionId] = useState<string>();
  const [reference, setReference] = useState('');
  const [savedDraftNumber, setSavedDraftNumber] = useState<number>();
  const projected = projectConfiguration(configuration, registry);
  const exactBook = saved.documentDrafts.bylaws;
  const book = saved.draft.bylaws;
  const exactDraft = useDraftResource<Snapshot>(exactBook ? readDraftUrl(endpoints,'bylaws',exactBook) : undefined);
  const rulesClause = book?.sections.find(section => section.entryKind === 'section' && /governing voting policy/i.test(section.title ?? ''));
  const approvalClause = book?.sections.find(section => section.entryKind === 'section' && /binding decisions|separate .*approvals?/i.test(section.title ?? ''));
  const stale = existing && saved.chamberRegistrySha256 !== existing.chamberRegistrySha256;
  const currentApprovals = (configuration.separateApprovalSections ?? []).every(link => link.bylawsDraftId === exactBook);
  const ready = Boolean(projected.rules && currentApprovals);
  const showGuidance = existing || configuration.method === 'chamber_consent' || configuration.chambers.some(row => row.participation);
  const guidance = showGuidance ? missingVotingRuleGuidance(configuration, registry, projected.missingFields) : [];
  if (!currentApprovals) guidance.push('Choose the current bylaw sections for separate member approvals.');
  function update(patch: Partial<Configuration>) {
    setConfiguration(current => ({ ...current, ...patch })); setTesting(false); setSavedDraftNumber(undefined); dirty();
  }
  function persist() {
    save(saved.draft, { votingConfiguration: { configuration, base: { configurationId: existing?.id ?? null, chamberRegistrySha256: saved.chamberRegistrySha256 },
      ...(suggestionId && {sourceSuggestionId:suggestionId}) } }, !ready,
    result => setSavedDraftNumber(result.votingConfiguration?.number));
  }
  function importRules(rules: VotingRules, id: string) {
    update({ ...configurationFromRules(rules, registry) });
    setSuggestionId(id);
    visit({ step: 'voting-policy' });
  }
  if (route.handoff) return <AgentHandoff {...{ endpoints, route, saved, visit }}
    working={{ documents: { bylaws:{title:'Bylaws',summary:'',bodyMarkdown:book?.bodyMarkdown ?? ''}, voting_policy:{title:'Voting policy',summary:'',bodyMarkdown:''} },
      rules: projected.rules ?? undefined, hasEdits: () => false }} deliver={() => visit({step:'bylaws'})} deliverRules={importRules} />;
  if (route.configuration) return <ConfigurationReader endpoints={endpoints} id={route.configuration}
    registry={{ digest:saved.chamberRegistrySha256, chambers:registry }} back={review} backLabel="Back to review"
    edit={() => visit({step:'voting-policy'})} />;

  const entitledSections = book?.sections.filter(item => item.entryKind === 'section' || item.entryKind === 'article') ?? [];
  return <div className="setup-step setup-voting">
    <SetupHeading title="Voting policy" lead="Set the rules Teamseed uses to determine the result of a ballot." help={help}>
      <DraftPill>{existing ? 'Configuration ' + existing.number : 'Configuration draft'}</DraftPill></SetupHeading>
    {stale && <p role="status" className="note">The chamber registry changed. Review the configuration and save it again.</p>}
    {exactBook && <aside className="note"><strong>Bylaws{exactDraft.data ? ' · Draft ' + exactDraft.data.draft.draftNumber : ''}</strong>
      <p>{rulesClause && approvalClause ? `Read §${rulesClause.displayNumber} for policy requirements and §${approvalClause.displayNumber} for approvals the system must record separately.`
        : 'Read the bylaws for policy requirements and separate approvals.'}</p>
      <div className="local-nav">{[rulesClause,approvalClause].map(clause => clause && <DraftLink key={clause.id} className="link"
        route={{view:'read',draft:exactBook,section:clause.id}} visit={visit}>Read §{clause.displayNumber}</DraftLink>)}
        {!rulesClause && !approvalClause && <DraftLink className="link" route={{view:'read',draft:exactBook}} visit={visit}>Read exact bylaws</DraftLink>}
        <DraftLink className="link" route={{step:'voting-policy',handoff:'1'}} visit={visit}>Agent drafts</DraftLink>
        {existing && <DraftLink className="link" route={{step:'voting-policy',configuration:existing.id}} visit={visit}>Read saved configuration</DraftLink>}
      </div>
    </aside>}
    <form className="stack" onSubmit={e => {e.preventDefault();persist();}}>
      <VotingConfigurationFields configuration={configuration} registry={registry} change={update}>
        <details className="fold"><summary>Separate member approvals</summary><div className="stack">
          <p>Link bylaw clauses that require an additional approval, such as a separate patron-member tally. The sample tally lists those clauses for the authorized body to verify and record separately.</p>
          <label className="field">Bylaw section<select value={reference} onChange={e => setReference(e.target.value)}>
            <option value="">Choose…</option>{entitledSections.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}</select></label>
          <button type="button" className="secondary" disabled={!reference || !exactBook} onClick={() => {
            if (exactBook) update({ separateApprovalSections: [...(configuration.separateApprovalSections ?? [])
              .filter(link => link.sectionId !== reference), {bylawsDraftId:exactBook,sectionId:reference}] }); setReference('');
          }}>Link separate approval</button>
          <ul className="plain-list">{configuration.separateApprovalSections?.map(link => <li key={link.sectionId}>
            {entitledSections.find(row => row.id === link.sectionId)?.label ?? 'Earlier bylaw section'}
            {link.bylawsDraftId !== exactBook && <DraftPill tone="attention">Choose again</DraftPill>}
            <button type="button" className="link danger" onClick={() => update({separateApprovalSections: configuration.separateApprovalSections
              ?.filter(item => item.sectionId !== link.sectionId)})}>Remove</button></li>)}</ul>
        </div></details>
        <div className="section-heading"><button type="button" className="secondary" disabled={!ready}
          onClick={() => setTesting(!testing)}>{testing ? 'Close sample votes' : 'Test with sample votes'}</button>
          {!ready && (guidance.length
            ? <ul>{guidance.map(message => <li key={message}>{message}</li>)}</ul>
            : <p>Complete the required rules to run a test.</p>)}</div>
      </VotingConfigurationFields>
      {savedDraftNumber !== undefined && !ready && <p role="status" className="note">
        Configuration {savedDraftNumber} saved as a draft. Complete the rules above to continue to Review.</p>}
      <SetupActions primary={ready ? 'Save and continue' : 'Save draft'} busy={busy} back={back} backLabel="Back to chambers" />
    </form>
    {testing && projected.rules && <section className="panel stack" aria-label="Sample votes"><h2>Sample votes</h2>
      <VotingSandbox endpoint={endpoints.evaluate} csrf={saved.csrfToken} rules={projected.rules} chamberLabels={registry}
        founding={{expectedRevision:saved.revision,chamberRegistrySha256:saved.chamberRegistrySha256,configuration}} /></section>}
  </div>;
}
