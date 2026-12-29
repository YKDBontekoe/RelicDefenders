import type { View } from './api';
import { clamp, max, sin } from './sculpt';

const ease = (u: number) => {
  const x = clamp(u);
  return x * x * (3 - 2 * x);
};

/** A creature notices something, holds attention and returns to a neutral pose. */
function beat(t: number, rise: number, hold: number, fall: number) {
  return ease(t / rise) * (1 - ease((t - rise - hold) / fall));
}

export interface Gesture {
  still: boolean;
  /** Narrower display cases require more vertical resting positions. */
  inset: number;
  nod: number;
  lean: number;
  turn: number;
  /** Head yaw, pitch and eye offset are in the actor's local space. */
  look: number;
  dip: number;
  glance: number;
  lift: number;
  /** A delayed response from the companion to the hero looking down. */
  answer: number;
}

/** All clips are sampled by the menu camera, never by the gameplay rig. */
export class Showcase {
  private scene = '';
  private subject = -1;
  private choice = -1;
  private elapsed = 0;
  private replay = 0;
  get replayAge() {
    return this.replay && !this.still ? this.elapsed : undefined;
  }
  private close = 0;
  private still = false;
  private weights = [0, 0, 0, 0];
  get portrait() {
    return ease(this.close);
  }
  get entrance() {
    return this.still ? 0 : 1 - ease(this.elapsed / 0.61);
  }
  get greeting() {
    return this.still ? 0 : beat(this.elapsed - 0.09, 0.25, 0.06, 0.47);
  }
  weight(slot: number) {
    return this.weights[slot] ?? 0;
  }

  update(view: View, dt: number) {
    const same = view.mode === this.scene;
    this.scene = view.mode;
    const target = Number(view.mode === 'hero' && !!view.closeup);
    this.still = !!view.reducedMotion;
    if (!same || this.still) this.close = target;
    else this.close += clamp(target - this.close, -dt / 0.4, dt / 0.4);
    const replay = view.mode === 'inspect' && view.kind === 'defense' ? (view.replay ?? 0) : 0;
    if (this.replay !== replay) this.elapsed = 0;
    this.replay = replay;
    if (view.mode === 'mission' || view.mode === 'world') return;
    const slot = view.mode === 'camp' ? (view.selected ?? -1) : -1;
    const actor =
      view.mode === 'hero'
        ? view.hero.classId
        : view.mode === 'inspect'
          ? view.id
          : view.mode === 'camp'
            ? (view.heroes[slot]?.classId ?? -1)
            : -1;
    if (!same || actor !== this.subject || slot !== this.choice) this.elapsed = 0;
    this.subject = actor;
    this.choice = slot;
    this.elapsed = this.still ? 8 : this.elapsed + dt;
    if (view.mode === 'camp') {
      const amount = this.still || !same ? 1 : 1 - Math.exp(-dt * 12);
      for (let i = 0; i < 4; i++) this.weights[i] += (Number(i === slot) - this.weights[i]) * amount;
    }
  }

  gesture(id: number, time: number, companionSide = 0, attention = 1, inset = 0): Gesture {
    // Glances precede the head and the companion's response. Shift the cycle
    // per class so even a full party doesn't move in unison.
    const t = (time + id * 1.173) % 12.8;
    const f = this.still ? 0 : 1;
    const full = f * (1 - this.portrait);
    const side = companionSide || (id % 2 === 0 ? -1 : 1);
    const pet = companionSide !== 0;
    const glance = beat(t - 4.14, 0.12, 1.58, 0.19) * full;
    const look = beat(t - 4.26, 0.42, 0.97, 0.64) * full;
    const settle = beat(t - 4.33, 0.64, 0.62, 0.84) * full;
    const nod = this.greeting * attention * (1 - this.portrait);
    const lift = max(nod * 0.49, beat(t - 8.67, 0.63, 0.32, 0.92) * full);
    // The full-body preview uses a deeper change in balance than a close-up.
    return {
      still: this.still,
      inset,
      nod,
      lean: (0.031 * settle + 0.016 * nod) * side,
      turn: -side * (0.104 * settle + 0.031 * lift),
      look: -side * (pet ? 0.39 : 0.29) * look,
      dip: (pet ? 0.394 : -0.084) * look + (id === 2 ? 0.129 : id === 1 ? 0.074 : -0.042) * lift,
      glance:
        -side * glance + f * 0.44 * (beat(t - 1.6, 0.086, 0.44, 0.1) - beat(t - 10.63, 0.13, 0.67, 0.15)),
      lift,
      answer: pet ? full * beat(t - 4.67, 0.281, 0.917, 0.51) * (0.927 + 0.073 * sin(11 * t)) : 0,
    };
  }
}
