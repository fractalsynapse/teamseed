import { useState, type FormEvent } from 'react';
import type { listInvitationChambers } from '../../../access/src/membership/chamber-registry.ts';
import type { createInvitation } from '../../../access/src/membership/invitations.ts';
import { admissionModes } from './ChamberSettings.tsx';
import { CopyText } from './CopyCitation.tsx';
import { membershipDeadline } from './membership-labels.ts';
import { NamedPicker, type NamedOption } from './NamedPicker.tsx';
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
  const [receipt, setReceipt] = useState<Invitation>();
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
      ...(organizationSelected && affiliationEvidence && { affiliationEvidence }) }, setReceipt);
  }

  if (!chambers.length) return <p role="status">Add an eligible chamber before issuing an invitation.</p>;
  if (receipt) return <div className="organization-settings chamber-settings">
    <div className="organization-banner" role="status"><h2>Invitation created</h2>
      <p>Copy the invitation link to share with the named recipient.</p></div>
    <section className="organization-panel"><h2>Invitation for {receipt.recipientDisplayName ?? receipt.organizationName ?? 'a new member'}</h2>
      <dl className="organization-addresses">
        <div><dt>Chamber</dt><dd>{receipt.chamberName ?? rule?.name}</dd></div>
        {receipt.organizationName && <div><dt>Organization</dt><dd>{receipt.organizationName}</dd></div>}
        <div><dt>Expires</dt><dd><time dateTime={receipt.expiresAt}>{membershipDeadline(receipt.expiresAt)}</time></dd></div>
        {receipt.accountSetup && <div><dt>Account setup</dt><dd>{setupLabels[receipt.accountSetup]}</dd></div>}
      </dl>
      <div className="chamber-config-actions">
        <CopyText text={receipt.path} resolveLocalPath label="Copy invitation link" confirmation="Invitation link copied."
          buttonClass="primary-action editorial-button" />
        <a href={receipt.path}>Open invitation link</a><a href={invitations}>View managed invitations</a><a href={directory}>Back to membership records</a>
      </div>
    </section>
  </div>;

  return <div className="organization-settings chamber-settings"><div className="organization-panels">
    <section className="organization-panel"><h2>Invitation details</h2>
      <form className="record-command" onSubmit={issueInvitation}>
        <label>Chamber<select value={chamber} onChange={event => {
          setChamber(event.currentTarget.value); setOrganization(undefined); setRegistering(false);
        }}>{chambers.map(entry => <option key={entry.class} value={entry.class}>{entry.name}</option>)}</select></label>
        <fieldset><legend>Membership holder</legend><div className="organization-options">
          {[
            ['individual', 'Individual', 'The person holds this membership.'],
            ['organization', 'Organization', 'A person accepts for the organization. Representation is granted separately.'],
          ].map(([value,title,description]) => <label key={value} className="organization-option">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
            <span><strong>{title}</strong><small>{description}</small></span>
          </label>)}
        </div></fieldset>
        <label>Recipient email<input name="email" type="email" required maxLength={254} /></label>
        <label>Recipient name (optional)<input name="recipientDisplayName" maxLength={240} /></label>
        {organizationSelected && <>
          <NamedPicker key={organizationLookup + (organization?.id ?? '')} name="organizationId" label="Organization" placeholder="Search organizations"
            endpoint={organizationLookup} selected={organization} onSelect={setOrganization} allowClear />
          {!registering && <button className="secondary-action" type="button" onClick={() => setRegistering(true)}>Register an organization</button>}
          {registering && <div className="organization-panel">
            <h3>Register an organization</h3>
            <label>Organization name<input value={organizationName} maxLength={240} onChange={event => setOrganizationName(event.currentTarget.value)} /></label>
            <div className="chamber-config-actions"><button className="primary-action" type="button" disabled={register.busy || !organizationName.trim()}
              onClick={() => void register.submit<{id: string; name: string}>(registerEndpoint, { name: organizationName }, saved => {
                setOrganization({ id: saved.id, label: saved.name }); setRegistering(false);
              })}>Save organization</button>
              <button className="secondary-action" type="button" onClick={() => setRegistering(false)}>Choose an existing organization</button></div>
            {register.error && <p role="alert">{register.error}</p>}
          </div>}
          <label>Checked affiliation reference<input name="affiliationEvidence" maxLength={8000} /></label>
        </>}
        {issue.error && <p role="alert">{issue.error}</p>}
        <div className="chamber-config-actions"><button className="primary-action editorial-button" type="submit"
          disabled={issue.busy || (organizationSelected && !organization)}>Issue invitation</button><a href={directory}>Cancel</a></div>
      </form>
    </section>
    <section className="organization-panel"><h2>After issuance</h2><p>A first-time recipient receives bundled account setup and email verification.</p>
      <dl className="organization-addresses"><div><dt>Admission rule</dt><dd>{rule && admissionModes[rule.admissionMode].title}</dd></div>
        <div><dt>Expires</dt><dd>7 days after issue</dd></div></dl>
    </section>
  </div></div>;
}
