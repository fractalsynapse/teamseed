import { type MouseEvent, type ReactNode } from 'react';
import type { FoundingDraft, SaveSetupInput, SetupEditing } from '../../../founding/src/model.ts';

export type SaveExtras = Pick<SaveSetupInput, 'documentEdits' | 'ratifications' | 'votingConfiguration' | 'configurationApproval'>;
export type SaveDraft = (draft: FoundingDraft, extra?: SaveExtras, stay?: boolean, afterSave?: (result: SetupEditing) => void) => void;

export function setupSignInPath(destination = '/setup') {
  return '/sign-in?' + new URLSearchParams({ provider: 'teamseed', continue: destination });
}

export function preserveSetupFragment(event: MouseEvent<HTMLAnchorElement>) {
  if (!/^#clause_[A-Za-z0-9_-]{1,100}$/.test(window.location.hash)) return;
  const url = new URL(event.currentTarget.href);
  const destination = url.searchParams.get('continue');
  if (!destination || destination.includes('#')) return;
  url.searchParams.set('continue', destination + window.location.hash);
  event.currentTarget.href = url.href;
}

export function SetupMasthead({ name, logo }: { name?: string; logo: string }) {
  return <header className="masthead"><a href="/setup" aria-label="Setup home"><img src={logo} alt="" /></a><strong>{name ?? 'Teamseed'}</strong><span>Setup</span></header>;
}

export function SetupTitle({ title, help, tabIndex }: { title: string; help?: ReactNode; tabIndex?: number }) {
  const heading = <h1 tabIndex={tabIndex}>{title}</h1>;
  return help ? <div className="setup-title-with-help">{heading}<div>{help}</div></div> : heading;
}

export function SetupHeading({ title, lead, help, children }: { title: string; lead: string; help?: ReactNode; children?: ReactNode }) {
  return <div className="intro"><div><SetupTitle title={title} help={help} /><p>{lead}</p></div>{children}</div>;
}

export function SetupActions({ busy, primary = 'Save and continue', back, backLabel }: {
  busy?: boolean; primary?: string; back?: () => void; backLabel?: string;
}) {
  return <div className="actions">
    {back && <button className="link" type="button" onClick={back}>{backLabel ?? 'Back'}</button>}
    <button className="primary" disabled={busy}>{primary}</button>
  </div>;
}
