import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { SetupEditing, SetupState } from '../../../founding/src/model.ts';
import { getDraftData } from './useDraftResource.ts';

const checkInterval = 60_000;
const activityEvents = ['input', 'keydown', 'pointerdown', 'wheel'] as const;

export function useSetupActivity(endpoint: string, setSaved: Dispatch<SetStateAction<SetupEditing>>) {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let checked = performance.now();
    const controller = new AbortController();
    let pending = false;

    async function check(event: Event) {
      if (!event.isTrusted || document.visibilityState !== 'visible' || pending || performance.now() - checked < checkInterval) return;
      pending = true;
      checked = performance.now();
      try {
        const state = await getDraftData<SetupState>(endpoint, controller.signal);
        if (controller.signal.aborted) return;
        if (state.state === 'editing') {
          setSaved(current => current.csrfToken === state.csrfToken ? current : { ...current, csrfToken: state.csrfToken });
        }
        setExpired(state.state === 'sign_in');
      } catch {
        // Wait for the next interaction. A network error does not establish expiry.
      } finally {
        pending = false;
      }
    }

    for (const event of activityEvents) window.addEventListener(event, check, { passive: true });
    return () => {
      controller.abort();
      for (const event of activityEvents) window.removeEventListener(event, check);
    };
  }, [endpoint, setSaved]);

  return expired;
}
