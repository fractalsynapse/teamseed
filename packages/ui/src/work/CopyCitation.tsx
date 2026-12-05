import { useState } from 'react';

export function CopyCitation({ citation, includeSection = false }: { citation: string; includeSection?: boolean }) {
  return <CopyText text={citation} label="Copy citation" confirmation="Citation copied." className="copy-citation" includeSection={includeSection} />;
}

export function CopyText({ text, label, confirmation, className, includeSection }: {
  text: string; label: string; confirmation: string; className?: string; includeSection?: boolean;
}) {
  const [status, setStatus] = useState('');
  return <div className={className}>
    <button type="button" onClick={async () => {
      const value = includeSection ? new URL(text + window.location.hash, window.location.origin).href : text;
      try {
        await navigator.clipboard.writeText(value);
        setStatus(confirmation);
      } catch { setStatus(value); }
    }}>{label}</button>
    <span role="status">{status}</span>
  </div>;
}
