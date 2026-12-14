import { useEffect } from 'react';
import { useBrowserOperation } from '../work/useBrowserOperation.ts';

export function BackupActions({ endpoint, csrf, root, pending, disabled, label }: {
  endpoint: string; csrf: string; root: string; pending: boolean; disabled: boolean; label: string;
}) {
  const { submit, error, busy } = useBrowserOperation(csrf);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => window.location.reload(), 1800);
    return () => window.clearTimeout(timer);
  }, [pending]);
  return <div>
    {error && <p role="alert">{error}</p>}
    <button type="button" className="secondary-action editorial-button" disabled={disabled || busy || pending}
      onClick={() => submit<{ backupId: string }>(endpoint, {}, ({ backupId }) =>
        window.location.assign(root + '?' + new URLSearchParams({ backup: backupId })))}>
      {label}
    </button>
  </div>;
}
