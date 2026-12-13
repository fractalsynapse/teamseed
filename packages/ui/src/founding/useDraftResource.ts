import { useEffect, useState } from 'react';

export async function getDraftData<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(response.status === 503 ? 'The record is temporarily unavailable.' : 'This record is unavailable.');
  return response.json() as Promise<T>;
}

export function useDraftResource<T>(path?: string) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    getDraftData<T>(path, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ path, data });
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setState({ path, error: error.message });
    });
    return () => controller.abort();
  }, [path, attempt]);
  return { ...(state?.path === path ? state : undefined), retry: () => setAttempt(attempt + 1) };
}
