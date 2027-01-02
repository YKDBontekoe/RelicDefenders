import { battlefield, difficultyName, modes } from '../../../packages/content';
import type { Snapshot } from '../../../packages/sim/types';

/** A reload or a late join lands in a mission that is already under way. Ticks run at 30 per second. */
const freshTicks = 300;

/** Did this snapshot bring the party to a battlefield it has not seen yet? */
export function arrives(old: Snapshot | undefined, s: Snapshot) {
  if (s.phase !== 'prep' || s.frontier) return false;
  if (old?.config.runId === s.config.runId) return old.map !== s.map;
  return s.wave === 1 && s.tick < freshTicks;
}

export interface Opening {
  key: string;
  region: string;
  activity: string;
  detail: string;
}
export function describeOpening(s: Snapshot): Opening {
  const mode = s.activity ?? s.config.mode;
  const { name, gates } = battlefield(s.map, mode);
  return {
    key: s.config.runId + '/' + s.map,
    region: name,
    activity: modes[mode].name + ' · ' + difficultyName(s.config.difficulty),
    detail: gates + ' gates · ' + (s.waves ? s.waves + ' waves' : 'Endless waves'),
  };
}

const sweepMs = 4600,
  stillMs = 2400,
  // Leave the last part of the glide, or a moment of stillness, without the title.
  titleShare = 0.66,
  rushMs = 380,
  // A stalled frame should not swallow the whole opening.
  longestFrame = 500;

/** Time of one opening. It starts with the first frame of the battlefield, not with the loading. */
export class OpeningClock {
  private elapsed = 0;
  private rate = 1;
  private last?: number;
  private readonly length: number;
  constructor(readonly still: boolean) {
    this.length = still ? stillMs : sweepMs;
  }
  get progress() {
    return Math.min(1, this.elapsed / this.length);
  }
  get titled() {
    return this.progress < titleShare;
  }
  get done() {
    return this.elapsed >= this.length;
  }
  /** Return the controls at once and land the camera quickly. */
  rush() {
    this.rate = Math.max(1, (this.length - this.elapsed) / rushMs);
  }
  step(now: number) {
    if (this.last !== undefined) this.elapsed += Math.min(now - this.last, longestFrame) * this.rate;
    this.last = now;
  }
}
