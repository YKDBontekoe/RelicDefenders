import { effect, signal } from '@preact/signals';
import type { Snapshot } from '../../../packages/sim/types';
import { localPlayer, page, snap } from '../store';
import { describeRise, newRise, type LevelUp } from './rises';

/** The player's own level gain, while its banner shows. */
export const levelUp = signal<LevelUp | undefined>(undefined);
const shownMs = 4600;

/** Show the banner on the play screen, after a named core has had its own moment. */
export function setupLevelUps() {
  let past: Snapshot | undefined;
  let waiting: LevelUp | undefined;
  let timer = 0;
  const clear = () => {
    window.clearTimeout(timer);
    waiting = undefined;
    levelUp.value = undefined;
  };
  effect(() => {
    const s = snap.value,
      old = past,
      playing = page.value === 'play';
    past = s;
    if (!s || old?.config.runId !== s.config.runId) return clear();
    const p = localPlayer(s);
    const rise = p && newRise(old, s, p.id);
    if (rise) waiting = describeRise(p, rise);
    if (!waiting || !playing || s.relic) return;
    levelUp.value = waiting;
    waiting = undefined;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (levelUp.value = undefined), shownMs);
  });
}
