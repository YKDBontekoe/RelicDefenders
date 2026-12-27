import { weapons } from '../../../packages/content';
import type { Player, Snapshot } from '../../../packages/sim/types';
import type { View } from './api';
import { clamp, max, min, sin, PI } from './sculpt';

type Mission = Extract<View, { mode: 'mission' }>;
type Pulse = Pick<Mission, 'firing' | 'fireSequence' | 'fireAlt' | 'fireCharge'>;
const impulse = [
  0.77, 1.56, 1.69, 0.458, 1.344, 0.423, 0.822, 0.378, 0.321, 0.562, 0.226, 0.483, 0.717, 0.369, 1.059,
];

/** One gesture per discharge. A burst, all the pellets in a shell and every
 * pierced target share one local input sequence. Server confirmations update
 * the cadence without restarting the release on a later display frame. */
export class Discharge {
  weapon = -1;
  age = 2;
  interval = 0;
  number = 0;
  alt = false;
  charge = 0;
  fresh = false;
  private latest = -1;
  private predicted = -1;
  private pressed = false;
  private anonymous = false;
  private cooldown = 0;
  sample(p: Player, s: Snapshot, dt: number, pulse?: Pulse) {
    const h = p.deck[p.active],
      id = h?.weapons[h.weapon] ?? -1;
    this.fresh = false;
    if (this.weapon !== id) {
      this.age = 2;
      this.cooldown = 0;
      this.pressed = false;
      this.anonymous = false;
      this.number = 0;
      this.weapon = id;
    }
    this.age += dt;
    const battle = s.phase === 'combat' || s.phase === 'fortress';
    const shot = p.lastShot;
    const known = shot && shot.weapon === id && shot.tick > this.latest;
    const seq = pulse?.fireSequence;
    const pressing = !!pulse?.firing && (seq != null ? seq > this.predicted : !this.pressed);
    this.pressed = !!pulse?.firing;
    const previous = this.cooldown;
    this.cooldown = h?.fire ?? 0;
    if (!battle || !h || (p.state !== 'alive' && p.state !== 'down')) {
      if (shot) this.latest = shot.tick;
      this.age = 2;
      return;
    }
    if (known) {
      this.latest = shot.tick;
      this.interval = shot.interval / 30;
      const duplicate = shot.seq <= this.predicted || (this.anonymous && this.age < 0.121);
      this.anonymous = false;
      if (!duplicate && s.tick - shot.tick <= 3) {
        this.begin(shot.alt, shot.charge);
      }
    }
    if (pressing && !h.reload && !h.block) {
      if (seq != null) this.predicted = seq;
      if ((seq != null && shot?.seq === seq) || (seq == null && known)) return;
      this.anonymous = seq == null;
      this.interval = (weapons[id]?.interval ?? 6) / 30;
      this.begin(!!pulse?.fireAlt, pulse?.fireCharge ?? 0);
    } else if (!shot && h.fire > previous && (!pulse || this.age > 0.124)) {
      // Legacy and hand-authored preview snapshots carry just the cooldown.
      this.interval = h.fire / 30;
      this.begin(false, 0);
    }
  }
  private begin(alt: boolean, charge: number) {
    this.number++;
    this.fresh = true;
    this.alt = alt;
    this.charge = charge;
    this.age = 0;
  }
  get progress() {
    const spec = weapons[this.weapon];
    const duration = spec?.melee
      ? clamp(this.interval || spec.interval / 30, 0.166, 0.511)
      : this.weapon === 7
        ? 0.289
        : 0.232;
    return this.age < duration ? clamp(this.age / duration, 0.015, 1) : 0;
  }
  get kick() {
    if (this.age >= 0.26) return 0;
    const id = this.weapon;
    const k = clamp(this.age / min(0.247, max(0.103, this.interval * 0.86)));
    const drive = sin(PI * (0.13 + 0.87 * k ** 0.571)) * (1 - k);
    return (impulse[id] ?? 0.571) * drive * (this.alt && id === 0 ? 1 + 0.014 * this.charge : 1);
  }
  /** Cosmetic changes to follow distance and lens share a short,
   * damped impulse with the weapon's shoulder joint. */
  get cameraKick() {
    if (weapons[this.weapon]?.melee) {
      const k = this.progress;
      return k > 0.08 && k < 0.59 ? (impulse[this.weapon] ?? 0.4) * sin(((k - 0.08) * PI) / 0.51) : 0;
    }
    return this.kick;
  }
}
