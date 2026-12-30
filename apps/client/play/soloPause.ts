import { effect, signal } from '@preact/signals';
import { page, snap } from '../state';
import { send } from '../net';
import { pauseRequest } from './pauseRequest';

/** Leave time for the room to answer before asking again. */
const retryMs = 600;

/** Hold a solo wave while a menu covers it or the tab is in the background. */
export function setupSoloPause() {
  const hidden = signal(document.hidden);
  document.addEventListener('visibilitychange', () => {
    hidden.value = document.hidden;
  });
  let asked: boolean | undefined;
  let askedAt = 0;
  effect(() => {
    const next = pauseRequest(snap.value, hidden.value || page.value !== 'play');
    const now = performance.now();
    if (next === undefined) asked = undefined;
    else if (next !== asked || now - askedAt > retryMs) {
      asked = next;
      askedAt = now;
      send({ type: 'pause', paused: next });
    }
  });
}
