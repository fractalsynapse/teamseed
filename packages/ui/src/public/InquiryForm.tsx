import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { contactTopics, type InquiryReceipt, type InquiryTopic } from '../../../inquiries/src/fields.ts';

type Field = 'name' | 'email' | 'topic' | 'message';
type Errors = Partial<Record<Field, string>>;

export function InquiryForm({ endpoint, csrf, title, topic }: { endpoint: string; csrf: string; title: string; topic?: InquiryTopic }) {
  const { submit, busy, error, failureStatus } = useBrowserOperation(csrf);
  const [receipt, setReceipt] = useState<InquiryReceipt>();
  const [errors, setErrors] = useState<Errors>({});
  const confirmed = useRef<HTMLHeadingElement>(null);
  const investor = topic === 'investor';

  useEffect(() => { if (receipt) confirmed.current?.focus(); }, [receipt]);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();
    const selected = investor ? 'investor' : String(data.get('topic') ?? '');
    const missing: Errors = {};
    if (!name) missing.name = 'Enter your name.';
    const input = form.elements.namedItem('email') as HTMLInputElement;
    if (!email || !input.validity.valid) missing.email = 'Enter a complete email address, such as name@example.com.';
    if (!selected) missing.topic = 'Choose a topic.';
    if (!investor && !message) missing.message = 'Enter a message.';
    setErrors(missing);
    const first = Object.keys(missing)[0];
    if (first) {
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    void submit<InquiryReceipt>(endpoint, { name, email, topic: selected, ...(message ? { message } : {}) }, setReceipt);
  }

  function field(name: Field) {
    return {
      name, 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `inquiry-${name}-error` : undefined,
      onChange: () => { if (errors[name]) setErrors({ ...errors, [name]: undefined }); },
    };
  }

  function hint(name: Field) { return errors[name] && <span className="inquiry-field-error" id={`inquiry-${name}-error`}>{errors[name]}</span>; }

  if (receipt) return <div className="inquiry-form inquiry-confirmed" role="status">
    <h3 ref={confirmed} tabIndex={-1}>{investor ? 'Inquiry received' : 'Message received'}</h3>
    <p>We’ll use the email address you provided to reply.</p>
    <p>Receipt <strong>{receipt.id}</strong></p>
    <button type="button" className="secondary-action" onClick={() => setReceipt(undefined)}>{investor ? 'Send another inquiry' : 'Send another message'}</button>
  </div>;

  const subject = investor ? 'inquiry' : 'message';
  return <form className="inquiry-form" aria-label={title} data-csrf={csrf} onSubmit={send} noValidate>
    {busy && <p className="inquiry-sending" role="status">Sending your {subject}…</p>}
    {error && <div role="alert" className="inquiry-warning">
      <strong>{failureStatus === 429 ? 'Please try again shortly.' : `We couldn’t confirm receipt of your ${subject}.`}</strong>
      <p>{failureStatus && failureStatus !== 429 ? error : 'Your entries are still here. You can retry without re-entering them.'}</p>
    </div>}
    <div className="inquiry-contact-fields">
      <div><label>Name<input {...field('name')} autoComplete="name" required maxLength={120} /></label>{hint('name')}</div>
      <div><label>Email address<input {...field('email')} type="email" autoComplete="email" required maxLength={254} /></label>{hint('email')}</div>
    </div>
    {!investor && <div><label>Topic<select {...field('topic')} defaultValue={topic ?? ''} required>
      <option value="">Choose a topic</option>
      {Object.entries(contactTopics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>{hint('topic')}</div>}
    <div><label>{investor ? 'What would you like to discuss? (optional)' : 'Message'}
      <textarea {...field('message')} required={!investor} rows={5} maxLength={4000} /></label>{hint('message')}</div>
    <button className="primary-action" type="submit" disabled={busy}>
      {busy ? 'Sending…' : error ? investor ? 'Retry inquiry' : 'Retry message' : investor ? 'Send inquiry' : 'Send message'}
    </button>
  </form>;
}
