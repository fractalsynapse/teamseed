import { useRef, useState } from 'react';

export function useBrowserOperation(csrf: string) {
  const keys = useRef(new Map<string, string>());
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failureStatus, setFailureStatus] = useState<number>();
  const [failureDetails, setFailureDetails] = useState<Record<string, unknown>>();

  async function submit<Result>(endpoint: string, values: object | undefined, consume: (value: Result) => void, method = 'POST') {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setFailureStatus(undefined);
    setFailureDetails(undefined);
    const body = values ? JSON.stringify(values) : undefined;
    const intent = JSON.stringify([method, endpoint, body ?? null]);
    const key = keys.current.get(intent) ?? crypto.randomUUID();
    keys.current.set(intent, key);
    try {
      const response = await fetch(endpoint, {
        method, body, headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, 'X-CSRF-Token': csrf },
      });
      const result = await response.json();
      if (!response.ok) {
        setFailureStatus(response.status);
        setFailureDetails(result.details);
        throw new Error(result.message ?? 'The change could not be saved.');
      }
      consume(result as Result);
      keys.current.delete(intent);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The change could not be saved. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { submit, busy, error, failureStatus, failureDetails };
}
