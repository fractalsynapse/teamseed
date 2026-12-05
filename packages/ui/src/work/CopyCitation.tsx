import { useState } from 'react';

export function CopyCitation({ citation }: { citation: string }) {
  const [status, setStatus] = useState('');
  return <div className="copy-citation">
    <button type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(citation);
        setStatus('Citation copied.');
      } catch { setStatus(citation); }
    }}>Copy citation</button>
    <span role="status">{status}</span>
  </div>;
}
