import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';
import { contactTopics, type InquiryReceipt, type InquiryTopic } from '../../../inquiries/src/fields.ts';

type Field = 'name' | 'email' | 'topic' | 'message';
type Errors = Partial<Record<Field, string>>;

export function InquiryForm({ endpoint, csrf, title, intro, topic }: {
  endpoint: string; csrf: string; title: string; intro?: string; topic?: InquiryTopic;
}) {
  const { submit, busy, error, failureStatus, retryAfter } = useBrowserOperation(csrf);
  const [receipt, setReceipt] = useState<InquiryReceipt>();
  const [errors, setErrors] = useState<Errors>({});
  const [waiting, setWaiting] = useState(false);
  const confirmed = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const investor = topic === 'investor';

  useEffect(() => { if (receipt) confirmed.current?.focus(); }, [receipt]);
  useEffect(() => {
    if (failureStatus !== 429 || retryAfter <= 0) return;
    setWaiting(true);
    const timer = window.setTimeout(() => setWaiting(false), retryAfter * 1_000);
    return () => { window.clearTimeout(timer); setWaiting(false); };
  }, [failureStatus, retryAfter]);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waiting) return;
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
    if (!investor && !message) missing.message = 'Tell us what you’d like help with.';
    setErrors(missing);
    const first = Object.keys(missing)[0];
    if (first) {
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    void submit<InquiryReceipt>(endpoint, { name, email, topic: selected, ...(message ? { message } : {}) }, setReceipt);
  }

  function input(name: Field) {
    return {
      id: `${formId}-${name}`, name, 'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `${formId}-${name}-error` : undefined,
      onChange: () => { if (errors[name]) setErrors({ ...errors, [name]: undefined }); },
    };
  }

  function field(name: Field, label: ReactNode, control: ReactNode) {
    return <div className="inquiry-field">
      <label htmlFor={`${formId}-${name}`}>{label}</label>
      {control}
      {errors[name] && <p className="inquiry-field-error" id={`${formId}-${name}-error`} role="alert">{errors[name]}</p>}
    </div>;
  }

  if (receipt) {
    return <div className="inquiry-form inquiry-confirmed">
      <div role="status">
        <h2 ref={confirmed} tabIndex={-1}>{investor ? 'Inquiry received' : 'Message received'}</h2>
        <p>{investor ? 'We’ll follow up at the email address you provided to continue the investor conversation.' : 'We’ll use the email address you provided to reply.'}</p>
      </div>
      <p>Receipt <strong>{receipt.id}</strong></p>
      <button type="button" className="inquiry-reset" onClick={() => setReceipt(undefined)}>{investor ? 'Send another inquiry' : 'Send another message'}</button>
    </div>;
  }

  const subject = investor ? 'inquiry' : 'message';
  const submitLabel = investor ? 'Send inquiry' : 'Send message';
  const messageLabel = investor ? <>What would you like to discuss? <span className="inquiry-optional">(optional)</span></> : 'Message';
  return <form className="inquiry-form" aria-label={title} data-csrf={csrf} method="post" onSubmit={send} noValidate>
    {intro && <div className="inquiry-intro"><h2>{title}</h2><p>{intro}</p></div>}
    {busy && <p className="inquiry-sending" role="status">Sending your {subject}…</p>}
    {error && <div role="alert" className="inquiry-warning">
      <strong>{failureStatus === 429 ? 'Please try again shortly' : `We couldn’t confirm receipt of your ${subject}`}</strong>
      <p>{failureStatus === 429 ? 'Your entries are still here. Wait a moment before sending again.' : failureStatus ? error : 'Your entries are still here. Retry this submission.'}</p>
    </div>}
    <div className="inquiry-contact-fields">
      {field('name', 'Name', <input {...input('name')} autoComplete="name" required maxLength={120} />)}
      {field('email', 'Email address', <input {...input('email')} type="email" autoComplete="email" required maxLength={254} />)}
    </div>
    {!investor && field('topic', 'Topic', <select {...input('topic')} defaultValue={topic ?? ''} required>
      <option value="">Choose a topic</option>
      {Object.entries(contactTopics).filter(([value]) => value !== 'general').map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      <option value="general">Something else</option>
    </select>)}
    {field('message', messageLabel, <textarea {...input('message')} required={!investor} rows={topic ? 4 : 5} maxLength={4000} />)}
    <button className="primary-action editorial-button" type="submit" disabled={busy || waiting}>
      {busy ? 'Sending…' : error && failureStatus !== 429 ? 'Retry submission' : submitLabel}
    </button>
  </form>;
}
