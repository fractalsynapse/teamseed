import { useEffect, useState, type ReactNode } from 'react';
import type { FoundingReceipt, SetupEditing, SetupState, SetupStep } from '../../../founding/src/model.ts';
import type { ExactCompletion } from '../../../founding/src/redesign-model.ts';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { Bylaws } from './Bylaws.tsx';
import { Chambers } from './Chambers.tsx';
import { DraftReader } from './DraftReader.tsx';
import { FoundingReview } from './FoundingReview.tsx';
import { Purpose } from './Purpose.tsx';
import { VotingConfiguration } from './VotingConfiguration.tsx';
import { foundingPath, type DraftRoute, type SetupEndpoints } from './draft-browser.ts';
import { preserveSetupFragment, SetupMasthead, setupSignInPath, type SaveDraft } from './setup-controls.tsx';
import { getDraftData } from './useDraftResource.ts';
import { useSetupActivity } from './useSetupActivity.ts';

const steps = [['purpose-objectives','Purpose & objectives'],['bylaws','Founding bylaws'],['chambers','Chambers'],
  ['voting-policy','Voting policy'],['review','Review']] as const;
const earlier: Record<string, SetupStep> = { organization:'purpose-objectives', documents:'bylaws', admissions:'chambers' };
const stepIndex = (step: string) => steps.findIndex(([key]) => step === key);
function allowed(requested: string | undefined, saved: SetupEditing) {
  const step = requested && (earlier[requested] ?? requested);
  if (step === 'review' && saved.draft.bylaws) return step;
  if (step && stepIndex(step) >= 0 && stepIndex(step) <= stepIndex(saved.nextStep)) return step as SetupStep;
  return saved.nextStep;
}

export function SetupEditor({ initial, endpoints, requested, templateImported, draftRoute, logo, help, finish }: { initial: SetupEditing; endpoints: SetupEndpoints;
  requested?: string; templateImported?: boolean; draftRoute: DraftRoute; logo: string; help: Partial<Record<SetupStep, ReactNode>>; finish: (receipt: FoundingReceipt) => void }) {
  const [saved, setSaved] = useState(initial);
  const [route, setRoute] = useState(draftRoute);
  const [step, setStep] = useState<SetupStep>(() => draftRoute.view || draftRoute.handoff || draftRoute.configuration
    ? draftRoute.step ?? (draftRoute.document === 'voting_policy' || draftRoute.configuration ? 'voting-policy' : 'bylaws') : allowed(requested,initial));
  const [dirty, setDirty] = useState(false);
  const [recovery, setRecovery] = useState('');
  const [staleBase, setStaleBase] = useState<{ previous?: string; latest?: string }>();
  const write = useBrowserOperation(saved.csrfToken);
  const completion = useBrowserOperation(saved.csrfToken);
  const expired = useSetupActivity(endpoints.state, setSaved)
    || write.failureStatus === 401 || completion.failureStatus === 401;
  const resume = route.view || route.configuration || route.handoff ? foundingPath(route) : '/setup?step=' + step;
  const order = stepIndex(step);
  const busy = write.busy || completion.busy || Boolean(staleBase);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {event.preventDefault();};
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload',warn);
  },[dirty]);
  function navigate(next: SetupStep, force = false) {
    if (!force && dirty && step !== next && !window.confirm('Leave this step and discard unsaved changes?')) return;
    setRoute({}); setStep(next); setDirty(false); setStaleBase(undefined); setRecovery(''); write.clearFailure(); completion.clearFailure();
    window.history.replaceState(null,'','/setup?step=' + next);
  }
  function visit(next: DraftRoute) {
    const key = next.step ?? (next.document === 'voting_policy' || next.configuration ? 'voting-policy' : 'bylaws');
    if (key !== step && dirty && !window.confirm('Leave this step and discard unsaved changes?')) return;
    setStep(key); setRoute(next); window.history.replaceState(null,'',foundingPath(next));
  }
  const save: SaveDraft = (draft, extra, stay, afterSave) => {
    if (staleBase) return;
    void write.submit<SetupEditing>(endpoints.save,{expectedRevision:saved.revision,draft,...extra}, result => {
      setSaved(result); setDirty(false); setRecovery('');
      afterSave?.(result);
      if (!stay) {
        const next = steps[Math.min(order + 1, steps.length - 1)][0];
        navigate(allowed(next,result), true);
      }
    },'PUT');
  };
  async function reload() {
    try {
      const next = await getDraftData<SetupState>(endpoints.state);
      if (next.state !== 'editing') throw new Error('Setup is unavailable.');
      if (dirty && saved.revision !== next.revision) setStaleBase({
        previous:saved.documentDrafts.bylaws ?? undefined, latest:next.documentDrafts.bylaws ?? undefined,
      });
      setSaved(next);write.clearFailure();completion.clearFailure();
      setRecovery('Latest saved setup loaded. Your unsaved edits are still open.');
    } catch { setRecovery('The latest setup state could not be read. Retry without leaving the editor.'); }
  }
  function record(input: ExactCompletion) { void completion.submit<FoundingReceipt>(endpoints.complete,input,finish); }

  const common = {saved, busy, save, dirty: () => setDirty(true), help:help[step]};
  return <div className="setup-redesign">
    <SetupMasthead name={saved.draft.organizationName} logo={logo} />
    <main id="main" className="redesign-main">
      <nav className="steps" aria-label="Setup progress"><ol>{steps.map(([key,label],index) => {
        const canOpen = allowed(key,saved) === key;
        return <li key={key} aria-current={index === order ? 'step' : undefined} className={index < order ? 'done' : undefined}>
          <span>{index+1}</span>{key !== step && canOpen ? <button type="button" className="step-link" onClick={() => navigate(key)}>{label}</button> : label}
        </li>;
      })}</ol><div className="step-compact">Step {order+1} of {steps.length}<progress aria-label="Setup progress" max={steps.length} value={order+1} /></div></nav>
      {expired ? <div role="alert" className="setup-note attention">
        <p>Your setup session expired. Sign in again to return to this step.</p>
        <a className="link" href={setupSignInPath(resume)} onClick={preserveSetupFragment}>Sign in again</a>
      </div> : (write.error || completion.error) && <div role="alert" className="setup-note attention"><p>{write.error || completion.error}</p>
        {(write.failureStatus === 409 || completion.failureStatus === 409) && <button type="button" className="link" onClick={() => void reload()}>Review the latest saved setup</button>}</div>}
      {recovery && <p className="note" role="status">{recovery}</p>}
      {staleBase && <section className="panel stack" aria-label="Review conflicting setup changes">
        <p>Another save changed setup. Review the latest saved values before keeping your edits.</p>
        <div className="local-nav">
          {step === 'bylaws' && staleBase.previous && staleBase.latest && staleBase.previous !== staleBase.latest &&
            <a className="link" target="_blank" rel="noopener" href={foundingPath({view:'changes',from:staleBase.previous,to:staleBase.latest})}>
              Compare saved bylaw drafts (opens in new tab)</a>}
          <a className="link" target="_blank" rel="noopener" href={'/setup?step=' + step}>Open latest saved step (opens in new tab)</a>
          <button className="secondary" type="button" onClick={() => setStaleBase(undefined)}>Keep editing against latest</button>
        </div>
      </section>}
      {step === 'purpose-objectives' && <Purpose {...common} templateImported={templateImported && !saved.draft.purposeAndObjectives} />}
      {step === 'bylaws' && <Bylaws {...common} {...{endpoints,route,visit}} />}
      {step === 'chambers' && <Chambers {...common} endpoints={endpoints} back={() => navigate('bylaws')} />}
      {step === 'voting-policy' && (route.view
        ? <DraftReader {...{endpoints,route,visit}} /> : <VotingConfiguration {...common} {...{endpoints,route,visit}} back={() => navigate('chambers')}
          review={() => navigate('review')} />)}
      {step === 'review' && <FoundingReview {...common} {...{endpoints,visit,navigate,record}} />}
    </main>
  </div>;
}
