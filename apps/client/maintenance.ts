import { isRelease } from './validate';
import { signal } from '@preact/signals';
import { busy, party, working } from './store';

declare const __BUILD__: string;

export type ReleaseState = {
  build?: string;
  protocol: number;
  content: string;
  maintenance?: 'open' | 'draining' | 'validating';
  healthy?: boolean;
};

export const updateMessage = signal('');
let deadline: number | undefined;
let updating = false;
let manual = false;
export function countdown(seconds?: number) {
  deadline = seconds === undefined ? undefined : performance.now() + seconds * 1000;
  display();
}
function display() {
  const seat = party.peek()?.maintenance;
  if (manual) updateMessage.value = 'Update available · Refresh this page to continue.';
  else if (seat && deadline !== undefined) {
    const left = Math.ceil((deadline - performance.now()) / 1000);
    updateMessage.value =
      left > 0
        ? 'Game update · Party closes in ' + left + 's · Vault changes paused'
        : 'Game update · Waiting for saves before closing the party…';
  } else if (seat)
    updateMessage.value = 'Game update · Finish this mission normally. New missions are paused.';
  else
    updateMessage.value = updating
      ? 'Game update · Waiting for the server. This page will refresh automatically.'
      : '';
}

// One poll in flight per tab. A successful response for the same build after
// a drain means cancellation or rollback. Leave the authenticated page intact.
export function watchRelease<T extends ReleaseState>() {
  let start!: (service: T) => void;
  const started = new Promise<T>((resolve) => {
    start = resolve;
  });
  let current = __BUILD__;
  let failures = 0;
  let received = false;
  function observe(next: T) {
    received = true;
    if (!current && next.build) current = next.build;
    updating = next.maintenance === 'draining' || next.maintenance === 'validating';
    if (next.maintenance !== 'validating') start(next);
    if (
      next.healthy &&
      next.maintenance === 'open' &&
      current &&
      next.build &&
      next.build !== current &&
      /^[a-f0-9]{40}$/.test(next.build) &&
      Number.isInteger(next.protocol) &&
      next.content &&
      !busy.peek() &&
      !working.peek()
    ) {
      // A stale HTML cache must not cause repeated reloads. A new protocol
      // also needs fresh code, never a socket using the old wire contract.
      try {
        const key = 'rd.reload';
        if (sessionStorage.getItem(key) !== next.build) {
          sessionStorage.setItem(key, next.build);
          location.reload();
          return;
        }
      } catch {
        // Storage disabled. Offer a manual refresh instead of risking a loop.
      }
      manual = true;
    } else manual = false;
    display();
  }
  async function poll() {
    try {
      const response = await fetch('/api/release', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw Error();
      const next = await response.json();
      if (!isRelease(next)) throw Error();
      observe(next);
      failures = 0;
    } catch {
      if (!received) updating = true;
      failures = Math.min(4, failures + 1);
    }
    schedule();
  }
  function schedule() {
    const delay = failures ? Math.min(30, 2 ** failures) : updating || party.peek()?.maintenance ? 4 : 15;
    window.setTimeout(() => void poll(), (delay + Math.random() * 2) * 1000);
  }
  window.setInterval(display, 1000);
  void poll();
  return started;
}
