import { useRef, useState, type MouseEvent } from 'react';

export function SignInChoices({ signInPath, resume, intent, endpoint, csrf, platfolio }: {
  signInPath: string; resume?: string; intent?: { routeId: string; params: Record<string, string> }; endpoint: string; csrf: string; platfolio: boolean;
}) {
  const key = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const choices = [
    { id: 'platfolio', label: 'Platfolio', caption: 'Customers and suppliers use their existing Platfolio account.' },
    { id: 'teamseed', label: 'Fractal Synapse', caption: 'Employees and investors use their Fractal Synapse account.' },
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
      window.location.assign(`${signInPath}?${new URLSearchParams({ provider, intent: result.id })}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Try again to save the sign-in destination.');
      setBusy(false);
    }
  }

  return <>
    <div className="editorial-grid">{choices.map(({ id, label, caption }) => <article className="editorial-card" key={id}>
      <h2>{label}</h2><p>{caption}</p>
      <a className="primary-action" href={`${signInPath}?${new URLSearchParams({ provider: id, ...(resume ? { continue: resume } : {}) })}`}
        onClick={(event) => void continueTo(event, id)} aria-disabled={busy}>Continue with {label}</a>
    </article>)}</div>
    {error && <p role="alert">{error}</p>}
  </>;
}
