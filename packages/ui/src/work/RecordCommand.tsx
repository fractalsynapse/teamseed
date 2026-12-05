import type { FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

type Field = { name: string; label: string; kind?: 'text' | 'email' | 'textarea' | 'select' | 'checkboxes';
  choices?: { value: string; label: string }[]; required?: boolean; initial?: string };
type Action = { label: string; input?: Record<string, string | number | boolean> };

export function RecordCommand({ endpoint, csrf, input, next, receiptParam, fields = [], actions, method }: {
  endpoint: string; csrf: string; input?: Record<string, string | number | boolean>; next?: string; receiptParam?: string;
  fields?: Field[]; actions: Action[]; method?: string;
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selected = (event.nativeEvent as SubmitEvent).submitter;
    const action = actions[Number(selected?.getAttribute('value') ?? 0)];
    const values = Object.fromEntries(fields.flatMap<[string, string | string[]]>((field) => {
      if (field.kind === 'checkboxes') return [[field.name, form.getAll(field.name).filter((value) => typeof value === 'string')]];
      const value = form.get(field.name);
      return typeof value === 'string' && value.trim() ? [[field.name, value]] : [];
    }));
    void submit<{ nextPath?: string; id?: string }>(endpoint, { ...input, ...values, ...action.input }, (result) => {
      const destination = new URL(next ?? result.nextPath ?? window.location.href, window.location.origin);
      if (receiptParam && result.id) destination.searchParams.set(receiptParam, result.id);
      window.location.assign(destination.href);
    }, method);
  }

  return <form className="record-command" onSubmit={send} data-csrf={csrf}>
    {fields.map((field) => field.kind === 'checkboxes' ? <fieldset key={field.name}><legend>{field.label}</legend>
      {field.choices?.map((choice) => <label className="check-option" key={choice.value}><input type="checkbox" name={field.name} value={choice.value} />{choice.label}</label>)}</fieldset>
      : <label key={field.name}>{field.label}{field.kind === 'textarea'
      ? <textarea name={field.name} required={field.required ?? true} rows={3} maxLength={2000} />
      : field.kind === 'select' ? <select name={field.name} required={field.required ?? true}>
        {field.choices?.map((choice) => <option value={choice.value} key={choice.value}>{choice.label}</option>)}</select>
      : <input name={field.name} type={field.kind ?? 'text'} defaultValue={field.initial} maxLength={254} required={field.required ?? true} />}</label>)}
    {error && <p role="alert">{error}</p>}
    <div className="command-actions">{actions.map(({ label }, index) => <button className={index === 0 ? 'primary-action' : 'secondary-action'}
      value={index} type="submit" key={label} disabled={busy}>{label}</button>)}</div>
  </form>;
}
