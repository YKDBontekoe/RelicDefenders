import { effect, signal } from '@preact/signals';
import type { PrivateState } from '../../../packages/sim/types';
import { page, pocket, snap } from '../store';
import { newSignature, type SignatureDrop } from './bossDrops';
import { levelUp } from './levelUps';

/** A boss item that just landed for this player, while its banner shows. */
export const signatureDrop = signal<SignatureDrop | undefined>(undefined);
const shownMs = 6500;

/** Show the banner on the play screen, after a named core and a level gain have had their own. */
export function setupSignatures() {
  let past: PrivateState | undefined;
  let run: string | undefined;
  let waiting: SignatureDrop | undefined;
  let timer = 0;
  effect(() => {
    const s = snap.value,
      now = pocket.value,
      busy = levelUp.value,
      old = past,
      playing = page.value === 'play';
    const same = !!s && s.config.runId === run;
    run = s?.config.runId;
    past = now;
    if (!same) {
      window.clearTimeout(timer);
      waiting = undefined;
      signatureDrop.value = undefined;
      return;
    }
    waiting = newSignature(old, now) ?? waiting;
    if (!waiting || !playing || s.relic || busy) return;
    signatureDrop.value = waiting;
    waiting = undefined;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (signatureDrop.value = undefined), shownMs);
  });
}
