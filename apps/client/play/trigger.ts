import { WeaponId } from '../../../packages/content/ids';
import {
  weapons,
  drawTicks,
  weaponDelay,
  shotInterval,
  techniques,
  moveUses,
  ammoCost,
  reloadTicks,
} from '../../../packages/content';
import type { Input, Player, PrivateState, Snapshot } from '../../../packages/sim/types';

export type Shot = Omit<NonNullable<Player['lastShot']>, 'tick'>;
export type Trigger = (Shot & { kind: 'shot' }) | { kind: 'draw' | 'guard' | 'detonate'; weapon: number };

interface Chamber {
  draw: number;
  fire: number;
  reload: number;
  reloadBonus: number;
  block: boolean;
  ammo: number;
  capacity: number;
  remote: boolean;
}

function delay(weapon: number, alt: boolean, p: Player, speed: number) {
  const prior = p.lastShot;
  if (prior?.weapon === weapon && prior.alt === alt && !prior.technique) return prior.interval;
  return shotInterval(weaponDelay(weapon, alt, speed), p.buffKinds.includes('overclock'));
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
    chamber.reload = reloadTicks(weapon, chamber.reloadBonus);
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
  const drawing = drawTicks(weapon, !!frame.fire, alt);
  if (drawing && ++chamber.draw <= drawing) {
    if (chamber.draw === 1 && (!w.ammo || chamber.ammo > 0)) return { kind: 'draw', weapon };
    return;
  }
  if (!frame.fire && !alt && !chamber.draw) return;
  const charge = chamber.draw;
  chamber.draw = 0;
  if (w.ammo && chamber.ammo <= 0) {
    chamber.reload = reloadTicks(weapon, chamber.reloadBonus);
    return;
  }
  const alternate = alt || (weapon === WeaponId.AssaultRifle && charge > 0);
  if (w.ammo) chamber.ammo = Math.max(0, chamber.ammo - ammoCost(weapon, alternate));
  chamber.fire = delay(weapon, alternate, p, speed);
  return { kind: 'shot', seq: frame.seq, weapon, alt: alternate, charge, interval: chamber.fire };
}

function usesLeft(p: Player) {
  const h = p.deck[p.active],
    slot = h.weapon;
  return moveUses(h.weapons[slot], h.techniques?.[slot] ?? 0, h.rest?.[slot] ?? 0);
}
/** The draw of a held mastery move is not the weapon's own. */
function chargingMove(p: Player) {
  const h = p.deck[p.active];
  const { charge } = techniques[h.weapons[h.weapon]];
  return !!charge && !!usesLeft(p) && !!(p.held & 128) && h.draw > 0;
}
/** Take the buttons away from the ordinary trigger while a mastery move has the weapon. */
function movesFirst(s: Snapshot, p: Player) {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon];
  if (!h.techniques?.[h.weapon]) return (frame: Input) => frame;
  const { charge, busy = 0 } = techniques[weapon];
  // A move that keeps the weapon busy repeats its own shot while it lasts.
  const { lastShot } = p;
  const sustained =
    !!busy && !!lastShot?.technique && lastShot.weapon === weapon && s.tick - lastShot.tick < 6;
  let uses = usesLeft(p),
    held = !!(p.held & 128),
    hands = 0;
  const away =
    (weapon === WeaponId.Hammer || weapon === WeaponId.RocketLauncher) &&
    s.projectiles.some((v) => v.owner === p.id && v.technique === weapon);
  return (frame: Input): Input => {
    const pressed = !!frame.technique;
    const running = away || sustained;
    const ready = uses > 0 && !running;
    if (ready && (charge ? held && !pressed : pressed && !held)) {
      uses--;
      hands = Math.max(8, busy);
    }
    const taken = running || hands > 0 || (pressed && (!held || (!!charge && ready)));
    held = pressed;
    if (hands) hands--;
    return taken ? { ...frame, fire: false, alt: false, reload: false } : frame;
  };
}

function predictTrigger(
  s: Snapshot,
  p: Player,
  queue: readonly Input[],
  data: PrivateState | undefined,
  remote: boolean,
): Trigger | undefined {
  const h = p.deck[p.active],
    weapon = h.weapons[h.weapon];
  const chamber: Chamber = {
    draw: chargingMove(p) ? 0 : h.draw,
    fire: h.fire,
    reload: h.reload,
    reloadBonus: (data?.stats.reload ?? 0) + (data?.weaponReload?.[h.weapon] ?? 0),
    block: h.block,
    ammo: h.ammo[h.weapon],
    capacity: h.capacity[h.weapon],
    remote,
  };
  const speed = data?.stats.speed ?? 0;
  let event: Trigger | undefined;
  const ordinary = movesFirst(s, p);
  for (const cmd of queue) event = advance(chamber, ordinary(cmd), p, weapon, speed);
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
    const trigger = predictTrigger(s, p, this.frames, data, this.remote);
    if (trigger?.kind === 'shot') {
      this.launches.push(trigger);
      if (this.launches.length > 45) this.launches.shift();
    }
    return trigger;
  }
  /** Match the exact input or a near neighbour if the server held a frame
   * while a packet was late. Each prediction can satisfy only one receipt. */
  consume(shot: Shot) {
    if (shot.technique) return false;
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
