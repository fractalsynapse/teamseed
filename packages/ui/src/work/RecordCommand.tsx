import { useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { NamedPicker, type NamedOption } from './NamedPicker.tsx';
import { CopyText } from './CopyCitation.tsx';
import { classNames, membershipDeadline } from './membership-labels.ts';

type Choice = { value: string; label: string };
type Field = { name: string; label: string; kind?: 'text' | 'email' | 'textarea' | 'select' | 'checkboxes' | 'lookup';
  endpoint?: string; placeholder?: string; rows?: number; maxLength?: number;
  choices?: Choice[]; scopedChoices?: { field: string; byValue: Record<string, Choice[]> }; required?: boolean; initial?: string };
type Action = { label: string; accessibleLabel?: string; input?: Record<string, string | number | boolean> };
type CommandResult = { id?: string; nextPath?: string; path?: string; expiresAt?: string; recipientDisplayName?: string;
  organizationName?: string | null; class?: keyof typeof classNames; state?: string };

export function RecordCommand({ endpoint, csrf, input, next, nextRecordParam, followResultPath, linkReceipt, fields = [], actions, method, cancel, editorial }: {
  endpoint: string; csrf: string; input?: Record<string, string | number | boolean>; next?: string;
  followResultPath?: boolean; nextRecordParam?: string;
  linkReceipt?: { title: string; linkLabel: string; copyLabel: string; copied: string; doneLabel: string; message?: string; recipientField?: string };
  fields?: Field[]; actions: Action[]; method?: string; cancel?: { label: string; path: string }; editorial?: boolean;
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [receipt, setReceipt] = useState<(CommandResult & { path: string; recipient?: string })>();
  const [selectedOptions, setSelectedOptions] = useState<Record<string, NamedOption | undefined>>({});
  const [selectValues, setSelectValues] = useState<Record<string, string>>({});
  const scopeValue = (field: Field) => field.scopedChoices ? (selectValues[field.scopedChoices.field] ?? '') : '';
  const choicesFor = (field: Field) => field.scopedChoices ? field.scopedChoices.byValue[scopeValue(field)] ?? [] : field.choices ?? [];
  const missingSelection = fields.some((field) => field.kind === 'lookup' && (field.required ?? true) && !selectedOptions[field.name]);
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missingSelection) return;
    const form = new FormData(event.currentTarget);
    const selected = (event.nativeEvent as SubmitEvent).submitter;
    const action = actions[Number(selected?.getAttribute('value') ?? 0)];
    const values = Object.fromEntries(fields.flatMap<[string, string | string[]]>((field) => {
      if (field.kind === 'checkboxes') return [[field.name, form.getAll(field.name).filter((value) => typeof value === 'string')]];
      const value = form.get(field.name);
      return typeof value === 'string' && value.trim() ? [[field.name, value]] : [];
    }));
    void submit<CommandResult>(endpoint, { ...input, ...values, ...action.input }, (result) => {
      if (linkReceipt && result.path) {
        const recipient = linkReceipt.recipientField && values[linkReceipt.recipientField];
        setReceipt({ ...result, path: new URL(result.path, window.location.origin).href,
          recipient: typeof recipient === 'string' ? recipient.trim().toLowerCase() : undefined });
        return;
      }
      const destination = next ?? result.nextPath ?? (followResultPath ? result.path : undefined) ?? window.location.href;
      if (nextRecordParam && result.id) {
        const location = new URL(destination, window.location.origin);
        location.searchParams.set(nextRecordParam, result.id);
        window.location.assign(location);
      } else window.location.assign(destination);
    }, method);
  }

  if (linkReceipt && receipt) return <section className="record-command command-receipt">
    <div className="command-receipt-banner">
      <div><h2 role="status">{linkReceipt.title}</h2>{linkReceipt.message &&
        <p>{`Share the invitation link with ${receipt.recipientDisplayName ?? 'the recipient'}. ${linkReceipt.message}`}</p>}</div>
      {next && <a href={next} className="secondary-action editorial-button">{linkReceipt.doneLabel} <span aria-hidden="true">→</span></a>}
    </div>
    <div className="command-receipt-details">
      <header><h2>{receipt.recipientDisplayName ?? receipt.organizationName ?? 'Individual investor'}</h2>
        {receipt.state === 'pending' && <span className="invitation-state pending">Pending acceptance</span>}
      </header>
      <dl className="record-facts">
        {receipt.recipient && <div><dt>Recipient</dt><dd>{receipt.recipient}</dd></div>}
        {receipt.class && <div><dt>Class</dt><dd>{classNames[receipt.class]} · {receipt.organizationName ? 'Organization' : 'Individual'}</dd></div>}
        {receipt.expiresAt && <div><dt>Expires</dt><dd><time dateTime={receipt.expiresAt}>{membershipDeadline(receipt.expiresAt)}</time></dd></div>}
      </dl>
      <div className="command-actions">
        <CopyText text={receipt.path} label={linkReceipt.copyLabel} confirmation={linkReceipt.copied} buttonClass="primary-action editorial-button" />
        <a href={receipt.path}>{linkReceipt.linkLabel}</a>
      </div>
    </div>
  </section>;

  return <form className="record-command" onSubmit={send} data-csrf={csrf}>
    {fields.map((field) => field.kind === 'lookup' && field.endpoint ? <NamedPicker key={field.name}
      name={field.name} label={field.label} endpoint={field.endpoint} placeholder={field.placeholder ?? 'Choose a person'}
      allowClear={field.required === false}
      onSelect={(selected) => setSelectedOptions((current) => ({ ...current, [field.name]: selected }))} /> : field.kind === 'checkboxes' ? <fieldset key={`${field.name}:${scopeValue(field)}`}><legend>{field.label}</legend>
      {choicesFor(field).map((choice) => <label className="check-option" key={choice.value}><input type="checkbox" name={field.name} value={choice.value} />{choice.label}</label>)}
      {field.scopedChoices && choicesFor(field).length === 0 && <p>No permissions are available in this scope.</p>}</fieldset>
      : <label key={field.name}>{field.label}{field.kind === 'textarea'
      ? <textarea name={field.name} required={field.required ?? true} rows={field.rows ?? 3} maxLength={field.maxLength ?? 2000} />
      : field.kind === 'select' ? <select name={field.name} required={field.required ?? true}
        onChange={(event) => setSelectValues({ ...selectValues, [field.name]: event.currentTarget.value })}>
        {field.choices?.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select>
      : <input name={field.name} type={field.kind ?? 'text'} defaultValue={field.initial} maxLength={254} required={field.required ?? true} />}</label>)}
    {error && <p role="alert">{error}</p>}
    <div className="command-actions">{actions.map(({ label, accessibleLabel }, index) => <button className={`${index === 0 ? 'primary-action' : 'secondary-action'}${editorial ? ' editorial-button' : ''}`}
      value={index} type="submit" key={label} aria-label={accessibleLabel} disabled={busy || missingSelection}>{label}</button>)}
      {cancel && <a className="command-cancel" href={cancel.path}>{cancel.label}</a>}
    </div>
  </form>;
}
