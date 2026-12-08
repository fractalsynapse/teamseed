import { useState, type FormEvent } from 'react';
import type { NoticePreferences as Preferences } from '../../../workspace/src/notices.ts';
import { useBrowserOperation } from './useBrowserOperation.ts';
import { noticeOptions, noticeRefreshEvent } from './notice-labels.ts';

export function NoticePreferences({ endpoint, csrf, initial }: { endpoint: string; csrf: string; initial: Preferences }) {
  const [enabled, setEnabled] = useState(initial.enabledTopics);
  const [saved, setSaved] = useState(false);
  const { submit, busy, error } = useBrowserOperation(csrf);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    void submit<Preferences>(endpoint, { enabledTopics: enabled }, (result) => {
      setEnabled(result.enabledTopics);
      setSaved(true);
      window.dispatchEvent(new Event(noticeRefreshEvent));
    }, 'PUT');
  }

  return <form className="notice-preference-form" onSubmit={save}>
    <fieldset disabled={busy}><legend className="notice-topic-legend">Notice topics</legend>
      {noticeOptions.map(([topic, label]) => <label className="check-option" key={topic}>
        <input type="checkbox" checked={enabled.includes(topic)} onChange={(event) => {
          setEnabled(event.target.checked ? [...enabled, topic] : enabled.filter((value) => value !== topic));
          setSaved(false);
        }} />{label}
      </label>)}
    </fieldset>
    <div className="command-actions">
      <button type="submit" className="secondary-action editorial-button" disabled={busy}>Save preferences</button>
      {saved && <span role="status">Preferences saved.</span>}
    </div>
    {error && <p role="alert">{error}</p>}
  </form>;
}
