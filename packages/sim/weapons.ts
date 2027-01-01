import { WeaponId, type CatalogTable } from '../content/ids';
import { inField } from '../content/footprint';
import { classes, weapons, drawTicks, weaponDelay, shotInterval, ammoCost, reloadTicks } from '../content';
import type { Point } from '../content/layout';
import {
  type Arena,
  type Member,
  type Attack,
  type EnemyState,
  type Zone,
  type Shell,
  active,
  alive,
  at,
  bonus,
  buildOf,
  centerOf,
  close,
  combine,
  deltaAngle,
  equipped,
  geometryOf,
  rallyAt,
  toward,
  within,
} from './arena';
import { petSpits, petSwallows } from './companions';
import { area, areaRadius, control, damageZone, hit, hostileArea, originAttack } from './damage';
import { clamp, direction, dist2, HZ, plus, slideBody } from './move';
import { charge as chargeUltimate, haste } from './party';
import { powerReactions } from './reactions';
import type { Input, Projectile } from './types';

interface Contact {
  t: number;
  weak: boolean;
  foe?: EnemyState;
  zone?: Zone;
}
/** Ray against the vertical extent and circular profile of a character. */
function contact(origin: Point, d: Point, p: Point, r: number, h: number) {
  const x = p.x - origin.x,
    z = p.z - origin.z;
  const k = d.x * d.x + d.z * d.z;
  const b = x * d.x + z * d.z;
  const disc = b * b - k * (x * x + z * z - r * r);
  if (disc < 0 || k < 1e-8) return;
  const near = (b - Math.sqrt(disc)) / k;
  const far = (b + Math.sqrt(disc)) / k;
  if (far < 0) return;
  const lower = p.y - origin.y;
  let t = Math.max(0, near);
  if (Math.abs(d.y) < 0.00001) {
    if (lower > 0 || lower + h < 0) return;
  } else {
    const y0 = lower / d.y,
      y1 = (lower + h) / d.y;
    t = Math.max(t, Math.min(y0, y1));
    if (t > Math.min(far, Math.max(y0, y1))) return;
  }
  return { t, weak: origin.y + t * d.y > p.y + h * 0.77 };
}
/** Foes and breakable hazards along a ray, nearest first. Padding widens the ray in metres. */
export function contacts(a: Arena, from: Point, d: Point, range: number, padding = 0) {
  const hits: Contact[] = [];
  for (const foe of a.foes) {
    const e = foe.view;
    if (e.hp <= 0) continue;
    const { height, radius } = geometryOf(e);
    const result = contact(from, d, at(e, -padding * 0.5), radius + padding, height + padding);
    if (result && result.t <= range) hits.push({ ...result, foe });
  }
  for (const zone of a.zones) {
    if (zone.effect.end <= a.tick || zone.hp <= 0 || zone.kind === 'gas' || zone.kind === 'rupture') continue;
    const result = contact(from, d, zone.effect, 0.85 + padding, 2.1);
    if (result && result.t <= range) hits.push({ ...result, zone });
  }
  return hits.sort((x, y) => x.t - y.t);
}
/**
 * Point from the first position to the second. Floor the divisor at one millimetre so identical
 * positions yield a zero vector and very short displacements remain bounded.
 */
export function normalize(from: Point, to: Point) {
  const len = Math.max(0.001, Math.sqrt(dist2(from, to)));
  return { x: (to.x - from.x) / len, y: (to.y - from.y) / len, z: (to.z - from.z) / len };
}
/** Best visible foe within an angle of the aim, in radians. */
export function seek(a: Arena, origin: Point, d: Point, range: number, angle = 0.12) {
  let best = Math.cos(angle);
  let result: EnemyState | undefined;
  for (const e of a.foes) {
    if (e.view.hp <= 0 || e.view.hidden || !close(origin, e.view, range)) continue;
    const p = centerOf(e.view);
    const aim = normalize(origin, p);
    const score = d.x * aim.x + d.y * aim.y + d.z * aim.z;
    if (score >= best && a.physics.clear(origin, p)) {
      best = score;
      result = e;
    }
  }
  return result;
}
/**
 * Resolve aim in metres using a visible target, terrain hit or bounded forward point. Ground aiming
 * can move an off-field result to the nearest navigable position.
 */
export function aimPoint(a: Arena, m: Member, range: number, ground = true) {
  const p = m.view;
  const origin = at(p, 1.35);
  const d = direction(p.yaw, p.pitch);
  const lock = seek(a, origin, d, range, 0.16);
  const dest = lock
    ? at(lock.view)
    : (a.physics.trace(origin, d, range)?.point ?? plus(origin, d, Math.min(range, 14)));
  if (ground && !lock && Math.abs(dest.y - p.y - 1.35) < 2) dest.y = p.y;
  dest.x = clamp(dest.x, -a.scene.bounds, a.scene.bounds);
  dest.z = clamp(dest.z, -a.scene.bounds, a.scene.bounds);
  if (ground && !lock && !inField(a.scene, dest.x, dest.z)) return a.nav.nearest(dest);
  return dest;
}
/** Where the hero is really looking: a foe near the sight, the first solid, or the end of the range. */
export function sight(a: Arena, m: Member, range: number) {
  const p = m.view;
  const origin = at(p, 1.35),
    d = direction(p.yaw, p.pitch);
  const lock = seek(a, origin, d, range, 0.08);
  if (lock) return centerOf(lock.view);
  return a.physics.trace(origin, d, range)?.point ?? plus(origin, d, range);
}
/** Show a weapon's explosion. It deals no damage by itself. */
export function weaponBlast(
  a: Arena,
  attack: Attack,
  p: Point,
  radius: number,
  life: number,
  x: number,
  z: number,
) {
  a.fx('explosion', p, areaRadius(attack, radius), life, {
    owner: attack.owner.view.id,
    element: attack.element || 1,
    weapon: attack.weapon,
    heading: Math.round((Math.atan2(x, z) * 128) / Math.PI) & 255,
  });
}
/**
 * Trace a shot along a unit direction, stopping at terrain. Resolve contacts in distance order and
 * reduce damage after each penetration. Range and optional blast radius use metres.
 */
export function shoot(
  a: Arena,
  attack: Attack,
  d: Point,
  range: number,
  damage: number,
  pierce = 0,
  radius = 0,
  beam = false,
) {
  const origin = attack.origin;
  if (attack.stats.homing && attack.stats.homing > 0) {
    const target = seek(a, origin, d, range, 0.1 + 0.045 * Math.min(4, attack.stats.homing));
    if (target) d = normalize(origin, centerOf(target.view));
  }
  const cover = a.physics.trace(origin, d, range);
  range = cover?.t ?? range;
  let dest = plus(origin, d, range);
  let remaining = pierce + Math.min(6, attack.stats.pierce ?? 0);
  const all = contacts(a, origin, d, range, beam ? 0.14 : 0.05);
  for (const c of all) {
    dest = plus(origin, d, c.t);
    if (c.foe) hit(a, attack, c.foe, damage, 0, c.weak, { point: dest, direction: d });
    if (c.zone) damageZone(a, attack, c.zone, damage);
    if (remaining-- <= 0) break;
    damage *= 0.87;
    dest = plus(origin, d, range);
  }
  a.fx(beam ? 'beam' : 'shot', origin, beam ? 0.14 : 0.055, beam ? 6 : 4, {
    to: dest,
    owner: attack.owner.view.id,
    element: attack.element,
    ...(attack.source === 'weapon'
      ? { weapon: attack.weapon }
      : attack.source === 'spell'
        ? { ability: attack.weapon, cast: attack.cast }
        : {}),
  });
  if (radius > 0) {
    weaponBlast(a, attack, dest, radius, 13, d.x, d.z);
    area(a, attack, dest, radius, damage * 0.7);
  }
}
/** Fire a shell along a unit direction. Speed uses metres per second and radius is the splash. */
export function launch(
  a: Arena,
  attack: Attack,
  d: Point,
  power: number,
  kind: Projectile['kind'],
  speed: number,
  radius: number,
  homing = false,
) {
  const reach = bonus(attack.stats, 'range');
  const range = Math.min(96, weapons[attack.weapon].range * reach);
  const target = homing || attack.stats.homing ? seek(a, attack.origin, d, range, 0.48) : undefined;
  if (kind === 'grenade') speed *= clamp(reach, 0.5, 1.8);
  const view: Projectile = {
    id: a.uid(),
    kind,
    ...at(attack.origin),
    owner: attack.owner.view.id,
    vx: d.x * speed,
    vy: d.y * speed + (kind === 'grenade' ? 6 : 0),
    vz: d.z * speed,
    hostile: false,
    element: attack.element,
  };
  a.addShot({
    view,
    attack,
    target,
    damage: power,
    radius,
    age: 0,
    duration: kind === 'grenade' ? 83 : Math.ceil((HZ * range) / speed),
    bounces: 0,
    remote: kind === 'grenade',
  });
}
function detonate(a: Arena, s: Shell) {
  if (s.land) s.land(at(s.view));
  else if (s.attack && s.radius > 0) {
    weaponBlast(a, s.attack, s.view, s.radius, 16, s.view.vx, s.view.vz);
    area(a, s.attack, s.view, s.radius, s.damage);
    for (const z of a.zones)
      if (z.burst && z.attack?.owner === s.attack.owner && within(z.effect, s.view, z.effect.radius))
        z.burst();
  } else if (s.view.hostile) hostileArea(a, s.view, s.radius, s.damage);
  s.age = s.duration;
}
/** A rolling ball strikes each foe once and keeps going. */
function rollOver(a: Arena, s: Shell, attack: Attack, foe: EnemyState, point: Point, direction: Point) {
  if (s.pierced?.includes(foe.view.id)) return;
  (s.pierced ??= []).push(foe.view.id);
  hit(a, attack, foe, s.damage, 0, false, { point, direction });
}
/** Resolve the foes and hazards one step sweeps through, nearest first. */
function collide(a: Arena, s: Shell, attack: Attack, d: Point, length: number) {
  const v = s.view;
  for (const contact of contacts(a, v, d, length, s.rolls ? 0.8 : s.land ? 0.25 : 0.12)) {
    if (s.land && contact.foe?.view.hidden) continue;
    if (contact.foe && s.rolls) {
      rollOver(a, s, attack, contact.foe, plus(v, d, contact.t), d);
      continue;
    }
    // A piercing round deals a direct hit as it passes through. Its
    // final detonation still owns the splash and any nearby hazards.
    if (contact.foe && attack.stats.pierce && !s.land) {
      const id = contact.foe.view.id;
      if (s.pierced?.includes(id)) continue;
      if ((s.pierced?.length ?? 0) < Math.min(6, attack.stats.pierce)) {
        (s.pierced ??= []).push(id);
        hit(a, attack, contact.foe, s.damage, 0, contact.weak, {
          point: plus(v, d, contact.t),
          direction: d,
        });
        if (s.target === contact.foe) s.target = undefined;
        s.damage *= 0.87;
        continue;
      }
    }
    Object.assign(v, plus(v, d, contact.t));
    if (s.radius <= 0 && contact.foe)
      hit(a, attack, contact.foe, s.damage, 0, contact.weak, { point: v, direction: d });
    if (s.radius <= 0 && contact.zone) damageZone(a, attack, contact.zone, s.damage);
    detonate(a, s);
    break;
  }
}
/** Continuous collision sweeps prevent fast bolts crossing a target between ticks. */
export function projectiles(a: Arena) {
  for (const s of a.shells) {
    const v = s.view;
    if (s.age >= s.duration) continue;
    if (s.step) {
      s.step(s);
      s.age++;
      continue;
    }
    if (v.kind === 'grenade') v.vy -= 17 / HZ;
    if (s.target && s.target.view.hp > 0) {
      const d = normalize(v, centerOf(s.target.view)),
        speed = Math.hypot(v.vx, v.vy, v.vz);
      v.vx += (d.x * speed - v.vx) * 0.28;
      v.vy += (d.y * speed - v.vy) * 0.28;
      v.vz += (d.z * speed - v.vz) * 0.28;
    }
    const distance = Math.max(0.0001, Math.hypot(v.vx, v.vy, v.vz) / HZ);
    const d = { x: v.vx / distance / HZ, y: v.vy / distance / HZ, z: v.vz / distance / HZ };
    const terrain = a.physics.trace(v, d, distance);
    const length = terrain?.t ?? distance;
    if (s.attack) {
      collide(a, s, s.attack, d, length);
      if (s.age >= s.duration) continue;
    } else {
      const ward =
        [...a.members.values()].find((m) => alive(m) && m.ward > 0 && close(v, m.view, 5)) ??
        petSwallows(a, v);
      if (ward) {
        a.fx('shield', v, 0.8, 10, { owner: ward.view.id });
        ward.data.report.support += Math.round(s.damage);
        chargeUltimate(a, ward, 2, s.damage / 48);
        petSpits(a, ward, s);
        s.age = s.duration;
        continue;
      }
      if (
        [...a.members.values()].some((m) => alive(m) && close(v, at(m.view, 1), 0.85)) ||
        a.structures.some((t) => t.view.hp > 0 && close(v, t.view, 1.2)) ||
        a.world.objectives.some((o) => close(v, o, 1.5))
      ) {
        detonate(a, s);
        continue;
      }
    }
    Object.assign(v, plus(v, d, length));
    if (terrain) {
      if (v.kind === 'grenade' && s.bounces < 3) {
        const n = terrain.normal,
          k = 2 * (v.vx * n.x + v.vy * n.y + v.vz * n.z);
        v.vx = (v.vx - k * n.x) * 0.66;
        v.vy = (v.vy - k * n.y) * 0.66;
        v.vz = (v.vz - k * n.z) * 0.66;
        Object.assign(v, plus(v, n, 0.07));
        s.bounces++;
        if (n.y > 0.6) s.bounce?.(at(v));
      } else if (s.rolls && terrain.normal.y > 0.6 && s.age + 1 < s.duration) {
        // Level out along the floor. A wall still ends the run.
        v.vy = 0;
        v.y += 0.12;
      } else {
        detonate(a, s);
        continue;
      }
    }
    if (++s.age >= s.duration || Math.abs(v.x) > a.scene.bounds + 2 || Math.abs(v.z) > a.scene.bounds + 2)
      detonate(a, s);
  }
}
function reload(m: Member) {
  const h = active(m),
    tool = equipped(m);
  if (h.reload || h.ammo[h.weapon] === h.capacity[h.weapon] || !weapons[tool.id].ammo) return;
  h.reload = reloadTicks(tool.id, combine(buildOf(m).stats, tool.stats).reload ?? 0);
  h.draw = 0;
}
const heavyWeapons: readonly number[] = [WeaponId.Greatsword, WeaponId.Hammer];
/** Strike everyone in reach. Return the force of the swing with its place in the combo. */
function melee(a: Arena, attack: Attack, power: number, range: number, alt: boolean) {
  const m = attack.owner,
    p = m.view,
    id = attack.weapon;
  attack.heavy = heavyWeapons.includes(id);
  if (!alt) {
    m.combo = m.comboEnd < a.tick ? 1 : 1 + (m.combo % 3);
    m.comboEnd = a.tick + 38;
    power *= 1 + (m.combo - 1) * 0.14;
    if (m.combo === 3 && attack.heavy) attack.stun = 12;
  }
  if (alt && id === WeaponId.DualDaggers) {
    const d = direction(p.yaw);
    slideBody(p, a.scene, d.x * 6, d.z * 6, false, { world: a.world, decor: m.decor });
    p.dodgeTicks = 6;
    a.fx('dash', attack.origin, 1, 13, { owner: p.id, weapon: id, to: p });
  }
  if (alt && id === WeaponId.Scythe) attack.drain = 25;
  const shock = alt && id === WeaponId.Hammer;
  if (alt) {
    power *= 1.33;
    if (id === WeaponId.Greatsword || shock) {
      attack.knockback = shock ? 2.2 : 1.2;
      attack.stun = 18;
      range *= shock ? 3.5 : 1.6;
    }
  }
  if (!alt) attack.knockback = attack.heavy ? 0.34 : 0;
  range *= bonus(attack.stats, 'splash', 0.4, 1.8);
  const theta = alt && !shock ? Math.PI : id === WeaponId.Scythe ? 2.3 : shock ? 0.46 : 1.3;
  for (const e of a.foes) {
    const v = e.view;
    if (!within(p, v, range + geometryOf(v).radius) || v.hp <= 0 || Math.abs(v.y - p.y) > 4.4) continue;
    if (Math.abs(deltaAngle(toward(p, v), p.yaw)) > theta) continue;
    if (!a.physics.clear(at(p, 1.15), centerOf(v))) continue;
    hit(a, attack, e, power);
  }
  for (const z of a.zones) if (close(z.effect, p, range + 1)) damageZone(a, attack, z, power);
  a.fx(alt && attack.heavy ? 'shock' : 'strike', at(p, 1), range, 10, {
    owner: p.id,
    weapon: id,
    element: attack.element,
    to: plus(p, direction(p.yaw), range),
  });
  return power;
}

function guard(a: Arena, m: Member) {
  const h = active(m),
    p = m.view,
    tool = equipped(m);
  if (!h.block) {
    h.draw = 0;
    a.fx('shield', at(p, 1), 1.35, 12, {
      owner: p.id,
      weapon: tool.id,
      heading: Math.round((p.yaw * 128) / Math.PI) & 255,
    });
    for (const e of a.foes)
      if (e.view.tell > 0 && close(p, e.view, 4) && Math.abs(deltaAngle(toward(p, e.view), p.yaw)) < 1.6) {
        const attack = originAttack(m, 'weapon', tool, 0, p);
        control(a, attack, e, 36);
        hit(a, attack, e, 130, 0, false, { parry: e.view.tell === 0 });
      }
  }
  h.block = true;
  h.draw++;
}
function detonateRemote(a: Arena, m: Member) {
  for (const s of a.shells) if (s.remote && s.attack?.owner === m && s.age < s.duration) detonate(a, s);
}
/**
 * Process one input tick for the active weapon. Only a discharge updates `lastShot`. A draw, shield
 * raise or remote detonation can consume the input without spending ammunition.
 */
export function fire(a: Arena, m: Member, frame: Input) {
  if (!(a.inBattle || a.training) || !inPlayState(m)) return;
  const h = active(m);
  const id = equipped(m).id,
    w = weapons[id];
  const alt = !!frame.alt;
  if (frame.reload) reload(m);
  // Detonation is a signal to shells in flight. It neither fires nor
  // reloads another round, and must work over the full trajectory.
  if (id === WeaponId.GrenadeLauncher && alt) {
    detonateRemote(a, m);
    return;
  }
  if (h.reload) return;
  if (id === WeaponId.SwordAndShield && alt) {
    guard(a, m);
    return;
  }
  if (h.block) {
    h.block = false;
    h.draw = 0;
  }
  if (h.fire > 0) return;
  const drawing = drawTicks(id, !!frame.fire, alt);
  if (drawing && ++h.draw <= drawing) return;
  if (!frame.fire && !alt && !h.draw) return;
  const charge = h.draw;
  h.draw = 0;
  const useAlt = alt || (id === WeaponId.AssaultRifle && charge > 0);
  if (w.ammo && h.ammo[h.weapon] <= 0) {
    reload(m);
    return;
  }
  if (w.ammo) h.ammo[h.weapon] = Math.max(0, h.ammo[h.weapon] - ammoCost(id, useAlt));
  discharge(a, m, frame.seq, useAlt, charge);
}

/** Prepare one attack with the weapon in hand and the damage of an ordinary hit. */
export function wield(a: Arena, m: Member) {
  const tool = equipped(m),
    w = weapons[tool.id],
    p = m.view;
  const attack = originAttack(m, 'weapon', tool, w.element, at(p, p.state === 'down' ? 0.65 : 1.35));
  const aff = classes[active(m).classId].affinity.includes(tool.id) ? 1.25 : 1;
  let power =
    w.damage *
    bonus(attack.stats, 'damage') *
    aff *
    (m.power > 0 ? 1.32 : 1) *
    (p.state === 'down' ? 0.52 : 1);
  attack.rally = rallyAt(a, p, 0.16);
  if (m.power) attack.powerFrom = m.powerFrom;
  if (attack.rally) power *= 1 + attack.rally.bonus;
  return { attack, power };
}

function discharge(a: Arena, m: Member, seq: number, useAlt: boolean, charge: number) {
  const p = m.view,
    h = active(m);
  const { attack, power: base } = wield(a, m);
  const { stats, weapon: id } = attack;
  const w = weapons[id];
  let power = base;
  const range = w.range * bonus(stats, 'range');
  if (id === WeaponId.Minigun && useAlt) power *= 1.08;
  if (id === WeaponId.Minigun && !useAlt) {
    m.combo = m.comboEnd < a.tick ? 1 : Math.min(20, m.combo + 1);
    m.comboEnd = a.tick + 12;
    power *= 1 + m.combo * 0.014;
  }
  const delay = weaponDelay(id, useAlt, stats.speed ?? 0);
  h.fire = shotInterval(delay, !!m.boost);
  p.lastShot = { tick: a.tick, seq, weapon: id, alt: useAlt, charge, interval: h.fire };
  attack.haste = haste(a, m, shotInterval(delay, false), h.fire);
  const project = projectilesByWeapon[id];
  if (!project) {
    const swung = melee(a, attack, power, range, useAlt);
    powerReactions.swing(a, attack, swung, !useAlt && m.combo === 3);
    return;
  }
  ranged(a, attack, power, range, useAlt, charge, project);
}

function ranged(
  a: Arena,
  attack: Attack,
  power: number,
  range: number,
  useAlt: boolean,
  charge: number,
  project: ProjectileHandler,
) {
  const p = attack.owner.view,
    stats = attack.stats;
  const extra = Math.min(4, stats.multishot ?? 0);
  for (let i = 0; i <= extra; i++) {
    const d = direction(p.yaw + (i === 0 ? 0 : Math.ceil(i * 0.5) * 0.043 * (i % 2 === 1 ? 1 : -1)), p.pitch);
    const damage = power * (i === 0 ? 1 : 0.64);
    project(a, attack, d, range, damage, useAlt, charge);
  }
}

/** Bend a bullet toward the foe tagged by Tracer round, unless something solid is in the way. */
function tracked(a: Arena, attack: Attack, d: Point, range: number) {
  const { tag } = attack.owner.technique;
  if (!tag || tag.until <= a.tick || tag.foe.view.hp <= 0 || tag.foe.view.hidden) return d;
  const dest = centerOf(tag.foe.view);
  return close(attack.origin, dest, range) && a.physics.clear(attack.origin, dest)
    ? normalize(attack.origin, dest)
    : d;
}
/** Repeat a staff orb from the focus left behind by Mirror focus, toward the same spot. */
function mirror(a: Arena, attack: Attack, range: number, damage: number) {
  const { focus } = attack.owner.technique;
  if (!focus || focus.until <= a.tick) return;
  const dest = sight(a, attack.owner, range);
  const copy: Attack = { ...attack, origin: at(focus.at), haste: undefined, budget: { left: 24 } };
  launch(a, copy, normalize(focus.at, dest), damage * 0.5, 'orb', 32, 2.2);
}

type ProjectileHandler = (
  a: Arena,
  attack: Attack,
  d: Point,
  range: number,
  damage: number,
  useAlt: boolean,
  charge: number,
) => void;
const projectilesByWeapon: CatalogTable<typeof WeaponId, ProjectileHandler | null> = {
  [WeaponId.AssaultRifle]: (a, attack, aim, range, damage, useAlt, charge) => {
    const d = tracked(a, attack, aim, range);
    if (useAlt) {
      const hits = 2 + Math.min(4, Math.floor(charge / 4));
      for (let n = 0; n < hits; n++) shoot(a, attack, d, range, damage * 1.25);
    } else shoot(a, attack, d, range, damage);
  },
  [WeaponId.Shotgun]: (a, attack, d, range, damage, useAlt) => {
    const p = attack.owner.view;
    if (useAlt) shoot(a, attack, d, range * 1.3, damage * 4, 0, 3.8);
    else
      for (let j = 0; j < 8; j++) {
        const pellet =
          j === 0
            ? d
            : direction(
                p.yaw + (a.streams.combat() - 0.5) * 0.23,
                p.pitch + (a.streams.combat() - 0.5) * 0.18,
              );
        shoot(a, attack, pellet, range, damage);
      }
  },
  [WeaponId.SniperRifle]: (a, attack, d, range, damage, useAlt) => {
    shoot(a, attack, d, range, damage * (useAlt ? 0.78 : 1), useAlt ? 8 : 0, 0, useAlt);
  },
  [WeaponId.Minigun]: (a, attack, d, range, damage) => {
    shoot(a, attack, d, range, damage);
  },
  [WeaponId.RocketLauncher]: (a, attack, d, _range, damage, useAlt) => {
    const p = attack.owner.view;
    if (useAlt)
      for (const yaw of [-0.25, 0, 0.25])
        launch(a, attack, direction(p.yaw + yaw, p.pitch), damage * 0.48, 'rocket', 18, 3.2, true);
    else launch(a, attack, d, damage, 'rocket', 31, 4.4);
  },
  [WeaponId.Bow]: (a, attack, d, range, damage, useAlt, charge) => {
    const p = attack.owner.view;
    if (useAlt) {
      const dest = aimPoint(a, attack.owner, range);
      a.fx('mark', dest, areaRadius(attack, 4.6), 14, { owner: p.id, weapon: attack.weapon });
      a.after(13, () => {
        for (let k = 0; k < 8; k++) {
          const offset = plus(dest, direction((k * Math.PI) / 4), 2);
          a.fx('shot', at(offset, 9), 0.09, 8, { to: offset, owner: p.id, weapon: attack.weapon });
        }
        area(a, attack, dest, 4.6, damage * 0.72);
      });
    } else shoot(a, attack, d, range, damage * (0.42 + (0.83 * charge) / 23), charge >= 20 ? 2 : 0);
  },
  [WeaponId.Crossbow]: (a, attack, d, range, damage, useAlt) => {
    shoot(a, attack, d, range, damage * (useAlt ? 0.76 : 1), 0, useAlt ? 2.7 : 0);
  },
  [WeaponId.Staff]: (a, attack, d, range, damage, useAlt) => {
    if (useAlt) shoot(a, attack, d, range, damage * 0.22, 1, 0, true);
    else {
      launch(a, attack, d, damage, 'orb', 32, 2.2);
      mirror(a, attack, range, damage);
    }
  },
  [WeaponId.Wand]: (a, attack, d, range, damage, useAlt) => {
    if (useAlt) {
      const dest = aimPoint(a, attack.owner, range);
      weaponBlast(a, attack, dest, 5, 16, d.x, d.z);
      area(a, attack, dest, 5, damage * 4.6);
    } else shoot(a, attack, d, range, damage);
  },
  [WeaponId.GrenadeLauncher]: (a, attack, d, _range, damage) => {
    launch(a, attack, d, damage, 'grenade', 18, 4.2);
  },

  [WeaponId.Hammer]: null,
  [WeaponId.Greatsword]: null,
  [WeaponId.DualDaggers]: null,
  [WeaponId.Scythe]: null,
  [WeaponId.SwordAndShield]: null,
};
function inPlayState(m: Member) {
  return m.view.state === 'alive' || m.view.state === 'down';
}
