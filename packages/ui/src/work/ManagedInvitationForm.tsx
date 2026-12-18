import { useState, type FormEvent } from 'react';
import type { listInvitationChambers } from '../../../access/src/membership/chamber-registry.ts';
import type { createInvitation } from '../../../access/src/membership/invitations.ts';
import { admissionModes } from './ChamberSettings.tsx';
import { NamedPicker, type NamedOption } from '@fractalsynapse/treeseed/ui/workspace/NamedPicker';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Choice = Awaited<ReturnType<typeof listInvitationChambers>>['items'][number];
type Invitation = Awaited<ReturnType<typeof createInvitation>>;
export const setupLabels = {
  pending: 'Verification email queued', needs_review: 'Needs review', sent: 'Verification email sent', existing_account: 'Existing account',
};

export function ManagedInvitationForm({ chambers, createEndpoint, organizationEndpoint, registerEndpoint, csrf, directory, invitations }: {
  chambers: Choice[]; createEndpoint: string; organizationEndpoint: string; registerEndpoint: string;
  csrf: string; directory: string; invitations: string;
}) {
  const issue = useBrowserOperation(csrf);
  const register = useBrowserOperation(csrf);
  const [chamber, setChamber] = useState(chambers[0]?.class ?? '');
  const [kind, setKind] = useState('individual');
  const [organization, setOrganization] = useState<NamedOption>();
  const [registering, setRegistering] = useState(false);
  const [organizationName, setOrganizationName] = useState('');
  const rule = chambers.find(item => item.class === chamber);
  const organizationLookup = organizationEndpoint + '?' + new URLSearchParams({ class: chamber });
  const organizationSelected = kind === 'organization';

  function issueInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const recipientDisplayName = String(values.get('recipientDisplayName') ?? '').trim();
    const affiliationEvidence = String(values.get('affiliationEvidence') ?? '').trim();
    void issue.submit<Invitation>(createEndpoint, { class: chamber, email: values.get('email'),
      ...(recipientDisplayName && { recipientDisplayName }), ...(organizationSelected && organization && { organizationId: organization.id }),
      ...(organizationSelected && affiliationEvidence && { affiliationEvidence }) }, (saved) => {
      const target = new URL(invitations, window.location.origin);
      target.searchParams.set('invitation', saved.id);
      window.location.assign(target);
    });
  }

  if (!chambers.length) return <p role="status">Add an eligible chamber before issuing an invitation.</p>;
  return <div className="organization-settings chamber-settings"><div className="organization-panels">
    <section className="organization-panel"><h2>Invitation details</h2>
      <form className="managed-invitation-form" onSubmit={issueInvitation}>
        <div className="organization-field"><label htmlFor="invitation-chamber">Chamber</label>
          <select id="invitation-chamber" value={chamber} onChange={event => {
            setChamber(event.currentTarget.value); setOrganization(undefined); setRegistering(false);
          }}>{chambers.map(entry => <option key={entry.class} value={entry.class}>{entry.name}</option>)}</select></div>
        <fieldset><legend>Membership holder</legend><div className="organization-options">
          {[
            ['individual', 'Individual', 'The person holds this membership.'],
            ['organization', 'Organization', 'A person accepts for the organization. Representation is granted separately.'],
          ].map(([value,title,description]) => <label key={value} className="organization-option">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
            <span><strong>{title}</strong><small>{description}</small></span>
          </label>)}
        </div></fieldset>
        <label className="organization-field">Recipient email<input name="email" type="email" required maxLength={254} /></label>
        <label className="organization-field">Recipient name (optional)<input name="recipientDisplayName" maxLength={240} /></label>
        {organizationSelected && <>
          <NamedPicker key={organizationLookup + (organization?.id ?? '')} name="organizationId" label="Organization" placeholder="Search organizations"
            endpoint={organizationLookup} selected={organization} onSelect={setOrganization} appearance="select" allowClear />
          {!registering && <button className="organization-inline-action" type="button" onClick={() => setRegistering(true)}>Register an organization</button>}
          {registering && <div className="organization-panel managed-organization">
            <h3>Register an organization</h3>
            <label className="organization-field">Organization name<input value={organizationName} maxLength={240} onChange={event => setOrganizationName(event.currentTarget.value)} /></label>
            <div className="chamber-config-actions"><button className="primary-action editorial-button" type="button" disabled={register.busy || !organizationName.trim()}
              onClick={() => void register.submit<{id: string; name: string}>(registerEndpoint, { name: organizationName }, saved => {
                setOrganization({ id: saved.id, label: saved.name }); setRegistering(false);
              })}>Save organization</button>
              <button className="organization-inline-action" type="button" onClick={() => setRegistering(false)}>Choose an existing organization</button></div>
            {register.error && <p role="alert">{register.error}</p>}
          </div>}
          <label className="organization-field">Checked affiliation reference<input name="affiliationEvidence" maxLength={8000} /></label>
        </>}
        {issue.error && <p role="alert">{issue.error}</p>}
        <div className="chamber-config-actions"><button className="primary-action editorial-button" type="submit"
          disabled={issue.busy || (organizationSelected && (!organization || registering))}>Issue invitation</button><a href={directory}>Cancel</a></div>
      </form>
    </section>
    <section className="organization-panel"><h2>After issuance</h2><p>A first-time recipient receives bundled account setup and email verification.</p>
      <dl className="organization-addresses"><div><dt>Admission rule</dt><dd>{rule && admissionModes[rule.admissionMode].title}</dd></div>
        <div><dt>Expires</dt><dd>7 days after issue</dd></div></dl>
    </section>
  </div></div>;
}
