import { WeaponId } from '../../../packages/content/ids';
import { weapons } from '../../../packages/content';
import { clamp } from '../../../packages/sim/move';
import type { Input, Player, PrivateState, Snapshot } from '../../../packages/sim/types';

export type Shot = Omit<NonNullable<Player['lastShot']>, 'tick'>;
export type Trigger = (Shot & { kind: 'shot' }) | { kind: 'draw' | 'guard' | 'detonate'; weapon: number };

interface Chamber {
  draw: number;
  fire: number;
  reload: number;
  block: boolean;
  ammo: number;
  capacity: number;
  remote: boolean;
}

function delay(weapon: number, alt: boolean, p: Player, speed: number) {
  const prior = p.lastShot;
  if (prior?.weapon === weapon && prior.alt === alt) return prior.interval;
  const w = weapons[weapon];
  let ticks = w.interval;
  if (w.melee && alt) ticks *= 1.8;
  if (weapon === WeaponId.AssaultRifle && alt) ticks = 7;
  if (weapon === WeaponId.Minigun && alt) ticks = 1.5;
  if (weapon === WeaponId.Bow && !alt) ticks = 4;
  if (weapon === WeaponId.Staff && alt) ticks = 3;
  if (weapon === WeaponId.Wand && alt) ticks = 32;
  const rate = clamp(1 + speed / 100, 0.2, 6);
  return Math.max(1, Math.round(ticks / rate / (p.buffs.includes('Overclock') ? 1.45 : 1)));
}

// Project only local trigger timing onto a throwaway copy of the active chamber.
// A hit, critical or kill always needs a separate confirmed world effect.
function advance(
  chamber: Chamber,
  frame: Input,
  p: Player,
  weapon: number,
  speed: number,
): Trigger | undefined {
  const w = weapons[weapon];
  const alt = !!frame.alt;
  if (chamber.fire > 0) chamber.fire--;
  if (chamber.reload > 0 && --chamber.reload === 0) chamber.ammo = chamber.capacity;
  if (frame.reload && !chamber.reload && chamber.ammo < chamber.capacity && w.ammo) {
    chamber.reload = w.reload;
    chamber.draw = 0;
  }
  if (weapon === WeaponId.GrenadeLauncher && alt) {
    const pressed = !chamber.remote;
    chamber.remote = true;
    if (pressed) return { kind: 'detonate', weapon };
    return;
  }
  chamber.remote = false;
  if (chamber.reload) return;
  if (weapon === WeaponId.SwordAndShield && alt) {
    if (chamber.block) return;
    chamber.block = true;
    return { kind: 'guard', weapon };
  }
  if (chamber.block) {
    chamber.block = false;
    chamber.draw = 0;
  }
  if (chamber.fire > 0) return;
  const drawing =
    (weapon === WeaponId.Bow && !alt && frame.fire) || (weapon === WeaponId.AssaultRifle && alt);
  if (drawing && ++chamber.draw <= (weapon === WeaponId.Bow ? 22 : 14)) {
    if (chamber.draw === 1 && (!w.ammo || chamber.ammo > 0)) return { kind: 'draw', weapon };
    return;
  }
  if (!frame.fire && !alt && !chamber.draw) return;
  const charge = chamber.draw;
  chamber.draw = 0;
  if (w.ammo && chamber.ammo <= 0) {
    chamber.reload = w.reload;
    return;
  }
  const alternate = alt || (weapon === WeaponId.AssaultRifle && charge > 0);
  if (w.ammo) chamber.ammo = Math.max(0, chamber.ammo - (weapon === WeaponId.Minigun && alternate ? 2 : 1));
  chamber.fire = delay(weapon, alternate, p, speed);
  return { kind: 'shot', seq: frame.seq, weapon, alt: alternate, charge, interval: chamber.fire };
}

function predictTrigger(p: Player, queue: readonly Input[], speed = 0, remote = false): Trigger | undefined {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon];
  const chamber: Chamber = {
    draw: h.draw,
    fire: h.fire,
    reload: h.reload,
    block: h.block,
    ammo: h.ammo[h.weapon],
    capacity: h.capacity[h.weapon],
    remote,
  };
  let event: Trigger | undefined;
  for (const cmd of queue) event = advance(chamber, cmd, p, weapon, speed);
  return event;
}

/** The local launch occurs on the submitted command, even when muted. Rebase
 * unacknowledged commands on each authoritative chamber. Replaying a command
 * here never replays its audio. */
export class TriggerQueue {
  private frames: Input[] = [];
  private launches: Shot[] = [];
  private hero = '';
  private remote = false;
  clear() {
    this.frames.length = this.launches.length = 0;
    this.remote = false;
    this.hero = '';
  }
  submit(s: Snapshot, p: Player, input: Input, data?: PrivateState) {
    const h = p.deck[p.active];
    const key = h.id + '/' + h.weapon + '/' + h.weapons[h.weapon];
    if (
      !p.connected ||
      (p.state !== 'alive' && p.state !== 'down') ||
      (s.phase !== 'combat' && s.phase !== 'fortress') ||
      data?.talkingTo != null
    ) {
      this.clear();
      return;
    }
    if (key !== this.hero || (this.frames.at(-1)?.seq ?? -1) >= input.seq) {
      this.clear();
      this.hero = key;
    }
    while (this.frames.length && (this.frames[0].seq <= p.ack || this.frames.length >= 45)) {
      this.remote = !!this.frames.shift()?.alt;
    }
    if (s.phase === 'fortress' && input.interact && !(p.held & 16)) return;
    this.frames.push(input);
    const trigger = predictTrigger(p, this.frames, data?.stats.speed, this.remote);
    if (trigger?.kind === 'shot') {
      this.launches.push(trigger);
      if (this.launches.length > 45) this.launches.shift();
    }
    return trigger;
  }
  /** Match the exact input or a near neighbour if the server held a frame
   * while a packet was late. Each prediction can satisfy only one receipt. */
  consume(shot: Shot) {
    const tolerance = Math.min(2, Math.floor(shot.interval / 2));
    const i = this.launches.findIndex(
      (l) => l.seq === shot.seq && l.weapon === shot.weapon && l.alt === shot.alt,
    );
    const match =
      i >= 0
        ? i
        : this.launches.findIndex(
            (l) => l.weapon === shot.weapon && l.alt === shot.alt && Math.abs(l.seq - shot.seq) <= tolerance,
          );
    if (match < 0) return false;
    this.launches.splice(0, match + 1);
    return true;
  }
}
