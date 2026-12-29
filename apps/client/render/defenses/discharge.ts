import { WeaponId } from '../../../../packages/content/ids';
import { weapons } from '../../../../packages/content';
import { impactOf } from '../../../../packages/content/impact';
import type { Player, Snapshot } from '../../../../packages/sim/types';
import type { View } from '../core/api';
import { clamp, max, min, sin, PI } from '../core/sculpt';

type Mission = Extract<View, { mode: 'mission' }>;
type Pulse = Pick<Mission, 'firing' | 'fireSequence' | 'fireAlt' | 'fireCharge' | 'fireInterval' | 'aiming'>;
const impulse = [
  0.77, 1.56, 1.69, 0.458, 1.344, 0.423, 0.822, 0.378, 0.321, 0.562, 0.226, 0.483, 0.717, 0.369, 1.059,
];

// A raised shield is not proof of a parry. Match the actual interruption
// to this hero's guard on the same server tick, even in a crowded fight.
function parryAge(s: Snapshot, owner: string) {
  const guard = s.effects.findLast((e) => e.kind === 'shield' && e.owner === owner);
  if (!guard || s.tick < guard.start || s.tick - guard.start > 3) return 1;
  const caught = s.effects.some((e) => {
    if (e.kind !== 'spark' || e.owner !== owner || e.start !== guard.start) return false;
    const hit = impactOf(e);
    return hit?.weapon === WeaponId.SwordAndShield && hit.interrupt;
  });
  return caught ? (s.tick - guard.start) / 30 : 1;
}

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
  combo = 0;
  carry = 0;
  rotor = 0;
  ready = 0;
  guard = 0;
  blocking = false;
  private hero = '';
  private primary = -Infinity;
  private phase = 1;
  private battle = false;
  private deflection = 1;
  private ack = 0;
  private latest = -1;
  private predicted = -1;
  private pressed = false;
  private anonymous = false;
  private cooldown = 0;
  sample(p: Player, s: Snapshot, dt: number, pulse?: Pulse) {
    const h = p.deck[p.active],
      id = h?.weapons[h.weapon] ?? -1;
    this.fresh = false;
    // A rejoin resets the input sequence while the same camera and
    // local hero can survive the gap between snapshots.
    const reset = !p.connected || p.ack < this.ack;
    this.ack = p.ack;
    if (reset) {
      this.predicted = -1;
      this.battle = false;
    }
    if (this.weapon !== id || this.hero !== h?.id || reset) {
      this.age = 2;
      this.phase = 1;
      // The chain belongs to the hero. A blade swap changes the grip
      // immediately, but the next primary can still be the finisher.
      if (this.hero !== h?.id || reset || !weapons[id]?.melee) {
        this.primary = -Infinity;
        this.combo = 0;
      }
      this.carry = this.rotor = this.ready = this.guard = 0;
      this.blocking = false;
      this.deflection = 1;
      this.hero = h?.id ?? '';
      this.interval = 0;
      this.alt = false;
      this.charge = 0;
      // Equipping a weapon imposes its own delay even before shot one.
      this.cooldown = this.weapon < 0 ? 0 : (h?.fire ?? 0);
      this.pressed = false;
      this.anonymous = false;
      this.number = 0;
      this.weapon = id;
    }
    const shot = p.lastShot;
    const known = shot && shot.weapon === id && shot.tick > this.latest;
    if (shot) this.latest = max(this.latest, shot.tick);
    if (!p.connected) return;
    if (id === WeaponId.Minigun && this.age < 0.36) {
      // Integrate the shaft instead of starting the barrels over for each
      // bullet. Coast to a stop after the last round, even during reload.
      const coast = (t: number) => t - max(0, t - 0.115) ** 2 / 0.49;
      this.rotor = (this.rotor + 15 * (coast(min(0.36, this.age + dt)) - coast(this.age))) % (2 * PI);
    }
    this.age += dt;
    // Keep a stock shouldered between rounds and a channelled staff
    // extended between pulses. Let both settle smoothly after release.
    const lifting = pulse?.aiming || (h?.draw && !h.block) || this.age < 0.194;
    this.ready = clamp(this.ready + dt * (lifting ? 13 : -4.85));
    const blocking = id === WeaponId.SwordAndShield && h.block;
    this.deflection = blocking && !this.blocking ? parryAge(s, p.id) : this.deflection + dt;
    // Finish the raise even if the guard only lasted one snapshot.
    // A genuine new attack can take over at any point in the recovery.
    this.blocking = blocking || (this.blocking && this.guard < 1);
    this.guard = clamp(this.guard + dt * (this.blocking ? 13 : -8));
    if (this.blocking && this.guard === 1) {
      this.phase = 1;
      this.age = 2;
    } else if (!this.blocking) this.phase = min(1, this.phase + dt / this.duration);
    // Keep the first cut on the far side long enough to take the return
    // stroke from there. A single tap settles back into the usual guard.
    if (this.phase > 0.18)
      this.carry = this.combo === 1 && !this.alt ? clamp(1 - (this.age - this.interval) / 0.34) : 0;
    const battle = s.phase === 'combat' || s.phase === 'fortress';
    const closing = this.battle && !battle;
    this.battle = battle;
    const seq = pulse?.fireSequence;
    const pressing = !!pulse?.firing && (seq != null ? seq > this.predicted : !this.pressed);
    this.pressed = !!pulse?.firing;
    const previous = this.cooldown;
    this.cooldown = h?.fire ?? 0;
    if (!h || (p.state !== 'alive' && p.state !== 'down')) {
      this.age = 2;
      this.phase = 1;
      this.primary = -Infinity;
      this.combo = this.carry = this.ready = this.guard = 0;
      return;
    }
    if (known) {
      const duplicate = shot.seq <= this.predicted || (this.anonymous && this.age < 0.121);
      this.anonymous = false;
      // An acknowledgement for a prior attack must not retime a newer one.
      if (shot.seq >= this.predicted) this.interval = shot.interval / 30;
      if (!duplicate && (battle || closing) && s.tick - shot.tick <= 3 && !h.block)
        this.begin(shot.alt, shot.charge, shot.tick);
      else if (duplicate && shot.seq === this.predicted && !shot.alt && weapons[id]?.melee)
        this.primary = shot.tick;
    }
    // The final enemy can die on the snapshot that starts preparation.
    // Finish that cut, but never start a local attack outside combat.
    if (!battle) return;
    if (pressing && !h.reload && !h.block) {
      if (seq != null) this.predicted = seq;
      if ((seq != null && shot?.seq === seq) || (seq == null && known)) return;
      this.anonymous = seq == null;
      this.interval = (pulse?.fireInterval ?? weapons[id]?.interval ?? 6) / 30;
      this.begin(!!pulse?.fireAlt, pulse?.fireCharge ?? 0, s.tick);
    } else if (!shot && h.fire > previous && (!pulse || this.age > 0.124)) {
      // Legacy and hand-authored preview snapshots carry just the cooldown.
      this.interval = h.fire / 30;
      this.begin(false, 0, s.tick);
    }
  }
  private begin(alt: boolean, charge: number, tick: number) {
    this.blocking = false;
    if (weapons[this.weapon]?.melee && !alt) {
      // Mirror the 38-tick chain window in sim/weapons for choreography
      // only. Neither contacts nor the number of victims advance a pose.
      this.combo = tick - this.primary <= 38 ? (this.combo % 3) + 1 : 1;
      this.primary = tick;
    }
    this.number++;
    this.fresh = true;
    this.alt = alt;
    this.charge = charge;
    this.age = 0;
    this.phase = 0;
  }
  private get duration() {
    const spec = weapons[this.weapon];
    return spec?.melee
      ? clamp(0.94 * this.interval, 0.067, this.alt ? 0.664 : 0.568)
      : this.weapon === WeaponId.Staff
        ? 0.289
        : 0.232;
  }
  get progress() {
    // A correction to the firing interval changes the remaining rate
    // without jumping the hands back to an earlier part of the swing.
    if (this.phase >= 1) return 0;
    const t = max(0.015, this.phase);
    // Put more of a heavy swing into the opening frames so the blade
    // crosses the target while the confirmed contact is still visible.
    return weapons[this.weapon]?.melee && this.weapon !== WeaponId.DualDaggers
      ? t + 0.61 * t * (1 - t) ** 3
      : t;
  }
  get kick() {
    if (this.age >= 0.26) return 0;
    const id = this.weapon;
    const k = clamp(this.age / min(0.247, max(0.103, this.interval * 0.86)));
    const drive = sin(PI * (0.13 + 0.87 * k ** 0.571)) * (1 - k);
    return (
      (impulse[id] ?? 0.571) *
      drive *
      (this.alt && id === WeaponId.AssaultRifle ? 1 + 0.014 * this.charge : 1)
    );
  }
  get parry() {
    if (!this.guard || this.deflection >= 0.3) return 0;
    const t = this.deflection / 0.3;
    return this.guard * sin(PI * t * (2 - t));
  }
  /** Cosmetic changes to follow distance and lens share a short,
   * damped impulse with the weapon's shoulder joint. */
  get cameraKick() {
    if (weapons[this.weapon]?.melee) {
      const k = this.progress;
      return k > 0.08 && k < 0.59
        ? (impulse[this.weapon] ?? 0.4) * sin(((k - 0.08) * PI) / 0.51) * (1 - this.guard)
        : 0;
    }
    return this.kick;
  }
}
