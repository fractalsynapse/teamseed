import { useState } from 'react';

export function CopyCitation({ citation }: { citation: string }) {
  return <CopyText text={citation} label="Copy citation" confirmation="Citation copied." className="copy-citation" />;
}

export function CopyText({ text, label, confirmation, className }: { text: string; label: string; confirmation: string; className?: string }) {
  const [status, setStatus] = useState('');
  return <div className={className}>
    <button type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setStatus(confirmation);
      } catch { setStatus(text); }
    }}>{label}</button>
    <span role="status">{status}</span>
  </div>;
}
