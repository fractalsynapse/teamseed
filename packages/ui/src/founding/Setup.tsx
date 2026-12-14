import { KnowledgeImport, type KnowledgeImportEndpoints } from './KnowledgeImport.tsx';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { FoundingEdition, FoundingReceipt, SetupEditing, SetupState } from '../../../founding/src/model.ts';
import { membershipDeadline } from '../work/membership-labels.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { AdmissionReceipt } from './Admissions.tsx';
import { SetupEditor } from './SetupEditor.tsx';
import { ConfigurationReader } from './ConfigurationReader.tsx';
import { preserveSetupFragment, SetupMasthead, setupSignInPath, SetupTitle } from './setup-controls.tsx';
import { setupWelcome } from './welcome-copy.ts';

import { DraftReader } from './DraftReader.tsx';
import { foundingPath, normalizeDraftRoute, type DraftRoute, type SetupEndpoints } from './draft-browser.ts';
const setup = '/setup';
const signIn = setupSignInPath();
const ratificationDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function Lead({ title, help, children }: { title: string; help?: ReactNode; children: ReactNode }) {
  return <><SetupTitle title={title} help={help} tabIndex={-1} /><p className="setup-lead">{children}</p></>;
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return <section role="alert" className="setup-note attention"><h2>{title}</h2><p>{children}</p></section>;
}

function Action({ children, href }: { children: ReactNode; href: string }) {
  return <a className="primary-action" href={href} onClick={href.startsWith('/sign-in?') ? preserveSetupFragment : undefined}>{children}</a>;
}

function Record({ source, path }: { source: FoundingEdition; path?: string }) {
  return <div className="setup-record"><strong>{path ? <a href={path}>{source.title} · v1</a> : source.title}</strong>
    <p>Ratified <time dateTime={source.ratifiedOn}>{ratificationDate.format(new Date(source.ratifiedOn))}</time> · {source.ratificationReference}</p>{source.sourceDraftPath && <a href={source.sourceDraftPath}>Read founding draft {source.sourceDraftNumber}</a>}</div>;
}

function Receipt({ receipt, canInvite, membershipDirectory, help }: { receipt: FoundingReceipt; canInvite: boolean; membershipDirectory?: string; help?: ReactNode }) {
  return <><Lead title="Your cooperative is ready" help={help}>{receipt.chamberAdmissions ? `${receipt.organizationName}’s ratified bylaws and voting policy are in force.`
      : `${receipt.organizationName} can now invite members and use its ratified voting policy.`}</Lead>
    <section className="setup-panel"><h2>Founding receipt</h2><dl className="setup-facts">
      <div><dt>Recorded by</dt><dd>{receipt.recordedBy}</dd></div>
      <div><dt>Effective</dt><dd><time dateTime={receipt.recordedAt}>{membershipDeadline(receipt.recordedAt)}</time></dd></div></dl>
      <Record source={receipt.bylaws} path={receipt.bylaws.path} /><Record source={receipt.policy} path={receipt.policy.path} />
      {receipt.recordedInputs && <div className="setup-record">
        <h3>Recorded founding inputs</h3><a href={receipt.recordedInputs.configurationPath}>Read exact voting configuration</a>
        <ul><li><a href={receipt.recordedInputs.purpose.path}>Read purpose</a></li>
          {receipt.recordedInputs.objectives.map((item,index) => <li key={item.objectiveId}><a href={item.edition.path}>Read objective {index + 1}</a></li>)}
          {receipt.recordedInputs.chambers.map(item => <li key={item.chamberId}>{item.name}<ul>{item.sections.map((section,index) => (
            <li key={section.sectionId}><a href={section.path}>Read linked bylaw section {index + 1}</a></li>
          ))}</ul></li>)}</ul>
      </div>}
    </section>
    {receipt.chamberAdmissions && <AdmissionReceipt chambers={receipt.chamberAdmissions} settingsPath="/work/admin/chambers" />}
    <div className="setup-actions">{membershipDirectory && <Action href={membershipDirectory}>Manage people &amp; memberships</Action>}{canInvite && <Action href={receipt.invitationPath}>Invite a member</Action>}
      <a href={receipt.workspacePath}>Open workspace</a></div></>;
}

function Claim({ state, endpoint, onClaim, help }: { state: { accountLabel: string; csrfToken: string }; endpoint: string;
  onClaim: (state: SetupEditing) => void; help?: ReactNode }) {
  const { submit, busy, error, failureStatus } = useBrowserOperation(state.csrfToken);
  function claim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credential = String(new FormData(event.currentTarget).get('credential') ?? '').trim();
    void submit<SetupEditing>(endpoint, { credential }, onClaim);
  }
  if (failureStatus === 409) return <UnavailableClaim />;
  return <><Lead title="Claim this installation" help={help}>Enter the one-use setup credential supplied by your local Teamseed installation.</Lead>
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

type HelpSlots = Partial<Record<'entryHelp' | 'claimHelp' | 'purposeHelp' | 'bylawsHelp' | 'chambersHelp' | 'reviewHelp' | 'receiptHelp', ReactNode>>;

export function FoundingSetup({ initial, endpoints, xmlImport, templateImported, verification, requested, canInvite, membershipDirectory, query, logo, children, ...help }: {
  initial: SetupState | null; endpoints: SetupEndpoints; xmlImport?: KnowledgeImportEndpoints; verification: boolean; requested?: string; canInvite: boolean; membershipDirectory?: string;
  templateImported?: boolean; query: string; logo: string; children?: ReactNode;
} & HelpSlots) {
  const [state, setState] = useState(initial);
  const [privateRoute, setPrivateRoute] = useState(() => normalizeDraftRoute(new URLSearchParams(query)));
  const wide = new URLSearchParams(query).get('view') === 'xml-import' || Boolean(privateRoute.view && state?.state === 'completed');
  let screen: ReactNode;
  let importing = false;
  switch (state?.state) {
    case 'editing':
      if (xmlImport && !requested && !state.draft.organizationName && !state.draft.purposeAndObjectives && !state.draft.bylaws &&
        !state.draft.chambers.length && !state.votingConfiguration) {
        importing = true;
        screen = <KnowledgeImport state={state} endpoints={xmlImport} query={query} />;
        break;
      }
      return <SetupEditor initial={state} endpoints={endpoints} requested={requested} templateImported={templateImported} draftRoute={privateRoute} logo={logo}
        help={{'purpose-objectives':help.purposeHelp,bylaws:help.bylawsHelp,chambers:help.chambersHelp,'voting-policy':children,review:help.reviewHelp}}
        finish={receipt => setState({ state: 'completed', receipt })} />;
    case 'claim':
      screen = <Claim state={state} endpoint={endpoints.claim} onClaim={setState} help={help.claimHelp} />;
      break;
    case 'unavailable':
      screen = <UnavailableClaim />;
      break;
    case 'completed': {
      const recorded = state.receipt.recordedInputs;
      if (privateRoute.configuration) return <div className="setup-redesign">
        <SetupMasthead name={state.receipt.organizationName} logo={logo} />
        <main id="main" className="redesign-main"><ConfigurationReader id={privateRoute.configuration} endpoints={endpoints}
          registry={recorded && {digest:recorded.chamberRegistrySha256, chambers:recorded.chambers}} backLabel="Back to founding receipt" back={() => {
            setPrivateRoute({}); window.history.replaceState(null,'',setup);
          }} /></main>
      </div>;
      screen = privateRoute.view ? <DraftReader route={privateRoute} endpoints={endpoints} visit={next => {
        setPrivateRoute(next);
        const path = next.view ? foundingPath(next) : setup;
        window.history.replaceState(null, '', path);
      }} /> : <Receipt receipt={state.receipt} help={help.receiptHelp}
        membershipDirectory={membershipDirectory}
        canInvite={state === initial ? canInvite : (state.receipt.chamberAdmissions?.some(row => row.state === 'human_review') ?? true)} />;
      break;
    }
    case 'configured':
      screen = <><Lead title="Teamseed is already set up">Use your Teamseed account to open the workspace.</Lead>
        <div className="setup-actions"><Action href={state.workspacePath}>Open Teamseed</Action></div></>;
      break;
    case 'sign_in':
      screen = <SetupEntry verification={verification} help={help.entryHelp}
        signInPath={query ? setupSignInPath(setup + query) : state.signInPath} />;
      break;
    default:
      screen = <><Lead title="Setup is temporarily unavailable">Retry to check whether your latest setup change was saved.</Lead>
        <div className="setup-actions"><Action href={setup}>Retry</Action><a href={signIn}>Sign in</a></div></>;
  }
  return <><header className={importing ? "setup-header xml-setup-header" : "setup-header"}><a href="/setup" className="setup-brand">{!importing && <img src={logo} alt="" />}Teamseed</a><span>Setup</span></header>
    <main id="main" className={`setup-main${importing ? ' xml-setup-main' : wide ? '' : ' setup-compact'}`}>{screen}</main></>;
}

function SetupEntry({ verification, signInPath, help }: { verification: boolean; signInPath: string; help?: ReactNode }) {
  if (verification) return <><Lead title="Verify your email" help={help}>Use an account in Teamseed’s bundled sign-in provider. After verification, return here to claim the installation.</Lead>
    <div className="setup-actions"><Action href={signInPath}>Continue with Teamseed</Action><a href={setup}>Back to setup</a></div></>;
  return <><Lead title="Set up Teamseed" help={help}>{setupWelcome.introduction}</Lead>
    <section className="setup-panel"><h2>Before you start</h2><ul className="setup-list">
      {setupWelcome.prerequisites.map(item => <li key={item}>{item}</li>)}
    </ul></section>
    <div className="setup-actions"><Action href={signInPath}>Verify founding account</Action></div></>;
}
