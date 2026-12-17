import { useState } from 'react';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { draftKinds, type DraftContent, type DraftKind, type FoundingGrantInput, type FoundingDocument, type Grant, type Handoff, type SectionBinding, type Snapshot, type Suggestion } from '../../../founding/src/draft-model.ts';
import type { SetupEditing } from '../../../founding/src/model.ts';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { membershipDeadline } from '../work/membership-labels.ts';
import { DraftLink, DraftPill, excerptChanges, PolicyRules, WordingPair, type VisitDraft } from './DraftReader.tsx';
import { configurationUrl, handoffUrl, kindLabel, readDraftUrl, type DraftRoute, type SetupEndpoints } from './draft-browser.ts';
import { mergeWording, suggestionChanges, workingContent, type PickedWording } from './suggestion-review.ts';
import type { ConfigurationSnapshot } from '../../../founding/src/redesign-model.ts';
import { getDraftData, useDraftResource } from './useDraftResource.ts';

type Rules = NonNullable<Snapshot['votingRules']>;
export type ImportedDraft = { kind: DraftKind; document: FoundingDocument; rules?: Rules; bindings?: SectionBinding[]; suggestionId: string };
type Working = { documents: Record<DraftKind, FoundingDocument>; rules?: Rules; hasEdits: (kind: DraftKind) => boolean };

function RuleComparison({ before, after, chambers }: { before: Rules | undefined; after: Rules; chambers: SetupEditing['draft']['chambers'] }) {
  const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
  function share(rules: Rules | undefined, key: string) {
    const rule = rules?.aggregation;
    if (!rule) return '—';
    if (rule.method === 'chamber_consent') return rule.requiredClasses.includes(key) ? 'Required' : '—';
    const total = rule.classWeights.reduce((sum, item) => sum + Number(item.weight), 0);
    const weight = rule.classWeights.find(item => item.class === key)?.weight;
    return total > 0 && weight !== undefined ? percentage.format(Number(weight) / total) : '—';
  }
  const approval = (rules: Rules | undefined, key: string) => {
    const rule = rules?.chambers.find(row => row.class === key)?.approval;
    return rule ? `${rule.comparison === 'at_least' ? '≥' : '>'} ${percentage.format(rule.basisPoints / 10_000)}` : '—';
  };
  const active = new Set([...(before?.chambers ?? []), ...after.chambers].map(row => row.class));
  const names = new Map(chambers.map(row => [row.class, row.name]));
  const changed = [...active].filter(key => approval(before, key) !== approval(after, key));
  const rows = [...[...active].map(key => [`${names.get(key) ?? key} ${after.aggregation.method === 'weighted_class_share' ? 'share' : 'consent'}`,
    share(before, key), share(after, key)]), ...changed.map(key => [`${names.get(key) ?? key} approval`, approval(before, key), approval(after, key)])];
  return <><table className="draft-rules-table"><thead><tr><th scope="col">Rule</th><th scope="col">Saved</th><th scope="col">Suggested</th></tr></thead>
    <tbody>{rows.map(([label, saved, proposed]) => <tr key={label}><th scope="row">{label}</th><td>{saved}</td>
      <td className={saved === proposed ? undefined : 'changed'}>{proposed}</td></tr>)}</tbody></table>
    <details><summary>See all voting rules</summary><div className="draft-panes">{before && <section><h4>Current rules</h4><PolicyRules rules={before} /></section>}
      <section><h4>Suggested rules</h4><PolicyRules rules={after} /></section></div></details></>;
}

export function SuggestionBanner({ current, visit }: { current?: Handoff; visit: VisitDraft }) {
  const suggestion = current?.suggestion;
  const target = { handoff: suggestion?.receipt.id ?? '1' };
  const documents = suggestion && new Intl.ListFormat('en').format(draftKinds.filter(kind => suggestion.candidates[kind])
    .map(kind => kindLabel(kind).toLowerCase()));
  return <section className="setup-panel draft-agent-banner">
    <div className="draft-heading"><h2>Agent drafts</h2>{suggestion && <DraftPill>Ready for review</DraftPill>}</div>
    <p>{suggestion ? `${suggestion.receipt.agent.label} sent suggestions for the ${documents}.`
      : 'Invite a drafting agent to send suggested wording for the bylaws or initial voting policy.'}</p>
    <div className="setup-actions"><DraftLink className="primary-action" route={target} visit={visit}>{suggestion ? 'Review suggestion' : 'Open agent drafts'}</DraftLink></div>
  </section>;
}

type NewTarget = FoundingGrantInput['documents'][number];
const targetLabel = (target: Grant['documents'][number]) => target === 'bylaws' ? 'Bylaws' : 'Voting policy';

function GrantEditor({ data, saved, endpoints, refresh, visit, configuration }: { data: Handoff; saved: SetupEditing; endpoints: SetupEndpoints;
  refresh: () => void; visit: VisitDraft; configuration?: boolean }) {
  const [agent, setAgent] = useState(data.agents[0]?.id ?? '');
  const available: NewTarget[] = [...(saved.draft.purposeAndObjectives ? ['bylaws' as const] : []),
    ...(saved.draft.bylaws && saved.draft.chambers.length ? ['voting_configuration' as const] : [])];
  const [targets, setTargets] = useState<NewTarget[]>(available.filter(target => target === (configuration ? 'voting_configuration' : 'bylaws')));
  const [copied, setCopied] = useState('');
  const [grant, setGrant] = useState<Grant | null>(data.grant);
  const write = useBrowserOperation(saved.csrfToken);
  const current = grant ?? data.grant;
  const pending = current?.state === 'active';
  const toggle = (kind: NewTarget) => setTargets(targets.includes(kind) ? targets.filter(item => item !== kind) : [...targets, kind]);
  async function brief(row: Grant) {
    const url = location.origin;
    const api = url + expandPath(endpoints.suggest, { grantId: row.id });
    const lines = [`Agent: ${row.agent.label} (${row.agent.id})`, `API: ${api}`, `MCP: ${url + endpoints.mcp}`,
      'Tool: teamseed_submit_founding_draft_suggestion', `Grant ID: ${row.id}`, `Expires: ${row.expiresAt}`,
      'Targets and exact bases:', ...row.documents.map(kind => kind === 'voting_configuration'
        ? `- votingConfiguration.base: ${JSON.stringify(row.votingConfigurationBase)}` : `- ${kind}: ${row.baseDrafts[kind] ?? 'null (first draft)'}`),
      'Pinned chambers:', ...row.chambers.map(({ class: key, name }) => `- ${name}: ${key}`)];
    try {
      for (const kind of row.documents) {
        if (kind === 'voting_configuration') continue;
        const base = row.baseDrafts[kind];
        if (!base) continue;
        const snapshot = await getDraftData<Snapshot>(readDraftUrl(endpoints, kind, base));
        lines.push(`${kind} section IDs and SHA-256 fingerprints:`, ...snapshot.document.sections.map(section =>
          `- ${section.label}: ${section.id} · ${section.sha256}`));
      }
    } catch {
      setCopied('The exact draft could not be read. Retry to copy its section metadata.');
      return;
    }
    try { await navigator.clipboard.writeText(lines.join('\n')); setCopied('Connection brief copied.'); }
    catch { setCopied(lines.join('\n')); }
  }
  return <>
    <h1>Agent drafts</h1><p className="setup-lead">Invite a drafting agent to send suggested wording for the bylaws or initial voting policy.</p>
    {pending ? <section className="setup-panel draft-handoff-panel draft-grant-active" aria-label="Active grant">
      <div className="draft-heading"><h2>{current.agent.label}</h2><DraftPill tone="attention">Waiting for suggestion</DraftPill></div>
      <dl className="setup-facts"><div><dt>Can suggest</dt><dd>{current.documents.map((kind, index) => index ? targetLabel(kind).toLowerCase() : targetLabel(kind)).join(' and ')}</dd></div>
        <div><dt>Access expires</dt><dd><time dateTime={current.expiresAt}>{membershipDeadline(current.expiresAt)}</time></dd></div></dl>
      <p>Copy the connection brief into your agent client. Come back here to review what it sends.</p>
      <div className="draft-inset draft-brief-contents"><strong>Includes</strong><span>Endpoint, tool, grant ID, and chamber names and keys</span></div>
      <div className="setup-actions"><button className="primary-action" type="button" onClick={() => void brief(current)}>Copy connection brief</button>
        <button className="text-action" type="button" onClick={() => { setGrant(null); refresh(); }}>Check for suggestion</button>
        <button className="text-action" type="button" disabled={write.busy} onClick={() => {
          void write.submit<Grant>(expandPath(endpoints.revoke, { grantId: current.id }), undefined, result => { setGrant(result); refresh(); });
        }}>Revoke access</button></div>
      {copied && <p role="status" className="draft-diff-wording">{copied}</p>}
    </section> : <form className="setup-panel draft-handoff-panel" onSubmit={event => {
      event.preventDefault();
      void write.submit<Grant>(endpoints.authorize, { expectedRevision: saved.revision, agentId: agent, documents: targets }, setGrant);
    }}><h2>Authorize a drafting agent</h2>
      {current?.state === 'expired' && <p role="status">The last grant expired. You can authorize another agent.</p>}
      {data.suggestion && <DraftLink route={{ handoff: data.suggestion.receipt.id }} visit={visit}>Review latest suggestion</DraftLink>}
      {data.agents.length ? <>
        <label className="setup-field">Agent<select value={agent} onChange={event => setAgent(event.target.value)}>
          {data.agents.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
        <fieldset className="draft-choices"><legend>Documents the agent can suggest</legend>
          {available.map(kind => <label className="setup-check" key={kind}><input type="checkbox" checked={targets.includes(kind)} onChange={() => toggle(kind)} />{targetLabel(kind)}</label>)}</fieldset>
        <p>The agent can send one suggestion bundle within 30 minutes. It cannot read your saved draft.</p>
        <div className="setup-actions"><button className="primary-action" disabled={write.busy || !agent || !targets.length}>Authorize agent</button>
          <DraftLink route={{}} visit={visit}>Cancel</DraftLink></div>
      </> : <p>No drafting agents are provisioned. You can continue editing the founding documents.</p>}
    </form>}
    {write.error && <p role="alert">{write.error}</p>}
    <p className="draft-inset">Only you can save the founding draft and record its ratification.</p>
  </>;
}

function DocumentSuggestion({ endpoints, kind, data, suggestion, working, deliver, visit, chambers }: { endpoints: SetupEndpoints; kind: DraftKind;
  data: Handoff; suggestion: Suggestion; working: Working; deliver: (value: ImportedDraft) => void; visit: VisitDraft; chambers: SetupEditing['draft']['chambers'] }) {
  const baseId = suggestion.receipt.baseDrafts[kind];
  const currentId = data.currentDrafts[kind];
  const base = useDraftResource<Snapshot>(baseId ? readDraftUrl(endpoints, kind, baseId) : undefined);
  const current = useDraftResource<Snapshot>(currentId ? readDraftUrl(endpoints, kind, currentId) : undefined);
  const [choices, setChoices] = useState<Record<string, PickedWording>>({});
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [useMetadata, setMetadata] = useState(false);
  const [useRules, setUseRules] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [merged, setMerged] = useState(false);
  const candidate = kind === 'bylaws' ? suggestion.candidates.bylaws : suggestion.candidates.voting_policy?.document;
  const rules = kind === 'voting_policy' ? suggestion.candidates.voting_policy?.rules : undefined;
  if (!candidate) return null;
  if (base.error || current.error) return <p role="alert">{base.error ?? current.error}</p>;
  if ((baseId && !base.data) || (currentId && !current.data)) return <p role="status">Loading exact drafts…</p>;
  const editing = working.hasEdits(kind);
  const local = working.documents[kind];
  const now = editing && local.bodyMarkdown.trim() ? { ...workingContent(local.bodyMarkdown, current.data?.document), ...local } : current.data?.document;
  const stale = baseId !== currentId;
  const overlap = stale && baseId !== null && now;
  const changes = suggestionChanges(base.data?.document, now, candidate);
  const distinguish = (doc?: DraftContent) => ({ title: doc?.title, summary: doc?.summary, bodyMarkdown: doc?.bodyMarkdown });
  const metadataDiffers = candidate.title !== now?.title || candidate.summary !== now?.summary;
  const rulesDiffer = rules && JSON.stringify(rules) !== JSON.stringify(editing ? working.rules : current.data?.votingRules);
  const hasSelection = Object.values(choices).some(choice => choice === 'use' || choice === 'combine') || useMetadata || useRules;
  const label = (name: string) => name.replace(/^(\d+\.\d+)(?= )/, '§$1');
  function importDraft() {
    if ((editing || (stale && baseId === null)) && !confirm) { setConfirm(true); return; }
    if ((overlap || merged) && now) {
      const { bodyMarkdown, bindings } = mergeWording(now, candidate!, changes, choices, custom);
      deliver({ kind, document: { title: useMetadata ? candidate!.title : now.title, summary: useMetadata ? candidate!.summary : now.summary, bodyMarkdown },
        bindings, rules: useRules ? rules : undefined, suggestionId: suggestion.receipt.id });
      return;
    }
    const { title, summary, bodyMarkdown } = candidate!;
    const priorIds = new Set(current.data?.document.sections.map(section => section.id));
    deliver({ kind, document: { title, summary, bodyMarkdown }, rules,
      bindings: candidate!.sections.filter(row => priorIds.has(row.id)).map(row => ({ position: row.position, sectionId: row.id })),
      suggestionId: suggestion.receipt.id });
  }
  return <>
    {stale && <p className="draft-inset attention">The suggestion uses {base.data ? `Draft ${base.data.draft.draftNumber}` : 'an empty document'}.
      {current.data && ` Draft ${current.data.draft.draftNumber} is now current.`} Review the proposed sections before carrying them into the editor.</p>}
    {!overlap && !merged && <>
      <div className="draft-panes">{[now, candidate].map((item, index) => <section key={index}><h3>{index ? 'Agent suggestion' : editing ? 'Your editor' : 'Saved draft'}</h3>
        {item ? <><strong>{item.title}</strong><p>{item.summary}</p><div className="draft-suggested-wording"
          dangerouslySetInnerHTML={{__html: renderBookMarkdown(distinguish(item).bodyMarkdown!, `suggested-${index}-`).html}} /></> : <p>No saved wording.</p>}</section>)}</div>
      {now && <button className="text-action" type="button" onClick={() => setMerged(true)}>Choose individual changes</button>}
    </>}
    {(overlap || merged) && changes.map(change => <section className={stale ? 'setup-panel' : 'draft-conflict'} key={change.id}>
      <div className="draft-heading"><h2>{change.conflict && /^\d+\.\d+ /.test(change.label) ? 'Resolve ' + label(change.label).split(' ')[0] : label(change.label)}</h2>
        <DraftPill tone={change.conflict ? 'attention' : 'positive'}>{change.conflict ? 'Both changed' : 'Clean change'}</DraftPill></div>
      {change.conflict && <p className="draft-meta">{label(change.label)}</p>}
      {change.conflict ? <div className="draft-panes three">{excerptChanges(change.base, change.current, change.suggestion).texts.map((text, index) => <section key={index}>
        <h3>{[base.data ? `Draft ${base.data.draft.draftNumber} · Shared base` : 'Shared base',
          current.data ? `Draft ${current.data.draft.draftNumber} · Current` : 'Current wording', 'Agent suggestion'][index]}</h3>
        <p className="draft-diff-wording">{text || 'Section absent'}</p></section>)}</div>
        : <details><summary>Review suggested wording</summary><WordingPair before={change.current} after={change.suggestion} oldLabel="Current wording" newLabel="Agent suggestion" /></details>}
      {change.conflict ? <fieldset className="draft-choices"><legend>Choose wording for {label(change.label).split(' ')[0]}</legend>
        {(['keep', 'use', 'combine'] as const).map((choice, index) => <label key={choice} className="setup-check"><input type="radio"
          name={change.id} checked={(choices[change.id] ?? 'keep') === choice} onChange={() => setChoices({ ...choices, [change.id]: choice })} />
          {[current.data ? `Keep Draft ${current.data.draft.draftNumber} wording` : 'Keep current wording','Use suggested wording','Combine in editor'][index]}</label>)}</fieldset>
        : <label className="setup-check"><input type="checkbox" checked={choices[change.id] === 'use'}
          onChange={e => setChoices({ ...choices, [change.id]: e.target.checked ? 'use' : 'keep' })} />Bring {/^\d+\.\d+ /.test(change.label) ? label(change.label).split(' ')[0] : change.label} into the editor</label>}
      {choices[change.id] === 'combine' && <label className="setup-field">Combined wording<textarea rows={5} value={custom[change.id] ?? change.current}
        onChange={e => setCustom({ ...custom, [change.id]: e.target.value })} /></label>}
    </section>)}
    {(overlap || merged) && metadataDiffers && <label className="setup-check"><input type="checkbox" checked={useMetadata} onChange={e => setMetadata(e.target.checked)} />
      Use suggested title and summary</label>}
    {rules && <section className="draft-conflict"><h3>Voting rules</h3>
      <RuleComparison before={editing ? working.rules : current.data?.votingRules} after={rules} chambers={chambers} />
      {(overlap || merged) && rulesDiffer && <label className="setup-check"><input type="checkbox" checked={useRules} onChange={e => setUseRules(e.target.checked)} />Use suggested voting rules</label>}</section>}
    <p className="draft-inset">Your choices open as unsaved edits. The saved draft stays as it is until you save.</p>
    {confirm && <p role="alert">{editing ? 'You have unsaved edits for this document. Confirm to use the selected wording in that editor.'
      : 'A draft has been saved since this suggestion was requested. Confirm to bring the suggested wording into the editor.'}</p>}
    <div className="setup-actions"><button className="primary-action" type="button" onClick={importDraft} disabled={kind === 'voting_policy' || Boolean((overlap || merged) && !hasSelection)}>
      {confirm ? 'Confirm and continue in editor' : overlap || merged ? 'Continue in editor' : `Use ${kindLabel(kind).toLowerCase()} in editor`}</button>
      <DraftLink route={{}} visit={visit}>Keep editing my draft</DraftLink></div>
  </>;
}

function ConfigurationSuggestion({ data, suggestion, endpoints, saved, apply, visit }: {
  data: Handoff; suggestion: Suggestion; endpoints: SetupEndpoints; saved: SetupEditing; apply?: (rules: Rules, id: string) => void; visit: VisitDraft;
}) {
  const base = suggestion.receipt.votingConfigurationBase;
  const prior = useDraftResource<ConfigurationSnapshot>(base?.configurationId ? configurationUrl(endpoints, base.configurationId) : undefined);
  const rules = suggestion.candidates.votingConfiguration!;
  const stale = base?.configurationId !== data.currentVotingConfigurationBase?.configurationId ||
    base?.chamberRegistrySha256 !== data.currentVotingConfigurationBase?.chamberRegistrySha256;
  const differentRegistry = rules.chambers.some(row => !saved.draft.chambers.some(chamber => row.class === chamber.class));
  return <section className="setup-panel draft-handoff-panel">
    <div className="draft-heading"><h2>{suggestion.receipt.agent.label}</h2><DraftPill tone={stale ? 'attention' : 'positive'}>
      {stale ? 'Based on an earlier configuration' : 'Ready for review'}</DraftPill></div>
    <p>Compare the agent's suggested rules with the current saved configuration. Your draft changes only when you save.</p>
    {stale && prior.data?.rules && <details><summary>Show the exact starting rules</summary><PolicyRules rules={prior.data.rules} /></details>}
    <RuleComparison before={saved.votingConfiguration?.rules ?? undefined} after={rules} chambers={saved.draft.chambers} />
    {differentRegistry && <p role="status">A suggested chamber is no longer in the saved registry. Review the rules before applying them.</p>}
    <div className="setup-actions"><button type="button" className="primary-action" disabled={!apply || differentRegistry}
      onClick={() => apply?.(rules,suggestion.receipt.id)}>Use suggested rules in editor</button>
      <DraftLink route={{step:'voting-policy'}} visit={visit}>Keep current rules</DraftLink></div>
  </section>;
}

export function AgentHandoff({ endpoints, route, saved, working, deliver, deliverRules, visit }: { endpoints: SetupEndpoints; route: DraftRoute; saved: SetupEditing;
  working: Working; deliver: (value: ImportedDraft) => void; deliverRules?: (rules: Rules, id: string) => void; visit: VisitDraft }) {
  const result = useDraftResource<Handoff>(handoffUrl(endpoints, route.handoff));
  const { data } = result;
  const suggestion = route.handoff !== '1' ? data?.suggestion : undefined;
  const kinds = suggestion ? draftKinds.filter(kind => suggestion.candidates[kind]) : [];
  const kind = kinds.includes(route.document ?? 'bylaws') ? route.document ?? 'bylaws' : kinds[0];
  const showConfiguration = suggestion?.candidates.votingConfiguration && (route.step === 'voting-policy' || !kind);
  if (data && suggestion && showConfiguration) return <div className="founding-draft-flow">
    <DraftLink route={{step:'voting-policy'}} visit={visit}>← Back to voting policy</DraftLink><h1>Review agent suggestion</h1>
    {kind && <DraftLink route={{step:'bylaws',handoff:suggestion.receipt.id,document:kind}} visit={visit}>Review suggested bylaws</DraftLink>}
    <ConfigurationSuggestion {...{ data, suggestion, endpoints, saved, visit }} apply={deliverRules} />
  </div>;
  const stale = suggestion && kind && suggestion.receipt.baseDrafts[kind] !== data?.currentDrafts[kind];
  if (data && suggestion && stale) return <div className="founding-draft-flow stale-suggestion-flow">
    <DraftLink route={{ view: 'history', document: kind }} visit={visit}>← Back to draft history</DraftLink>
    <div className="draft-heading"><h1>Review agent suggestion</h1><DraftPill tone="attention">Based on an earlier draft</DraftPill></div>
    <p className="setup-lead">{working.documents[kind].title || kindLabel(kind)} · {suggestion.receipt.agent.label}</p>
    {kinds.length > 1 && <nav className="draft-tabs" aria-label="Suggested documents">{suggestion.candidates.votingConfiguration &&
      <DraftLink route={{step:'voting-policy',handoff:suggestion.receipt.id}} visit={visit}>Voting policy</DraftLink>}{kinds.map(item =>
      <DraftLink key={item} current={item === kind} route={{ handoff: suggestion.receipt.id, document: item }} visit={visit}>{kindLabel(item)}</DraftLink>)}</nav>}
    <DocumentSuggestion key={kind} {...{ endpoints, kind, data, suggestion, working, deliver, visit }} chambers={saved.draft.chambers} />
  </div>;
  return <div className="founding-draft-flow">
    <DraftLink route={{step:route.step}} visit={visit}>← Back to {route.step === 'voting-policy' ? 'voting policy' : 'founding bylaws'}</DraftLink>
    {data ? suggestion && kind ? <><h1>Review agent suggestion</h1>
      <p className="setup-lead">Compare the suggestion with your existing text. Choose which wording to bring into the editor.</p>
      <section className="setup-panel draft-handoff-panel"><div className="draft-heading"><h2>{suggestion.receipt.agent.label}</h2><DraftPill>Ready for review</DraftPill></div>
        <p className="draft-meta">Received <time dateTime={suggestion.receipt.submittedAt}>{membershipDeadline(suggestion.receipt.submittedAt)}</time> · Based on setup revision {suggestion.receipt.baseRevision}</p>
        <nav className="draft-tabs" aria-label="Suggested documents">{suggestion.candidates.votingConfiguration &&
      <DraftLink route={{step:'voting-policy',handoff:suggestion.receipt.id}} visit={visit}>Voting policy</DraftLink>}{kinds.map(item =>
          <DraftLink key={item} current={item === kind} route={{ handoff: suggestion.receipt.id, document: item }} visit={visit}>{kindLabel(item)}</DraftLink>)}</nav>
        <DocumentSuggestion key={kind} {...{ endpoints, kind, data, suggestion, working, deliver, visit }} chambers={saved.draft.chambers} />
      </section></> : <GrantEditor key={String(data.grant?.id ?? '') + data.grant?.state} data={data} saved={saved} endpoints={endpoints} refresh={result.retry} visit={visit} configuration={route.step === 'voting-policy'} />
      : result.error ? <p role="alert">{result.error} <button className="text-action" type="button" onClick={result.retry}>Retry</button></p>
        : <p role="status">Loading agent drafts…</p>}
  </div>;
}
