import { useRef, useState, type MouseEvent } from 'react';

export function SignInChoices({ signInPath, resume, intent, endpoint, csrf, platfolio, showCaptions, fullWidth }: {
  signInPath: string; resume?: string; intent?: { routeId: string; params: Record<string, string> }; endpoint: string;
  csrf: string; platfolio: boolean; showCaptions: boolean; fullWidth?: boolean;
}) {
  const key = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const choices = [
    { id: 'platfolio', label: 'Continue with Platfolio', caption: 'For customers and suppliers with a Platfolio account.' },
    { id: 'teamseed', label: 'Use your Teamseed account', caption: 'For employees and investors with an account set up by Fractal Synapse.' },
  ].filter(({ id }) => id !== 'platfolio' || platfolio);

  async function continueTo(event: MouseEvent<HTMLAnchorElement>, provider: string) {
    if (!intent || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      key.current ??= crypto.randomUUID();
      const response = await fetch(endpoint, {
        method: 'POST', body: JSON.stringify(intent),
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': key.current },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'The sign-in destination could not be saved.');
      window.location.assign(`${signInPath}?${new URLSearchParams({ provider, intent: result.id, ...(resume ? { continue: resume } : {}) })}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Try again to save the sign-in destination.');
      setBusy(false);
    }
  }

  return <>
    <div className={showCaptions || fullWidth ? 'auth-options' : 'auth-options auth-options-compact'}>{choices.map(({ id, label, caption }, index) => <div className="auth-option" key={id}>
      <a className={`editorial-button ${index === 0 ? 'primary-action' : 'secondary-action'}`} href={`${signInPath}?${new URLSearchParams({ provider: id, ...(resume ? { continue: resume } : {}) })}`}
        onClick={(event) => void continueTo(event, id)} aria-disabled={busy} aria-describedby={showCaptions ? `sign-in-option-${id}` : undefined}>
        {fullWidth ? <span>{label}{' '}<span aria-hidden="true">→</span></span> : <>{label}<span aria-hidden="true">→</span></>}
      </a>
      {showCaptions && <p id={`sign-in-option-${id}`}>{caption}</p>}
    </div>)}</div>
    {error && <p role="alert">{error}</p>}
  </>;
}
