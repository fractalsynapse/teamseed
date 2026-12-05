import type { FormEvent } from 'react';
import { useBrowserOperation } from './useBrowserOperation.ts';

export function ArgumentComposer({ endpoint, csrf, candidateVersionId, position, next }: {
  endpoint: string; csrf: string; candidateVersionId: string; position: 'support' | 'oppose'; next: string;
}) {
  const { submit, busy, error } = useBrowserOperation(csrf);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void submit(endpoint, { candidateVersionId, position, title: values.get('title'), bodyMarkdown: values.get('body'), evidence: [] }, () => {
      window.location.assign(next);
    });
  }
  return <form className="record-command" onSubmit={save}>
    <label>Argument title<input name="title" maxLength={240} required /></label>
    <label>Your argument<textarea name="body" rows={8} maxLength={262144} required /></label>
    {error && <p role="alert">{error}</p>}
    <button className="primary-action" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post argument'}</button>
  </form>;
}
