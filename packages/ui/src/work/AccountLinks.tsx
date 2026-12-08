import { useEffect, useRef, useState } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Provider = 'teamseed' | 'platfolio';
type Method = { id: string; provider: Provider; organizationLabel?: string };
const providers = { teamseed: 'Teamseed', platfolio: 'Platfolio' };
type Review = { kind: 'link'; provider: Provider } | { kind: 'unlink'; method: Method };

export function AccountLinks({ methods, sessionIdentityId, displayName, linkEndpoint, unlinkEndpoints, csrf, editable, result, conflict, recoveryPath, protectionPath, protectedView }: {
  methods: Method[]; sessionIdentityId?: string; displayName: string;
  linkEndpoint: string; unlinkEndpoints: Record<string, string>; csrf: string; editable: boolean;
  result?: 'linked' | 'unlinked';
  conflict?: 'inline' | 'focused'; recoveryPath: string; protectionPath?: string; protectedView: boolean;
}) {
  const [review, setReview] = useState<Review>();
  const [inline, setInline] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<string | undefined>(undefined);
  const { submit, busy, error } = useBrowserOperation(csrf);
  const available = (Object.keys(providers) as Provider[]).filter((provider) => !methods.some((method) => method.provider === provider));
  const missingProvider = available.length === 1 ? available[0] : undefined;
  const unlink = review?.kind === 'unlink' ? review.method : undefined;
  const link = review?.kind === 'link' ? providers[review.provider] : undefined;
  const retained = unlink && methods.find(({ id }) => id !== unlink.id);
  const focused = Boolean((review && !inline) || result || protectedView || conflict === 'focused');
  const ordered = (Object.keys(providers) as Provider[]).flatMap((provider) => methods.filter((method) => method.provider === provider));

  useEffect(() => {
    if (review) reviewHeading.current?.focus();
    else if (returnFocus.current) {
      document.getElementById(returnFocus.current)?.focus();
      returnFocus.current = undefined;
    }
  }, [inline, review]);

  function openReview(next: Review, triggerId: string) {
    returnFocus.current = triggerId;
    setInline(next.kind === 'unlink' && next.method.provider === 'platfolio' && window.matchMedia('(min-width: 881px)').matches);
    setReview(next);
  }

  function confirm() {
    if (!review) return;
    const linking = review.kind === 'link';
    const endpoint = linking ? linkEndpoint : unlinkEndpoints[review.method.id];
    void submit<{ nextPath: string }>(endpoint, linking ? { provider: review.provider } : undefined, ({ nextPath }) => {
      window.location.assign(linking ? nextPath : `${nextPath}?unlinked=${review.method.provider}`);
    });
  }

  const failure = <div className="method-conflict" role="status">
    <div><h2>{missingProvider ? providers[missingProvider] : 'This sign-in'} couldn’t be linked</h2><p>{conflict === 'focused' && missingProvider === 'platfolio'
      ? 'Try again with the Platfolio account you use for your organization. If you already have two accounts, ask for account recovery.'
      : 'This sign-in could not be linked. Try a different sign-in or get help with account access.'}</p></div>
    {conflict === 'focused' && editable && missingProvider && <button id={`retry-${missingProvider}`} type="button" className="primary-action editorial-button"
      onClick={(event) => openReview({ kind: 'link', provider: missingProvider }, event.currentTarget.id)}>Try linking again</button>}
  </div>;
  const confirmation = review && <section className={inline ? 'inline-sign-in-review' : 'account-panel sign-in-review'} aria-labelledby="sign-in-review-title">
      <h2 id="sign-in-review-title" tabIndex={-1} ref={reviewHeading}>{link ? `Verify your ${link} sign-in` : inline ? 'Unlink Platfolio?' : `Remove ${providers[unlink!.provider]} sign-in?`}</h2>
      {link ? <p>{`Sign in to ${link} to link it to your current ${displayName} account.`}</p>
        : <>{!inline && <p className="method-caption">{unlink?.organizationLabel ? `${displayName} · ${unlink.organizationLabel}` : displayName}</p>}
          <p>{inline ? `You'll use ${retained?.provider === 'teamseed' ? 'Teamseed' : 'Platfolio'} to sign in to this account.`
            : `You can sign in with your verified ${retained?.provider === 'teamseed' ? 'Teamseed' : 'Platfolio'} account. Check Membership for the status of your ${providers[unlink!.provider]} roles after unlinking.`}</p></>}
      <div className="method-actions">
        <button type="button" className={link ? 'primary-action editorial-button' : 'unlink-action'} disabled={busy} onClick={confirm}
          aria-label={link ? undefined : 'Confirm unlink'}>{link ? `Continue with ${link}` : `Unlink ${providers[unlink!.provider]}`}</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => setReview(undefined)}>{link ? 'Back to Account' : inline ? 'Cancel' : `Keep ${providers[unlink!.provider]} linked`}</button>
        {inline && <button type="button" className="text-button" disabled={busy} onClick={() => setInline(false)}>Review details</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>;
  return <div className="account-methods">
    {!inline && confirmation}
    {!review && conflict === 'focused' && failure}
    <section className="account-panel" aria-labelledby="sign-in-methods">
      <h2 id="sign-in-methods">Sign-in methods</h2>
      <ul>{ordered.map((method) => {
        const inUse = method.id === sessionIdentityId;
        const canUnlink = editable && methods.length > 1 && !inUse && !focused;
        return <li className="method-row" key={method.id}>
          <div><strong>{providers[method.provider]}</strong>
            <span className="method-caption">{method.organizationLabel ? `${displayName} · ${method.organizationLabel}` : displayName}</span>
          </div>
          <div className="method-controls">
            {(inUse || !canUnlink) && <span className="method-state">{inUse ? 'In use' : focused && method.provider === 'teamseed' ? 'Available' : 'Connected'}</span>}
            {canUnlink && <button id={`unlink-${method.id}`} type="button" className="text-button" aria-label={`Unlink ${providers[method.provider]}`} disabled={Boolean(review)}
              onClick={(event) => openReview({ kind: 'unlink', method }, event.currentTarget.id)}>Unlink</button>}
          </div>
        </li>;
      })}
      {editable && !protectedView && available.map((provider) => <li key={provider} className="method-row method-available">
        <div><strong>{providers[provider]}</strong><span className="method-caption">{focused ? `Verify a ${providers[provider]} account to connect it.` : `Verify your ${providers[provider]} account to add it as a sign-in method.`}</span></div>
        {focused ? <span className="method-state method-not-linked">Not linked</span>
          : <button id={`link-${provider}`} className="text-button" type="button"
            onClick={(event) => openReview({ kind: 'link', provider }, event.currentTarget.id)}>Link {providers[provider]}</button>}
      </li>)}
      </ul>
      {!focused && protectionPath && <p className="method-caption"><a href={protectionPath}>Review sign-in protection</a></p>}
      {inline && confirmation}
      {!review && conflict === 'inline' && <>{failure}<a className="method-help" href={recoveryPath}>Get help with account access</a></>}
    </section>
    {!review && conflict === 'focused' && <a className="method-help" href={recoveryPath}>Get help with account access</a>}
  </div>;
}
