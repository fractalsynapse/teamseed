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
    <label><span className="agent-brief-title">Brief for the agent</span><textarea className="agent-brief-text" readOnly value={brief} rows={7} /></label>
    <p>Paste the brief into the connected MCP client.</p>
    <button type="button" className="primary-action" onClick={() => void copy()}>Copy brief</button>
    {status && <p role="status">{status}</p>}
  </div>;
}
