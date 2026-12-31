import { EnemyId, WeaponId, type CatalogTable } from '../content/ids';
import { MasteryRank, moveUses, techniques, weapons, type TechniqueRank } from '../content';
import type { Point } from '../content/layout';
import {
  type Arena,
  type Attack,
  type EnemyState,
  type Member,
  type Shell,
  active,
  alive,
  at,
  centerOf,
  close,
  deltaAngle,
  equipped,
  geometryOf,
  toward,
  within,
} from './arena';
import { attract, provoke } from './crowd';
import { area, areaRadius, controlWindow, creditControl, damageZone, hit } from './damage';
import { clamp, direction, dist2, handling, HZ, plus } from './move';
import type { Input, Projectile } from './types';
import { aimPoint, contacts, launch, normalize, seek, shoot, sight, weaponBlast, wield } from './weapons';

/**
 * Lengths in ticks, distances in metres and damage as a multiple of one ordinary hit. A move is worth
 * about two seconds of firing, so it earns its place by what it does and not by its damage.
 */
const rules = {
  tag: { ticks: 180, damage: 2, jump: 14 },
  blast: { reach: 8, arc: 0.62, damage: 9, speed: 18, again: 90 },
  wall: { least: 8, damage: 0.7, charged: 1.3, again: 2 * HZ },
  curtain: { reach: 10, arc: 1.05, damage: 1.1, pulse: 6 },
  guided: { speed: 19, turn: 0.16, ticks: 150, least: 8, radius: 5, damage: 1.9, split: 0.45 },
  skewer: { reach: 45, drag: 14, damage: 1.3, pin: 60, share: 150 },
  harpoon: { reach: 32, damage: 2, radius: 4, burst: 1.8 },
  focus: { reach: 18, ticks: 240, height: 1.5 },
  leash: { ticks: 180, reach: 24, damage: 0.25, pulse: 5, width: 0.7, jump: 10 },
  leap: { reach: 13, radius: 4.6, damage: 2.1, crack: 14, width: 1.7, cracked: 1.4 },
  knife: { speed: 42, reach: 26, damage: 3, stuck: 120, radius: 3.2, cut: 5, back: 90 },
  reap: { reach: 9, arc: 1.15, damage: 2.2, execute: 30 },
  hammer: { speed: 27, near: 9, far: 13, damage: 1.2, charged: 1.3, radius: 6, caught: 1.5 },
  shield: { speed: 27, reach: 22, jump: 11, damage: 2.4 },
  gas: { radius: 4.5, ticks: 240, pulse: 15, damage: 0.12, burst: 1.5 },
} as const;

type Act = {
  a: Arena;
  m: Member;
  attack: Attack;
  /** Damage of one ordinary hit. */
  power: number;
  evolved: boolean;
  /** Fraction of a full charge for a held move. */
  charge: number;
  d: Point;
  seq: number;
};
/** Start a move. Return a shorter rest in ticks if it found nothing to act on. */
type Move = (act: Act) => number | void;

const blankState = (key = '', held = false) => ({ key, held, charge: 0 });
const fresh = (attack: Attack, origin: Point, left = 54): Attack => ({
  ...attack,
  origin: at(origin),
  haste: undefined,
  budget: { left },
});
const small = (e: EnemyState) => e.view.boss < 0 && !e.view.elite && !e.view.flying;
const living = (e: EnemyState) => e.view.hp > 0 && !e.view.hidden;

/** Show the attack in the hero's hands. A swing or recoil uses the same record as an ordinary shot. */
function perform(a: Arena, m: Member, seq: number, interval: number, alt = false) {
  const h = active(m);
  h.fire = Math.max(h.fire, interval);
  const { id: weapon } = equipped(m);
  m.view.lastShot = { tick: a.tick, seq, weapon, alt, charge: 0, interval, technique: true };
}
/** Throw the hero through the air. Steering returns after the given ticks, and nothing hits meanwhile. */
function fling(m: Member, vx: number, vy: number, vz: number, ticks: number) {
  const p = m.view;
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.grounded = false;
  p.jumps = 1;
  p.slideTicks = 0;
  p.dodgeTicks = Math.max(p.dodgeTicks, ticks);
}
/** Fly to a point in the given number of ticks under the game's own gravity. */
function flyTo(m: Member, dest: Point, ticks: number) {
  const p = m.view;
  let low = -20,
    high = 40;
  for (let i = 0; i < 18; i++) {
    const guess = (low + high) / 2;
    let vy = guess,
      y = p.y;
    for (let n = 0; n < ticks; n++) {
      vy -= (vy > 0 ? handling.rise : handling.fall) / HZ;
      y += vy / HZ;
    }
    if (y < dest.y) low = guess;
    else high = guess;
  }
  fling(m, ((dest.x - p.x) * HZ) / ticks, high, ((dest.z - p.z) * HZ) / ticks, ticks);
}
/** Place the hero at a point other than by moving there. */
function appear(a: Arena, m: Member, dest: Point) {
  const p = m.view,
    from = at(p, 1);
  Object.assign(p, at(dest), { vx: 0, vy: 0, vz: 0, grounded: false, slideTicks: 0 });
  p.dodgeTicks = Math.max(p.dodgeTicks, 6);
  a.fx('dash', from, 1, 13, { owner: p.id, weapon: equipped(m).id, to: at(p) }, true);
}
function strikeAround(a: Arena, attack: Attack, where: Point, radius: number, damage: number) {
  a.fx(
    'ring',
    where,
    areaRadius(attack, radius),
    14,
    { owner: attack.owner.view.id, element: attack.element, technique: attack.weapon },
    true,
  );
  area(a, attack, where, radius, damage);
}

interface Flight {
  speed: number;
  ticks: number;
  /** Move the shell. The hero or a target may steer it. */
  step: (s: Shell) => void;
}
/** Put a thrown weapon in the air. It flies by its own rules and ends itself. */
function toss(a: Arena, m: Member, attack: Attack, d: Point, { speed, ticks, step }: Flight) {
  const view: Projectile = {
    id: a.uid(),
    kind: 'orb',
    ...at(attack.origin),
    owner: m.view.id,
    vx: d.x * speed,
    vy: d.y * speed,
    vz: d.z * speed,
    element: attack.element,
    hostile: false,
    technique: attack.weapon,
  };
  const shell: Shell = {
    view,
    attack,
    damage: 0,
    radius: 0,
    age: 0,
    duration: ticks,
    bounces: 0,
    remote: false,
    step,
  };
  a.addShot(shell);
  return shell;
}
/** Advance a thrown weapon one tick. Return the solid it reached, having struck each new foe once. */
function sweep(a: Arena, s: Shell, attack: Attack, damage: number, struck: Set<EnemyState>, pad: number) {
  const v = s.view;
  const length = Math.hypot(v.vx, v.vy, v.vz) / HZ;
  if (length < 0.0001) return null;
  const d = { x: v.vx / HZ / length, y: v.vy / HZ / length, z: v.vz / HZ / length };
  const solid = a.physics.trace(v, d, length);
  const reach = solid?.t ?? length;
  let first: EnemyState | undefined;
  for (const { foe, zone, t } of contacts(a, v, d, reach, pad)) {
    if (zone) damageZone(a, attack, zone, damage);
    if (!foe || struck.has(foe)) continue;
    struck.add(foe);
    first ??= foe;
    hit(a, attack, foe, damage, 0, false, { point: plus(v, d, t), direction: d });
  }
  Object.assign(v, plus(v, d, Math.max(0, reach - (solid ? 0.1 : 0))));
  return { solid, first };
}
/** Head for a point at a steady speed. Return whether it arrives this tick. */
function head(s: Shell, dest: Point, speed: number) {
  const v = s.view,
    d = normalize(v, dest);
  v.vx = d.x * speed;
  v.vy = d.y * speed;
  v.vz = d.z * speed;
  if (dist2(v, dest) > (speed / HZ) ** 2) return false;
  Object.assign(v, at(dest));
  return true;
}

const tracer: Move = ({ a, m, attack, power, d, seq }) => {
  perform(a, m, seq, 8);
  const foe = seek(a, attack.origin, d, 60, 0.12);
  shoot(a, attack, foe ? normalize(attack.origin, centerOf(foe.view)) : d, 60, power * rules.tag.damage);
  if (!foe) return HZ;
  tag(a, m, foe, a.tick + rules.tag.ticks);
};
function tag(a: Arena, m: Member, foe: EnemyState, until: number) {
  const effect = a.fx(
    'ring',
    centerOf(foe.view),
    geometryOf(foe.view).radius + 0.35,
    until - a.tick,
    { owner: m.view.id, technique: WeaponId.AssaultRifle, element: equipped(m).element ?? 0 },
    true,
  );
  m.technique.tag = { foe, until, effect };
}
/** The evolved tag moves on from a fallen target. */
function followTag(a: Arena, m: Member, evolved: boolean) {
  const { tag: mark } = m.technique;
  if (!mark) return;
  Object.assign(mark.effect, at(centerOf(mark.foe.view)));
  if (mark.until <= a.tick) delete m.technique.tag;
  else if (mark.foe.view.hp <= 0) {
    mark.effect.end = a.tick;
    const next = evolved && nearest(a, mark.foe.view, rules.tag.jump);
    if (next) {
      a.fx('bolt', centerOf(mark.foe.view), 0.1, 8, { to: centerOf(next.view), owner: m.view.id });
      tag(a, m, next, mark.until);
    } else delete m.technique.tag;
  }
}
function nearest(a: Arena, from: Point, range: number, skip?: (e: EnemyState) => boolean) {
  let best: EnemyState | undefined,
    score = range * range;
  for (const e of a.foes) {
    const d = dist2(e.view, from);
    if (d > score || !living(e) || skip?.(e)) continue;
    score = d;
    best = e;
  }
  return best;
}

const blastJump: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  const { reach, arc, damage, speed, again } = rules.blast;
  const blast = (attack: Attack, power: number, d: Point, seq: number) => {
    perform(a, m, seq, 12, true);
    attack.knockback = 2.4;
    attack.stun = 10;
    const { origin } = attack;
    for (const e of a.foes) {
      const c = centerOf(e.view);
      if (!living(e) || !close(origin, c, reach + geometryOf(e.view).radius)) continue;
      const to = normalize(origin, c);
      const near = close(origin, c, 2);
      if (!near && Math.acos(clamp(to.x * d.x + to.y * d.y + to.z * d.z, -1, 1)) > arc) continue;
      if (!a.physics.clear(origin, c)) continue;
      hit(a, attack, e, power * damage * (1 - 0.4 * Math.min(1, Math.sqrt(dist2(origin, c)) / reach)));
    }
    for (const z of a.zones)
      if (close(z.effect, plus(origin, d, reach / 2), reach / 2)) damageZone(a, attack, z, power * damage);
    a.fx(
      'shock',
      origin,
      reach,
      12,
      { owner: m.view.id, to: plus(origin, d, reach), technique: attack.weapon, element: attack.element },
      true,
    );
    // Aiming down sends the hero up. A level shot still hops so the ground cannot swallow the push.
    fling(m, -d.x * speed, clamp(-d.y * speed, -6, 14) + 4, -d.z * speed, 6);
  };
  blast(attack, power, d, seq);
  if (evolved)
    m.technique.again = {
      until: a.tick + again,
      run: () => {
        const next = wield(a, m);
        blast(next.attack, next.power, direction(m.view.yaw, m.view.pitch), m.view.ack);
      },
    };
};

const wallbreaker: Move = ({ a, m, attack, power, d, seq, charge, evolved }) => {
  const { least, damage, charged, again } = rules.wall;
  if (charge * techniques[WeaponId.SniperRifle].charge! < least) return 0;
  perform(a, m, seq, 20, true);
  let weak = false;
  const range = weapons[WeaponId.SniperRifle].range;
  for (const c of contacts(a, attack.origin, d, range, 0.12)) {
    const force = power * (damage + charged * charge);
    if (c.zone) damageZone(a, attack, c.zone, force);
    if (!c.foe) continue;
    const landed = hit(a, attack, c.foe, force, 0, c.weak, {
      point: plus(attack.origin, d, c.t),
      direction: d,
    });
    weak ||= c.weak && landed > 0;
  }
  a.fx(
    'beam',
    attack.origin,
    0.3,
    12,
    {
      to: plus(attack.origin, d, range),
      owner: m.view.id,
      weapon: attack.weapon,
      element: attack.element,
      technique: attack.weapon,
    },
    true,
  );
  if (weak && evolved) return again;
};

const leadCurtain: Move = ({ a, m }) => {
  m.technique.curtain = a.tick + techniques[WeaponId.Minigun].busy!;
};
/** Fire without aiming: everything hostile that flies or walks into the curtain is caught. */
function holdCurtain(a: Arena, m: Member, evolved: boolean, seq: number) {
  const { curtain } = m.technique;
  if (!curtain) return false;
  if (curtain <= a.tick) {
    delete m.technique.curtain;
    return false;
  }
  const { reach, arc, damage, pulse } = rules.curtain;
  const p = m.view,
    origin = at(p, 1.35),
    left = curtain - a.tick;
  const spread = evolved ? Math.PI : arc;
  const covered = (q: Point) =>
    close(origin, q, reach) && Math.abs(deltaAngle(toward(p, q), p.yaw)) <= spread;
  active(m).fire = Math.max(active(m).fire, 2);
  if (left % 3 === 0) perform(a, m, seq, 3);
  // Two streams sweep the arc in opposite directions, so the whole of it stays visibly full.
  for (const side of [-1, 1]) {
    const sweep = evolved ? left * 0.53 * side : arc * Math.sin(left * 0.47 * side);
    const dir = direction(p.yaw + sweep, 0.06 * Math.sin(left * 1.7));
    const range = a.physics.trace(origin, dir, reach)?.t ?? reach;
    a.fx('shot', origin, 0.055, 4, {
      to: plus(origin, dir, range),
      owner: p.id,
      weapon: WeaponId.Minigun,
      element: equipped(m).element ?? 0,
    });
  }
  for (const s of a.shells)
    if (s.view.hostile && s.age < s.duration && covered(s.view)) {
      s.age = s.duration;
      a.fx('ring', s.view, 0.8, 9, { owner: p.id, technique: WeaponId.Minigun }, true);
      m.data.report.support += Math.round(s.damage);
    }
  if (left % pulse === 0) {
    const { attack, power } = wield(a, m);
    attack.slow = 20;
    for (const e of a.foes)
      if (living(e) && covered(centerOf(e.view)) && a.physics.clear(origin, centerOf(e.view)))
        hit(a, attack, e, power * damage);
  }
  return true;
}

const guidedRocket: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  const { speed, turn, ticks, least, radius, damage, split } = rules.guided;
  perform(a, m, seq, 31);
  let dir = d,
    held = true;
  const burst = (s: Shell, released: boolean) => {
    const v = s.view;
    s.age = s.duration;
    weaponBlast(a, attack, v, radius, 18, dir.x, dir.z);
    area(a, attack, v, radius, power * damage);
    if (!released || !evolved) return;
    const yaw = Math.atan2(dir.x, dir.z);
    for (const side of [-1.5, -0.5, 0.5, 1.5])
      launch(
        a,
        fresh(attack, v, 16),
        direction(yaw + side * 0.6, 0.35),
        power * split,
        'rocket',
        20,
        2.8,
        true,
      );
  };
  const shell = toss(a, m, attack, d, {
    speed,
    ticks,
    step(s) {
      const v = s.view;
      if (held && alive(m)) {
        const want = normalize(v, sight(a, m, 80));
        dir = normalize(
          { x: 0, y: 0, z: 0 },
          {
            x: dir.x + (want.x - dir.x) * turn,
            y: dir.y + (want.y - dir.y) * turn,
            z: dir.z + (want.z - dir.z) * turn,
          },
        );
        v.vx = dir.x * speed;
        v.vy = dir.y * speed;
        v.vz = dir.z * speed;
      }
      const solid = a.physics.trace(v, dir, speed / HZ);
      const foe = contacts(a, v, dir, solid?.t ?? speed / HZ, 0.3)[0];
      Object.assign(v, plus(v, dir, foe?.t ?? solid?.t ?? speed / HZ));
      if (foe || solid || s.age + 1 >= s.duration) burst(s, false);
    },
  });
  m.technique.away = shell;
  m.technique.release = () => {
    held = false;
    delete m.technique.away;
    // A quick tap fires and forgets. Anything longer is a deliberate detonation.
    if (shell.age >= least && shell.age < shell.duration) burst(shell, true);
  };
};

const skewer: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  const { reach, drag, damage, pin, share } = rules.skewer;
  perform(a, m, seq, 18);
  const { origin } = attack;
  const wall = a.physics.trace(origin, d, reach)?.t ?? reach;
  const caught: EnemyState[] = [];
  let end = wall;
  for (const { foe, zone, t } of contacts(a, origin, d, wall, 0.45)) {
    if (zone) damageZone(a, attack, zone, power * damage);
    if (!foe || !living(foe)) continue;
    if (!caught.length) end = Math.min(wall - 0.7, t + drag);
    hit(a, attack, foe, power * damage, 0, false, { point: plus(origin, d, t), direction: d });
    // The shaft stops dead in a boss.
    if (foe.view.boss >= 0) {
      end = Math.min(end, t);
      break;
    }
    if (foe.view.flying || foe.view.hp <= 0) continue;
    caught.push(foe);
    if (caught.length >= (evolved ? 6 : 3)) break;
  }
  const flat = Math.hypot(d.x, d.z);
  if (flat < 0.1) caught.length = 0;
  caught.forEach((e, i) => {
    const t = Math.max(1, end - i * 0.7) * flat;
    const along = (e.view.x - origin.x) * (d.x / flat) + (e.view.z - origin.z) * (d.z / flat);
    // Never drag anyone back toward the archer.
    if (t > along) a.nav.displace(e.view, origin.x + (d.x / flat) * t, origin.z + (d.z / flat) * t);
    e.pulls = 25;
    const before = controlWindow(e);
    e.rooted = Math.max(e.rooted, e.view.elite ? pin / 2 : pin);
    creditControl(a, m, e, before);
  });
  a.fx(
    'beam',
    origin,
    0.2,
    16,
    {
      to: plus(origin, d, Math.max(1, end)),
      owner: m.view.id,
      technique: attack.weapon,
      element: attack.element,
    },
    true,
  );
  if (evolved && caught.length > 1)
    for (const e of caught)
      e.chained = { foes: caught, until: a.tick + share, attack: fresh(attack, origin) };
};

const harpoon: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  const { reach, damage, radius, burst } = rules.harpoon;
  const p = m.view,
    { origin } = attack;
  perform(a, m, seq, 10);
  const wall = a.physics.trace(origin, d, reach);
  const c = contacts(a, origin, d, wall?.t ?? reach, 0.4).find((c) => c.foe && living(c.foe));
  const rope = (to: Point, life: number) =>
    a.fx('beam', origin, 0.1, life, { to, owner: p.id, technique: attack.weapon }, true);
  const arrive = (where: Point) => {
    if (!evolved) return;
    const stomp = wield(a, m);
    stomp.attack.stun = 18;
    strikeAround(a, stomp.attack, where, radius, stomp.power * burst);
  };
  if (c?.foe) {
    const { foe } = c;
    attack.stun = 15;
    hit(a, attack, foe, power * damage, 0, c.weak, { point: plus(origin, d, c.t), direction: d });
    if (small(foe)) {
      rope(centerOf(foe.view), 10);
      // The rope already found a clear line, so the catch flies over a low wall on the way.
      if (foe.view.kind !== EnemyId.TrainingDummy)
        Object.assign(foe.view, at(a.nav.nearest(plus(p, direction(p.yaw), 2))));
      foe.pulls = 25;
      a.after(4, () => arrive(foe.view));
      return;
    }
  } else if (!wall) {
    rope(plus(origin, d, reach), 6);
    return HZ;
  }
  const t = Math.max(0.5, (c ? c.t - geometryOf(c.foe!.view).radius : wall!.t) - 0.8);
  const dest = at(plus(origin, d, t), -1);
  const ticks = clamp(Math.round(t * 1.15), 8, 34);
  rope(plus(origin, d, c?.t ?? wall!.t), ticks);
  flyTo(m, dest, ticks);
  m.technique.land = { until: a.tick + ticks + 4, run: () => arrive(p) };
};

const mirrorFocus: Move = ({ a, m, evolved }) => {
  const { reach, ticks, height } = rules.focus;
  const p = m.view;
  const spot = aimPoint(a, m, reach);
  const until = a.tick + ticks;
  const effect = a.fx(
    'ring',
    at(spot, height),
    0.6,
    ticks,
    {
      owner: p.id,
      technique: WeaponId.Staff,
      element: equipped(m).element ?? weapons[WeaponId.Staff].element,
    },
    true,
  );
  const focus = { at: at(spot, height), until, effect };
  m.technique.focus = focus;
  if (!evolved) return;
  const swap = () => {
    const from = at(p);
    appear(a, m, at(focus.at, -height));
    focus.at = at(from, height);
    Object.assign(effect, focus.at);
    m.technique.again = { until, run: swap };
  };
  m.technique.again = { until, run: swap };
};

const arcLeash: Move = ({ a, m, attack, d, seq, evolved }) => {
  const { reach, ticks, jump } = rules.leash;
  perform(a, m, seq, 8);
  const first = seek(a, attack.origin, d, reach, 0.35);
  if (!first) return HZ;
  const second = evolved && nearest(a, first.view, jump, (e) => e === first);
  m.technique.leash = { foes: second ? [first, second] : [first], until: a.tick + ticks };
};
function burnLeash(a: Arena, m: Member, evolved: boolean) {
  const { leash } = m.technique;
  if (!leash) return;
  const { reach, damage, pulse, width, jump } = rules.leash;
  if (leash.until <= a.tick) {
    delete m.technique.leash;
    return;
  }
  if ((leash.until - a.tick) % pulse) return;
  const origin = at(m.view, 1.2);
  leash.foes = leash.foes.flatMap((e) => {
    if (living(e)) return close(origin, e.view, reach + 2) ? [e] : [];
    return (evolved && nearest(a, e.view, jump, (n) => leash.foes.includes(n))) || [];
  });
  if (!leash.foes.length) {
    delete m.technique.leash;
    return;
  }
  // Both lines share one attack, so a foe standing in the crossing burns once.
  const { attack, power } = wield(a, m);
  const burned = new Set<EnemyState>();
  for (const e of leash.foes) {
    const end = centerOf(e.view);
    if (!a.physics.clear(origin, end)) continue;
    a.fx('bolt', origin, 0.14, pulse + 1, {
      to: end,
      owner: m.view.id,
      weapon: WeaponId.Wand,
      element: attack.element,
    });
    const line = contacts(a, origin, normalize(origin, end), Math.sqrt(dist2(origin, end)) + 0.1, width);
    for (const c of line) {
      if (c.zone) damageZone(a, attack, c.zone, power * damage);
      if (!c.foe || burned.has(c.foe)) continue;
      burned.add(c.foe);
      hit(a, attack, c.foe, power * damage);
    }
  }
}

const fallingCleave: Move = ({ a, m, seq, evolved }) => {
  const { reach, radius, damage, crack, width, cracked } = rules.leap;
  const p = m.view;
  const dest = aimPoint(a, m, reach);
  const ticks = clamp(Math.round(Math.sqrt(dist2(p, dest)) * 1.4), 14, 20);
  flyTo(m, dest, ticks);
  a.fx('dash', at(p, 0.4), 1, 12, { owner: p.id }, true);
  // Raise the blade in flight so the stroke comes down with the hero.
  a.after(ticks - 8, () => {
    if (alive(m) && equipped(m).id === WeaponId.Greatsword) perform(a, m, seq, 20, true);
  });
  active(m).fire = ticks;
  m.technique.land = {
    until: a.tick + ticks + 24,
    run() {
      const { attack, power } = wield(a, m);
      attack.heavy = true;
      attack.stun = 15;
      attack.knockback = 0.9;
      const dir = direction(p.yaw);
      p.vx *= 0.2;
      p.vz *= 0.2;
      a.fx(
        'shock',
        at(p, 1),
        areaRadius(attack, radius),
        16,
        { owner: p.id, weapon: attack.weapon, element: attack.element, to: plus(at(p, 1), dir, radius) },
        true,
      );
      area(a, attack, p, radius, power * damage);
      if (!evolved) return;
      const from = at(p);
      const length = a.physics.trace(at(from, 1), dir, crack)?.t ?? crack;
      a.fx(
        'wedge',
        from,
        length,
        26,
        { owner: p.id, to: plus(from, dir, length), technique: attack.weapon, element: attack.element },
        true,
      );
      a.after(5, () => {
        const split = fresh(attack, from);
        for (const e of a.foes) {
          const x = e.view.x - from.x,
            z = e.view.z - from.z,
            along = x * dir.x + z * dir.z;
          if (!living(e) || e.view.flying || Math.abs(e.view.y - from.y) > 3) continue;
          if (along > 0 && along < length + 1 && Math.abs(x * dir.z - z * dir.x) < width)
            hit(a, split, e, power * cracked);
        }
      });
    },
  };
};

const knifeStep: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  const { speed, reach, damage, stuck, radius, cut, back } = rules.knife;
  perform(a, m, seq, 8);
  const struck = new Set<EnemyState>();
  let host: EnemyState | undefined,
    still = false;
  const shell = toss(a, m, attack, d, {
    speed,
    ticks: Math.ceil((reach / speed) * HZ) + stuck,
    step(s) {
      const v = s.view;
      if (host && host.view.hp > 0) Object.assign(v, centerOf(host.view));
      if (still) return;
      const met = sweep(a, s, attack, power * damage, struck, 0.2);
      if (!met || (!met.first && !met.solid && s.age * (speed / HZ) < reach)) return;
      host = met.first;
      still = true;
      v.vx *= 0.001;
      v.vy *= 0.001;
      v.vz *= 0.001;
      s.duration = s.age + stuck;
      again.until = a.tick + stuck;
    },
  });
  const slash = (share: number) => {
    const next = wield(a, m);
    strikeAround(a, next.attack, at(m.view, 0.9), radius, next.power * share);
  };
  const again = {
    until: a.tick + shell.duration,
    run() {
      const p = m.view,
        home = at(p);
      let spot = at(shell.view);
      if (host && living(host)) {
        // Come out on the far side of the foe that carries the knife.
        const dir = direction(toward(p, host.view));
        spot = plus(host.view, dir, geometryOf(host.view).radius + 0.9);
      }
      shell.age = shell.duration;
      appear(a, m, a.nav.nearest(spot));
      slash(cut);
      if (!evolved) return;
      m.technique.again = {
        until: a.tick + back,
        run() {
          appear(a, m, home);
          slash(cut / 2);
        },
      };
    },
  };
  m.technique.again = again;
};

const reap: Move = ({ a, m, attack, power, seq, evolved }) => {
  const { reach, arc, damage, execute } = rules.reap;
  const p = m.view;
  perform(a, m, seq, 20, true);
  attack.stun = 12;
  if (evolved) attack.execute = execute;
  a.fx(
    'pull',
    at(p, 0.2),
    reach,
    14,
    {
      owner: p.id,
      to: plus(at(p, 0.2), direction(p.yaw), reach),
      technique: attack.weapon,
      element: attack.element,
    },
    true,
  );
  const front = plus(p, direction(p.yaw), 2.2);
  const hooked = a.foes.filter((e) => {
    const v = e.view;
    return (
      living(e) &&
      within(p, v, reach + geometryOf(v).radius) &&
      Math.abs(v.y - p.y) < 4.4 &&
      Math.abs(deltaAngle(toward(p, v), p.yaw)) < arc &&
      a.physics.clear(attack.origin, centerOf(v))
    );
  });
  for (const e of hooked) attract(a, e, front, 0.92);
  a.after(5, () => {
    for (const e of hooked) hit(a, attack, e, power * damage);
  });
};

const hammerThrow: Move = ({ a, m, attack, power, d, seq, charge, evolved }) => {
  const { speed, near, far, damage, charged, radius, caught } = rules.hammer;
  perform(a, m, seq, 14);
  attack.heavy = true;
  attack.stun = 14;
  attack.knockback = 1;
  const force = power * (damage + charged * charge);
  const reach = near + far * charge;
  const from = at(attack.origin);
  let struck = new Set<EnemyState>(),
    back = false;
  const turn = () => {
    back = true;
    struck = new Set();
  };
  const shell = toss(a, m, attack, d, {
    speed,
    ticks: 6 * HZ,
    step(s) {
      const v = s.view;
      if (!back) {
        const met = sweep(a, s, attack, force, struck, 0.6);
        if (met?.solid || !close(v, from, reach)) turn();
        return;
      }
      // It comes home through anything solid. Only foes are in its way.
      const hand = at(m.view, 1.2);
      const step = (speed * 1.15) / HZ;
      for (const { foe, t } of contacts(a, v, normalize(v, hand), step, 0.6))
        if (foe && !struck.has(foe)) {
          struck.add(foe);
          const dir = normalize(v, hand);
          hit(a, attack, foe, force * 0.7, 0, false, { point: plus(v, dir, t), direction: dir });
        }
      if (!head(s, hand, speed * 1.15)) {
        Object.assign(v, plus(v, { x: v.vx, y: v.vy, z: v.vz }, 1 / HZ));
        return;
      }
      s.age = s.duration;
      if (!evolved || !alive(m) || equipped(m).id !== WeaponId.Hammer) return;
      const next = wield(a, m);
      next.attack.heavy = true;
      next.attack.stun = 12;
      strikeAround(a, next.attack, at(m.view), radius, next.power * caught);
    },
  });
  m.technique.away = shell;
  m.technique.again = { until: a.tick + 2 * HZ, run: () => !back && turn() };
};

const shieldThrow: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  const { speed, reach, jump, damage } = rules.shield;
  perform(a, m, seq, 12);
  active(m).block = false;
  attack.stun = 15;
  const struck = new Set<EnemyState>();
  const from = at(attack.origin);
  let target = seek(a, from, d, reach, 0.3),
    left = evolved ? 6 : 4,
    back = false;
  m.technique.away = toss(a, m, attack, d, {
    speed,
    ticks: 6 * HZ,
    step(s) {
      const v = s.view;
      const next = () => {
        target =
          left > 0
            ? nearest(a, v, jump, (e) => struck.has(e) || !a.physics.clear(v, centerOf(e.view)))
            : undefined;
        back = !target;
      };
      if (back) {
        if (head(s, at(m.view, 1.2), speed * 1.15)) s.age = s.duration;
        else Object.assign(v, plus(v, { x: v.vx, y: v.vy, z: v.vz }, 1 / HZ));
        return;
      }
      if (!target) {
        const met = sweep(a, s, attack, power * damage, struck, 0.35);
        if (met?.first) {
          left--;
          if (evolved) provoke(a, met.first, m, 4 * HZ);
          next();
        } else if (met?.solid || !close(v, from, reach)) back = true;
        return;
      }
      if (!living(target)) {
        next();
        return;
      }
      if (!head(s, centerOf(target.view), speed)) {
        Object.assign(v, plus(v, { x: v.vx, y: v.vy, z: v.vz }, 1 / HZ));
        return;
      }
      struck.add(target);
      left--;
      hit(a, attack, target, power * damage, 0, false, {
        point: at(v),
        direction: normalize({ x: 0, y: 0, z: 0 }, { x: v.vx, y: v.vy, z: v.vz }),
      });
      if (evolved && target.view.hp > 0) provoke(a, target, m, 4 * HZ);
      next();
    },
  });
};

const gasCanister: Move = ({ a, m, attack, power, d, seq, evolved }) => {
  perform(a, m, seq, 24);
  const speed = 18;
  const view: Projectile = {
    id: a.uid(),
    kind: 'grenade',
    ...at(attack.origin),
    owner: m.view.id,
    vx: d.x * speed,
    vy: d.y * speed + 6,
    vz: d.z * speed,
    element: attack.element,
    hostile: false,
    technique: attack.weapon,
  };
  a.addShot({
    view,
    attack,
    damage: 0,
    radius: 0,
    age: 0,
    duration: 83,
    bounces: 0,
    remote: true,
    land: (p) => leaveGas(a, attack, p, power, evolved),
    ...(evolved && { bounce: (p: Point) => leaveGas(a, attack, p, power, true) }),
  });
};
function leaveGas(a: Arena, attack: Attack, p: Point, power: number, linked: boolean) {
  const { radius, ticks, pulse, damage, burst } = rules.gas;
  const effect = a.fx(
    'gas',
    p,
    areaRadius(attack, radius),
    ticks,
    { owner: attack.owner.view.id, element: attack.element },
    true,
  );
  const zone: Arena['zones'][number] = {
    kind: 'gas',
    effect,
    attack,
    hp: 1,
    due: a.tick + ticks,
    lane: 0,
    burst() {
      if (effect.end <= a.tick) return;
      effect.end = a.tick;
      const blast = fresh(attack, p, 40);
      weaponBlast(a, blast, p, radius * 1.2, 18, 0, 1);
      area(a, blast, p, radius * 1.2, power * burst);
      if (!linked) return;
      for (const other of a.zones)
        if (other.burst && other.attack?.owner === attack.owner && within(other.effect, p, radius * 2.4))
          a.after(5, () => other.burst?.());
    },
  };
  a.zones.push(zone);
  for (let n = pulse; n < ticks; n += pulse)
    a.after(n, () => {
      if (effect.end <= a.tick) return;
      area(a, fresh(attack, p, 30), p, radius, power * damage);
    });
}

const moves: CatalogTable<typeof WeaponId, Move> = {
  [WeaponId.AssaultRifle]: tracer,
  [WeaponId.Shotgun]: blastJump,
  [WeaponId.SniperRifle]: wallbreaker,
  [WeaponId.Minigun]: leadCurtain,
  [WeaponId.RocketLauncher]: guidedRocket,
  [WeaponId.Bow]: skewer,
  [WeaponId.Crossbow]: harpoon,
  [WeaponId.Staff]: mirrorFocus,
  [WeaponId.Wand]: arcLeash,
  [WeaponId.Greatsword]: fallingCleave,
  [WeaponId.DualDaggers]: knifeStep,
  [WeaponId.Scythe]: reap,
  [WeaponId.Hammer]: hammerThrow,
  [WeaponId.SwordAndShield]: shieldThrow,
  [WeaponId.GrenadeLauncher]: gasCanister,
};

function use(a: Arena, m: Member, rank: TechniqueRank, seq: number, charge: number) {
  const h = active(m),
    slot = h.weapon,
    id = equipped(m).id;
  h.draw = 0;
  h.block = false;
  // A second half left over from an earlier use must not answer the next press.
  delete m.technique.again;
  const { attack, power } = wield(a, m);
  const d = direction(m.view.yaw, m.view.pitch);
  const rest = moves[id]({ a, m, attack, power, d, seq, charge, evolved: rank >= MasteryRank.Evolved });
  // A mastered move can start while an earlier use is still resting. Both rests are then served in turn.
  h.rest![slot] += rest ?? techniques[id].cooldown * HZ;
}
/** End the parts of a move that belong to a weapon no longer in hand. */
function drop(a: Arena, m: Member, key: string) {
  const { focus, tag: mark, held, charge } = m.technique;
  if (mark) mark.effect.end = Math.min(mark.effect.end, a.tick);
  if (focus) focus.effect.end = Math.min(focus.effect.end, a.tick);
  if (charge) active(m).draw = 0;
  for (const h of m.view.deck) delete h.again;
  m.technique = blankState(key, held);
}

/** Leave charges and return targets behind when traveling or entering a new arena.
 * A saved draw without its live technique would fire on the next neutral input. */
export function lowerWeapons(a: Arena, m: Member) {
  drop(a, m, '');
  for (const h of m.view.deck) {
    h.draw = 0;
    h.block = false;
  }
}

/** Keep a running move going. Return whether it occupies both hands. */
function tend(a: Arena, m: Member, evolved: boolean, seq: number) {
  const state = m.technique;
  if (state.away && (state.away.age >= state.away.duration || !a.shells.includes(state.away)))
    delete state.away;
  if (state.land && (m.view.grounded || state.land.until <= a.tick)) {
    const { run } = state.land;
    delete state.land;
    run();
  }
  if (state.focus && state.focus.until <= a.tick) delete state.focus;
  followTag(a, m, evolved);
  burnLeash(a, m, evolved);
  return holdCurtain(a, m, evolved, seq);
}

/** The button went down: answer with the second half of a move, or start a new one. */
function press(a: Arena, m: Member, rank: TechniqueRank, seq: number, busy: boolean) {
  const state = m.technique,
    h = active(m);
  if (state.again && state.again.until > a.tick) {
    const { run } = state.again;
    delete state.again;
    run();
  } else if (moveUses(equipped(m).id, rank, h.rest![h.weapon]) && !state.away && !busy) {
    if (techniques[equipped(m).id].charge) state.charge = 1;
    else use(a, m, rank, seq, 0);
  }
}
/** The button came up: let a charged move go. Return whether one was released. */
function letGo(a: Arena, m: Member, rank: TechniqueRank, seq: number) {
  const state = m.technique;
  if (state.charge) {
    const charge = state.charge / techniques[equipped(m).id].charge!;
    state.charge = 0;
    use(a, m, rank, seq, charge);
    return true;
  }
  const { release } = state;
  delete state.release;
  release?.();
  return false;
}
/** Show the charge and the time left for a second press on the hero. */
function publish(a: Arena, m: Member) {
  const state = m.technique,
    h = active(m);
  if (state.charge) {
    h.draw = state.charge;
    // A drawn bow or rifle releases on its own. Keep the ordinary trigger shut while a move charges.
    h.fire = Math.max(h.fire, 2);
  }
  if (state.again && state.again.until > a.tick) h.again = state.again.until - a.tick;
  else {
    delete state.again;
    delete h.again;
  }
}

/**
 * Run the mastery move of the weapon in hand for one input tick. Return the input that is left for the
 * ordinary attack, with the buttons removed that the move has taken over.
 */
export function technique(a: Arena, m: Member, frame: Input): Input {
  const h = active(m),
    slot = h.weapon,
    rank = (h.techniques?.[slot] ?? 0) as TechniqueRank;
  const key = m.view.active + '/' + slot;
  const able = alive(m) && (a.inBattle || a.training);
  if (m.technique.key !== key || !able) drop(a, m, key);
  const pressed = !!frame.technique;
  if (!able || !rank) {
    m.technique.held = pressed;
    return frame;
  }
  const state = m.technique;
  const before = state.held;
  state.held = pressed;
  let busy = tend(a, m, rank >= MasteryRank.Evolved, frame.seq);
  if (pressed && !before) {
    press(a, m, rank, frame.seq, busy);
    busy = true;
  } else if (!pressed && before) busy = letGo(a, m, rank, frame.seq) || busy;
  else if (state.charge) state.charge = Math.min(techniques[equipped(m).id].charge!, state.charge + 1);
  publish(a, m);
  if (busy || state.charge) return { ...frame, fire: false, alt: false, reload: false };
  if (!state.away) return frame;
  // A thrown shield leaves the sword. A thrown hammer or a steered rocket leaves nothing to attack with.
  return { ...frame, alt: false, fire: frame.fire && equipped(m).id === WeaponId.SwordAndShield };
}
