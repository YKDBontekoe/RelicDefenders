import { effect, signal } from '@preact/signals';
import type { Snapshot } from '../../../packages/sim/types';
import { page, snap } from '../state';
import { settings } from '../settings';
import { arrives, describeOpening, OpeningClock, type Opening } from './openingClock';

/** The opening that covers the controls. It clears on a skip while the camera still lands. */
export const opening = signal<Opening | undefined>(undefined);
/** The title has had its time and is fading out. */
export const titleOut = signal(false);
let clock: OpeningClock | undefined;

function begin(s: Snapshot) {
  const { missionOpening, reducedMotion, fixed } = settings.peek();
  if (!missionOpening) return drop();
  clock = new OpeningClock(reducedMotion || fixed);
  titleOut.value = false;
  opening.value = describeOpening(s);
}
function drop() {
  clock = undefined;
  opening.value = undefined;
}
/** Hand over the controls. Reports whether there was an opening to skip. */
export function skipOpening() {
  if (!opening.peek()) return false;
  opening.value = undefined;
  // Before the first picture there is nothing to land.
  if (!clock?.progress || clock.still) clock = undefined;
  else clock.rush();
  return true;
}
/** Progress of the camera sweep for the next frame. */
export const sweepProgress = () => (clock && !clock.still ? clock.progress : undefined);
/** Advance with the frames of the battlefield. Loading does not count. */
export function openingFrame(now: number) {
  if (!clock) return;
  clock.step(now);
  titleOut.value = !clock.titled;
  if (clock.done) drop();
}

/** Play the opening whenever a party reaches a new battlefield. Nothing about it leaves this device. */
export function setupOpening() {
  let past: Snapshot | undefined;
  effect(() => {
    const s = snap.value,
      old = past;
    past = s;
    if (!s || page.value !== 'play') return drop();
    if (s !== old && arrives(old, s)) begin(s);
    // A teammate can start the wave before the sweep has landed.
    else if (s.phase !== 'prep') skipOpening();
  });
}
