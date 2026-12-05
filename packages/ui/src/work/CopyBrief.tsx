import { useState } from 'react';

export function CopyBrief({ brief }: { brief: string }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(brief);
      setStatus('Brief copied.');
    } catch {
      setStatus('Select and copy the brief from the field.');
    }
  }
  return <div className="record-command">
    <label>Brief for the agent<textarea readOnly value={brief} rows={7} /></label>
    <button type="button" className="secondary-action" onClick={() => void copy()}>Copy brief</button>
    {status && <p role="status">{status}</p>}
  </div>;
}
