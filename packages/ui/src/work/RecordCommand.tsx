import { useState, type FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { NamedPicker, type NamedOption } from './NamedPicker.tsx';
import { CopyText } from './CopyCitation.tsx';

type Field = { name: string; label: string; kind?: 'text' | 'email' | 'textarea' | 'select' | 'checkboxes' | 'lookup';
  endpoint?: string; placeholder?: string;
  choices?: { value: string; label: string }[]; required?: boolean; initial?: string };
type Action = { label: string; input?: Record<string, string | number | boolean> };

export function RecordCommand({ endpoint, csrf, input, next, followResultPath, linkReceipt, fields = [], actions, method }: {
  endpoint: string; csrf: string; input?: Record<string, string | number | boolean>; next?: string;
  followResultPath?: boolean;
  linkReceipt?: { title: string; linkLabel: string; copyLabel: string; copied: string; doneLabel: string };
  fields?: Field[]; actions: Action[]; method?: string;
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  const [receipt, setReceipt] = useState<string>();
  const [selectedOptions, setSelectedOptions] = useState<Record<string, NamedOption | undefined>>({});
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
    void submit<{ nextPath?: string; path?: string }>(endpoint, { ...input, ...values, ...action.input }, (result) => {
      if (linkReceipt && result.path) {
        setReceipt(new URL(result.path, window.location.origin).href);
        return;
      }
      window.location.assign(next ?? result.nextPath ?? (followResultPath ? result.path : undefined) ?? window.location.href);
    }, method);
  }

  if (linkReceipt && receipt) return <section className="record-command">
    <p role="status">{linkReceipt.title}</p>
    <div className="command-actions">
      <a href={receipt}>{linkReceipt.linkLabel}</a>
      <CopyText text={receipt} label={linkReceipt.copyLabel} confirmation={linkReceipt.copied} />
      {next && <a href={next}>{linkReceipt.doneLabel}</a>}
    </div>
  </section>;

  return <form className="record-command" onSubmit={send} data-csrf={csrf}>
    {fields.map((field) => field.kind === 'lookup' && field.endpoint ? <NamedPicker key={field.name}
      name={field.name} label={field.label} endpoint={field.endpoint} placeholder={field.placeholder ?? 'Choose a person'}
      onSelect={(selected) => setSelectedOptions((current) => ({ ...current, [field.name]: selected }))} /> : field.kind === 'checkboxes' ? <fieldset key={field.name}><legend>{field.label}</legend>
      {field.choices?.map((choice) => <label className="check-option" key={choice.value}><input type="checkbox" name={field.name} value={choice.value} />{choice.label}</label>)}</fieldset>
      : <label key={field.name}>{field.label}{field.kind === 'textarea'
      ? <textarea name={field.name} required={field.required ?? true} rows={3} maxLength={2000} />
      : field.kind === 'select' ? <select name={field.name} required={field.required ?? true}>
        {field.choices?.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select>
      : <input name={field.name} type={field.kind ?? 'text'} defaultValue={field.initial} maxLength={254} required={field.required ?? true} />}</label>)}
    {error && <p role="alert">{error}</p>}
    <div className="command-actions">{actions.map(({ label }, index) => <button className={index === 0 ? 'primary-action' : 'secondary-action'}
      value={index} type="submit" key={label} disabled={busy || missingSelection}>{label}</button>)}</div>
  </form>;
}
