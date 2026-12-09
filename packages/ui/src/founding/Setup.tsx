import { useState, type FormEvent, type ReactNode } from 'react';
import { renderBookMarkdown } from '../../../knowledge/src/reader-markdown.ts';
import type { FoundingDraft, FoundingDocument, FoundingReceipt, SetupEditing, SetupState } from '../../../founding/src/model.ts';
import { membershipDeadline } from '../work/membership-labels.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { FoundingDocuments } from './Documents.tsx';

export type SetupEndpoints = { claim: string; save: string; complete: string };
const steps = [['organization', 'Organization'], ['chambers', 'Chambers'], ['documents', 'Founding documents'], ['review', 'Review']] as const;
const setup = '/setup';
type Step = SetupEditing['nextStep'];
const signIn = '/sign-in?provider=teamseed&continue=%2Fsetup';
const ratificationDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function Lead({ title, children }: { title: string; children: ReactNode }) {
  return <><h1 tabIndex={-1}>{title}</h1><p className="setup-lead">{children}</p></>;
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return <section role="alert" className="setup-note attention"><h2>{title}</h2><p>{children}</p></section>;
}

function Action({ children, href }: { children: ReactNode; href: string }) {
  return <a className="primary-action" href={href}>{children}</a>;
}

function Record({ source, path }: { source: Pick<FoundingDocument, 'title' | 'ratifiedOn' | 'ratificationReference'>; path?: string }) {
  return <div className="setup-record"><strong>{path ? <a href={path}>{source.title} · v1</a> : source.title}</strong>
    <p>Ratified <time dateTime={source.ratifiedOn}>{ratificationDate.format(new Date(source.ratifiedOn))}</time> · {source.ratificationReference}</p></div>;
}

function Receipt({ receipt }: { receipt: FoundingReceipt }) {
  return <><Lead title="Your cooperative is ready">{receipt.organizationName} can now invite members and use its ratified voting policy.</Lead>
    <section className="setup-panel"><h2>Founding receipt</h2><dl className="setup-facts">
      <div><dt>Recorded by</dt><dd>{receipt.recordedBy}</dd></div>
      <div><dt>Effective</dt><dd><time dateTime={receipt.recordedAt}>{membershipDeadline(receipt.recordedAt)}</time></dd></div></dl>
      <Record source={receipt.bylaws} path={receipt.bylaws.path} /><Record source={receipt.policy} path={receipt.policy.path} />
    </section><div className="setup-actions"><Action href={receipt.invitationPath}>Invite a member</Action>
      <a href={receipt.workspacePath}>Open workspace</a></div></>;
}

function Claim({ state, endpoint, onClaim }: { state: { accountLabel: string; csrfToken: string }; endpoint: string; onClaim: (state: SetupEditing) => void }) {
  const { submit, busy, error, failureStatus } = useBrowserOperation(state.csrfToken);
  function claim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credential = String(new FormData(event.currentTarget).get('credential') ?? '').trim();
    void submit<SetupEditing>(endpoint, { credential }, onClaim);
  }
  if (failureStatus === 409) return <UnavailableClaim />;
  return <><Lead title="Claim this installation">Enter the one-use setup credential supplied by your local Teamseed installation.</Lead>
    {error && <Note title="Credential unavailable">{failureStatus === 422
      ? 'Ask the installation operator to issue a fresh setup credential, then try again.' : error}</Note>}
    <form className="setup-panel" onSubmit={claim}><h2>Verified founding account</h2>
      <dl className="setup-facts"><div><dt>Account</dt><dd>{state.accountLabel}</dd></div><div><dt>Provider</dt><dd>Teamseed</dd></div></dl>
      <label className="setup-field">Setup credential<input required type="password" name="credential" autoComplete="off" /></label>
      <div className="setup-actions"><button className="primary-action" disabled={busy}>Claim and continue</button>
        <a href={signIn}>Use another account</a></div>
    </form></>;
}

function UnavailableClaim() {
  return <><Lead title="Setup is unavailable">If you started this setup, sign in with the same verified Teamseed account to continue.</Lead>
    <div className="setup-actions"><Action href={signIn}>Use a different account</Action></div></>;
}

function Chambers({ draft, save, back, busy }: { draft: FoundingDraft; save: (draft: FoundingDraft) => void; back: () => void; busy: boolean }) {
  const [chambers, setChambers] = useState(draft.chambers);
  const replace = (index: number, patch: Partial<FoundingDraft['chambers'][number]>) =>
    setChambers(chambers.map((value, position) => position === index ? { ...value, ...patch } : value));
  return <form className="setup-panel" onSubmit={event => { event.preventDefault(); save({ ...draft, chambers }); }}>
    <h2>Chambers</h2>
    {chambers.map((chamber, index) => <fieldset className="setup-chamber" key={chamber.class}><legend>{chamber.name || 'New chamber'}</legend>
      <label className="setup-field"><span>Chamber name</span><input required maxLength={240} value={chamber.name} onChange={e => replace(index, { name: e.target.value })} /></label>
      <label className="setup-field"><span>Admission rule</span><select value={chamber.admissionMode} onChange={e => replace(index, {
        admissionMode: e.target.value as typeof chamber.admissionMode,
      })}><option value="administrator_review">Administrator review</option>
        <option value="recorded_governance_decision">Recorded governance decision</option></select></label>
    </fieldset>)}
    <button type="button" className="text-action" onClick={() => setChambers([...chambers, {
      class: `ch_${crypto.randomUUID()}`, name: '', admissionMode: 'administrator_review',
    }])}>Add chamber</button>
    <div className="setup-actions"><button className="primary-action" disabled={busy || !chambers.length}>Save and continue</button>
      <button className="text-action" type="button" onClick={back}>Back to organization</button></div>
  </form>;
}

function Review({ draft, confirm, back, edit, busy }: { draft: FoundingDraft; confirm: () => void; back: () => void; edit: () => void; busy: boolean }) {
  const [confirmed, setConfirmed] = useState(false);
  if (!draft.bylaws || !draft.policy) return null;
  const wording = renderBookMarkdown(draft.bylaws.bodyMarkdown, 'bylaws-').html + renderBookMarkdown(draft.policy.document.bodyMarkdown, 'policy-').html;
  return <form className="setup-form" onSubmit={event => { event.preventDefault(); confirm(); }}>
    <section className="setup-panel"><h2>Cooperative</h2><dl className="setup-facts">
      <div><dt>Name</dt><dd>{draft.organizationName}</dd></div><div><dt>Chambers</dt><dd>{draft.chambers.map(chamber => chamber.name).join(', ')}</dd></div>
    </dl><a href={`${setup}?step=organization`} onClick={event => { event.preventDefault(); edit(); }}>Edit organization and chambers</a></section>
    <section className="setup-panel"><h2>Founding documents</h2><Record source={draft.bylaws} /><Record source={draft.policy.document} />
      <p>The initial policy uses {draft.policy.rules.aggregation.method === 'chamber_consent' ? 'chamber consent' : 'weighted chamber shares'}. Regular ballots will be binding.</p>
      <details><summary>Read saved bylaws and policy text</summary><div className="setup-wording" dangerouslySetInnerHTML={{ __html: wording }} /></details>
    </section>
    <label className="setup-check"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I confirm that the cooperative ratified these exact documents.</label>
    <div className="setup-actions"><button className="primary-action" disabled={!confirmed || busy}>Record founding setup</button>
      <button className="text-action" type="button" onClick={back}>Back to documents</button></div>
  </form>;
}

function Editor({ initial, endpoints, finish, resumed, requested }: { initial: SetupEditing; endpoints: SetupEndpoints;
  finish: (receipt: FoundingReceipt) => void; resumed: boolean; requested?: string }) {
  const [saved, setSaved] = useState(initial);
  const current = steps.findIndex(([key]) => key === initial.nextStep);
  const [step, setStep] = useState<Step>(steps.find(([key], index) => index < current && key === requested)?.[0] ?? initial.nextStep);
  const [name, setName] = useState(initial.draft.organizationName ?? '');
  const { submit, busy, error, failureStatus, clearFailure } = useBrowserOperation(saved.csrfToken);
  const order = steps.findIndex(([key]) => key === step);
  function navigate(next: Step) { clearFailure(); setStep(next); }
  function save(draft: FoundingDraft) {
    void submit<SetupEditing>(endpoints.save, { expectedRevision: saved.revision, draft }, result => {
      setSaved(result);
      setName(result.draft.organizationName ?? '');
      setStep(result.nextStep);
    }, 'PUT');
  }
  const { draft } = saved;
  const leads: Record<Step, [string, string]> = {
    organization: ['Name your cooperative', 'This name appears in the workspace and on newly generated citations and exports.'],
    chambers: ['Set up chambers', 'Choose how each group participates and how its members are admitted.'],
    documents: ['Record the founding documents', 'Enter the wording and references for the bylaws and voting policy already ratified by your cooperative.'],
    review: ['Review founding setup', 'Confirm the saved draft before recording the cooperative and putting its ratified documents in force.'],
  };
  return <><nav className="setup-steps" aria-label="Setup progress"><ol>{steps.map(([key, label], index) =>
    <li key={key} aria-current={index === order ? 'step' : undefined}>{index < order
      ? <button type="button" className="text-action" onClick={() => navigate(key)}>{label}</button> : label}</li>)}</ol></nav>
    <Lead title={leads[step][0]}>{leads[step][1]}</Lead>
    {failureStatus === 409 ? <Note title="A newer draft was saved">Your edit is still here. Open the latest saved draft to review it before saving again.</Note>
      : error && <Note title="Setup could not be saved">{error}</Note>}
    {resumed && saved === initial && initial.nextStep === 'chambers' && step === 'chambers' && <section className="setup-note"><h2>Continue your saved setup</h2><p>The organization name was saved. Continue with Chambers.</p></section>}
    {step === 'organization' && <form className="setup-panel" onSubmit={event => { event.preventDefault(); save({ ...draft, organizationName: name }); }}>
      <h2>Organization</h2><label className="setup-field">Cooperative name<input required maxLength={240} value={name} onChange={e => setName(e.target.value)} /></label>
      <div className="setup-actions">{failureStatus === 409 ? <Action href={setup}>Review saved draft</Action>
        : <button className="primary-action" disabled={busy}>Save and continue</button>}</div>
    </form>}
    {step === 'chambers' && <Chambers draft={draft} save={save} busy={busy || failureStatus === 409} back={() => navigate('organization')} />}
    {step === 'documents' && <FoundingDocuments draft={draft} save={save} busy={busy || failureStatus === 409} back={() => navigate('chambers')} />}
    {step === 'review' && <Review draft={draft} busy={busy || failureStatus === 409} edit={() => navigate('organization')} back={() => navigate('documents')}
      confirm={() => void submit<FoundingReceipt>(endpoints.complete, { expectedRevision: saved.revision, confirmRatified: true }, finish)} />}
    {failureStatus === 409 && step !== 'organization' && <div className="setup-actions"><Action href={setup}>Review saved draft</Action></div>}
  </>;
}

export function FoundingSetup({ initial, endpoints, verification, requested }: { initial: SetupState | null; endpoints: SetupEndpoints;
  verification: boolean; requested?: string }) {
  const [state, setState] = useState(initial);
  let screen: ReactNode;
  switch (state?.state) {
    case 'editing':
      screen = <Editor initial={state} endpoints={endpoints} requested={requested} resumed={state === initial}
        finish={receipt => setState({ state: 'completed', receipt })} />;
      break;
    case 'claim':
      screen = <Claim state={state} endpoint={endpoints.claim} onClaim={setState} />;
      break;
    case 'unavailable':
      screen = <UnavailableClaim />;
      break;
    case 'completed':
      screen = <Receipt receipt={state.receipt} />;
      break;
    case 'configured':
      screen = <><Lead title="Teamseed is already set up">Use your Teamseed account to open the workspace.</Lead>
        <div className="setup-actions"><Action href={state.workspacePath}>Open Teamseed</Action></div></>;
      break;
    case 'sign_in':
      screen = <SetupEntry verification={verification} signInPath={state.signInPath} />;
      break;
    default:
      screen = <><Lead title="Setup is temporarily unavailable">Retry to check whether your latest setup change was saved.</Lead>
        <div className="setup-actions"><Action href={setup}>Retry</Action><a href={signIn}>Sign in</a></div></>;
  }
  return <main id="main" className={`setup-main${state?.state === 'editing' ? '' : ' setup-compact'}`}>{screen}</main>;
}

function SetupEntry({ verification, signInPath }: { verification: boolean; signInPath: string }) {
  if (verification) return <><Lead title="Verify your email">Use an account in Teamseed’s bundled sign-in provider. After verification, return here to claim the installation.</Lead>
    <div className="setup-actions"><Action href={signInPath}>Continue with Teamseed</Action><a href={setup}>Back to setup</a></div></>;
  return <><Lead title="Set up Teamseed">Create the workspace and record the bylaws and voting policy your cooperative has already ratified.</Lead>
    <section className="setup-panel"><h2>Before you start</h2><ul className="setup-list">
      <li>A verified account in the bundled sign-in provider</li><li>The setup credential from your Teamseed installation</li>
      <li>The ratified bylaws, voting rules, and their source references</li></ul></section>
    <div className="setup-actions"><Action href={signInPath}>Verify founding account</Action></div></>;
}
