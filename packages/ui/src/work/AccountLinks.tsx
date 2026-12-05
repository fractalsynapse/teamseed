import { useRef, useState } from 'react';

export function AccountLinks({ methods, linkEndpoint, unlinkEndpoints, csrf, editable }: {
  methods: { id: string; provider: 'teamseed' | 'platfolio'; label: string }[];
  linkEndpoint: string; unlinkEndpoints: Record<string, string>; csrf: string; editable: boolean;
}) {
  const available = [
    { provider: 'teamseed', label: 'Fractal Synapse' },
    { provider: 'platfolio', label: 'Platfolio' },
  ].filter(({ provider }) => !methods.some((method) => method.provider === provider));
  const [review, setReview] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const keys = useRef(new Map<string, string>());

  async function submit(endpoint: string, provider?: string) {
    if (busy) return;
    setStatus('');
    setBusy(true);
    const signature = `${endpoint}:${provider ?? ''}`;
    const key = keys.current.get(signature) ?? crypto.randomUUID();
    keys.current.set(signature, key);
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, 'X-CSRF-Token': csrf },
        ...(provider ? { body: JSON.stringify({ provider }) } : {}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'The sign-in method could not be changed.');
      if (provider) window.location.assign(result.nextPath);
      else window.location.assign(`${result.nextPath}?unlinked=1`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Try again to change this sign-in method.');
      setBusy(false);
    }
  }

  return <section className="account-panel" aria-labelledby="sign-in-methods">
    <h2 id="sign-in-methods">Sign-in methods</h2>
    <ul>{methods.map((method) => <li key={method.id}>
      <div className="method-row"><span>{method.label}</span>{editable && methods.length > 1 &&
        <button type="button" className="text-button" aria-expanded={review === method.id} disabled={busy}
          onClick={() => setReview(review === method.id ? null : method.id)}>Unlink {method.label}</button>}</div>
      {review === method.id && <div className="unlink-review">
        <p>You can still sign in with {methods.find((other) => other.id !== method.id)?.label}.</p>
        <button className="secondary-action" type="button" disabled={busy} onClick={() => void submit(unlinkEndpoints[method.id])}>Confirm unlink</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => setReview(null)}>Cancel</button>
      </div>}
    </li>)}</ul>
    {methods.length === 1 && <p>Keep one sign-in method connected so you can return to your account.</p>}
    {editable && available.map(({ provider, label }) => <button key={provider} className="secondary-action" type="button" disabled={busy}
      onClick={() => void submit(linkEndpoint, provider)}>Link {label}</button>)}
    {status && <p role="alert">{status}</p>}
  </section>;
}
