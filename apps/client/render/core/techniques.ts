import { WeaponId } from '../../../../packages/content/ids';
import type { Effect, Player, Projectile } from '../../../../packages/sim/types';
import { shotTone, type Anchor } from '../actors/arms';
import { drawWeapon, elements, shield } from '../actors/weapons';
import type { CombatBudget } from './combat-budget';
import { ease, glow, noise, out, polar, puff } from './combat-motion';
import { arcaneRune, blastwave, eddy, gleam, prism, ray, spark } from './combat-shapes';
import type { Stage } from './pipeline';
import {
  abs,
  atan2,
  clamp,
  cos,
  cross,
  hypot,
  max,
  min,
  PI,
  sin,
  sub,
  sum,
  T,
  TAU,
  unit,
  UP,
} from './sculpt';
import { scale, type V } from './sculpt';
import { base, fracture, strength } from './spell-kit';
import { boundary, cracks, contactAt, displace, surfaceHeight } from './surface-response';

type Paint = (pass: CombatBudget, f: Effect, k: number, tone: number, anchor?: Anchor) => void;
const pale = 0xfff6e2;
const steel = 0xb9c6d4;
const between = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const end = (pass: CombatBudget, f: Effect) => (f.to ? pass.point(f.to.x, f.to.y, f.to.z) : undefined);
/** Where a shot leaves the hero's hands, if the hero is on screen and still near it. */
const mouth = (pass: CombatBudget, f: Effect, anchor?: Anchor): V =>
  anchor && hypot(...sub(anchor.muzzle, [f.x, f.y, f.z])) < 2 ? anchor.muzzle : pass.point(f.x, f.y, f.z);

/** Corner brackets close in on the tagged foe and stay with it. */
const tagged: Paint = (pass, f, k, tone) => {
  const { right, up } = pass.lens;
  const age = pass.tick - f.start;
  const r = f.radius * (pass.quiet ? 1 : 1 + 1.6 * (1 - out(age / 9)));
  const turn = pass.quiet ? 0 : age * 0.035;
  const alpha = max(0.55, pass.strength) * ease((1 - k) * 9);
  const p: V = [f.x, f.y, f.z];
  for (let i = 0; i < 4; i++) {
    const at = (a: number, d: number): V =>
      sum(p, sum(scale(right, sin(a) * d * r), scale(up, cos(a) * d * r)));
    const a = turn + (i * PI) / 2;
    const tip = at(a, 0.86);
    for (const side of [-0.34, 0.34])
      pass.put(ray, pass.between(tip, at(a + side, 1.22), 0.026), tone, alpha);
  }
  glow(pass, p, r * 0.7, tone, 0.2 * alpha);
};
/** A flat cone of fire and smoke, with the hero already leaving the other way. */
const doubleBarrel: Paint = (pass, f, k, tone, anchor) => {
  const to = end(pass, f);
  if (!to) return;
  const from = mouth(pass, f, anchor);
  const dir = unit(sub(to, from));
  const across = unit(cross(dir, abs(dir[1]) > 0.96 ? [1, 0, 0] : UP));
  const lift = cross(across, dir);
  const a = strength(pass, k),
    t = pass.quiet ? 0.5 : out(k * 2.4);
  const n = pass.detailed ? 22 : 10;
  for (let i = 0; i < n; i++) {
    const angle = i * 2.399,
      wide = 0.6 * Math.sqrt((i + 0.5) / n);
    const d = unit(sum(dir, sum(scale(across, sin(angle) * wide), scale(lift, cos(angle) * wide))));
    const reach = f.radius * t * (0.72 + 0.28 * noise(f.id, i));
    const head = sum(from, scale(d, reach));
    const tail = sum(from, scale(d, reach * clamp(k * 1.7)));
    pass.put(spark, pass.between(tail, head, 0.07), i % 3 ? tone : pale, a);
  }
  glow(pass, sum(from, scale(dir, 0.5)), 1.9, 0xffa04c, a * (1 - k));
  if (pass.detailed)
    for (let i = 0; i < 6; i++) {
      const p = sum(from, scale(dir, 0.6 + i * 0.8 * t));
      p[1] += 0.3 * k;
      puff(pass, p, 0.5 + 0.9 * t + 0.1 * i, 0xb9a99a, 0.5 * a * (1 - k));
    }
};
/** One long rail with rings that mark how far through the wall it went. */
const rail: Paint = (pass, f, k, tone, anchor) => {
  const to = end(pass, f);
  if (!to) return;
  const from = mouth(pass, f, anchor);
  const a = strength(pass, k);
  pass.put(ray, pass.between(from, to, 0.15 * (1 - 0.7 * k)), tone, 0.7 * a);
  pass.put(ray, pass.between(from, to, 0.055), 0xffffff, a);
  const dir = unit(sub(to, from)),
    yaw = atan2(dir[0], dir[2]),
    pitch = atan2(dir[1], hypot(dir[0], dir[2]));
  const n = pass.detailed ? 7 : 3;
  for (let i = 0; i < n; i++) {
    const p = sum(from, scale(dir, 2.2 + i * 3.6));
    const r = 0.34 + (pass.quiet ? 0.3 : 0.75 * out(k * 2));
    pass.put(blastwave, pass.pose(...p, yaw, PI / 2 - pitch, 0, r), tone, 0.8 * a);
  }
  glow(pass, from, 1.1, tone, a);
};
/** A projectile shot out of the air bursts into a spark. */
const intercepted: Paint = (pass, f, k, tone) => {
  const p: V = [f.x, f.y, f.z];
  const a = strength(pass, k),
    t = pass.quiet ? 0.5 : out(k * 2);
  for (let i = 0; i < 8; i++) {
    const angle = (i * TAU) / 8 + noise(f.id, 1),
      rise = 0.7 * (noise(f.id, i + 2) - 0.3);
    const d: V = [sin(angle), rise, cos(angle)];
    pass.put(spark, pass.between(sum(p, scale(d, t * 0.5)), sum(p, scale(d, t * 1.25)), 0.05), tone, a);
  }
  pass.put(gleam, pass.pose(...p, noise(f.id, 9) * TAU, PI / 2, 0, 0.8 * (1 - k)), pale, a);
  glow(pass, p, 0.9, tone, a);
};
/** The shaft stands in the ground with everyone it caught strung along it. */
const skewer: Paint = (pass, f, k, tone, anchor) => {
  const to = end(pass, f);
  if (!to) return;
  const from = mouth(pass, f, anchor);
  const a = strength(pass, k);
  const head = pass.quiet ? to : between(from, to, out(k * 4));
  pass.put(ray, pass.between(between(from, head, clamp(k * 1.3)), head, 0.075), tone, a);
  pass.put(ray, pass.between(between(from, head, clamp(k * 1.1)), head, 0.03), 0xffffff, a);
  const dir = unit(sub(to, from));
  const n = pass.detailed ? 9 : 4;
  for (let i = 0; i < n; i++) {
    const p = between(from, head, 0.35 + (0.62 * i) / n),
      angle = i * 2.1 + k * 6;
    const side = unit(cross(dir, abs(dir[1]) > 0.96 ? [1, 0, 0] : UP));
    const q = sum(p, sum(scale(side, sin(angle) * 0.36), [0, cos(angle) * 0.36, 0]));
    pass.put(spark, pass.between(q, sum(q, scale(dir, -0.9)), 0.03), pale, 0.8 * a);
  }
  glow(pass, to, 1.2, tone, a);
};
/** A taut rope with a barbed head. */
const rope: Paint = (pass, f, k, _tone, anchor) => {
  const to = end(pass, f);
  if (!to) return;
  const from = mouth(pass, f, anchor);
  const a = min(1, strength(pass, k) * 1.5);
  const n = 10;
  const slack = (pass.quiet ? 0 : 0.16 * sin(k * 26)) * (1 - k);
  let p = from;
  for (let i = 1; i <= n; i++) {
    const q = between(from, to, i / n);
    q[1] += slack * sin((i / n) * PI * 3);
    pass.put(ray, pass.between(p, q, 0.035), i % 2 ? 0xd9b98a : 0x9a7a4e, a);
    p = q;
  }
  const dir = unit(sub(to, from));
  pass.put(prism, pass.pose(...to, atan2(dir[0], dir[2]), PI / 2, 0, 0.12, 0.42, 0.12), steel, a);
  glow(pass, to, 0.6, pale, 0.6 * a);
};
/** The crystal that repeats every orb. */
const focus: Paint = (pass, f, k, tone) => {
  const age = pass.tick - f.start,
    t = pass.quiet ? 0 : age / 30;
  const a = max(0.72, pass.strength) * ease((1 - k) * 14);
  const size = 0.6 * out(age / 8);
  const y = f.y + 0.09 * sin(t * 2.3);
  pass.put(
    prism,
    pass.pose(f.x, y - size * 0.7, f.z, t * 1.4, 0, 0, size * 0.42, size * 1.4, size * 0.42),
    tone,
    a,
  );
  for (const side of [-1, 1])
    pass.put(eddy, pass.pose(f.x, y, f.z, t * 2.2 * side, side * 0.6, 0, 0.72 * size), tone, 0.8 * a);
  pass.put(
    arcaneRune,
    pass.pose(f.x, y, f.z, atan2(-pass.lens.forward[0], -pass.lens.forward[2]), 0, 0, 0.5 * size),
    pale,
    0.5 * a,
  );
  glow(pass, [f.x, y, f.z], 1.1 * size, tone, 0.5 * a);
  boundary(pass, base(pass, f), 0.7, tone, 0.35 * a);
};
/** Two blades circle the hero once. */
const cutAround: Paint = (pass, f, k, tone) => {
  const a = strength(pass, k),
    t = pass.quiet ? 0.5 : out(k * 1.8);
  const p: V = [f.x, f.y, f.z];
  const n = pass.detailed ? 14 : 7;
  for (const half of [0, PI])
    for (let i = 0; i < n; i++) {
      const turn = half + t * 5 - i * 0.16;
      const r = f.radius * 0.86;
      pass.put(
        ray,
        pass.between(
          polar(pass, p, turn, r, 0.02 * i),
          polar(pass, p, turn - 0.17, r, 0.02 * i),
          0.075 * (1 - i / n),
        ),
        i < 2 ? pale : tone,
        a * (1 - i / n),
      );
    }
  boundary(pass, base(pass, f), f.radius, tone, 0.3 * a);
};
/** Hooked trails run from the whole arc back to the hero's feet. */
const reaped: Paint = (pass, f, k, tone) => {
  if (!f.to) return;
  const p = base(pass, f),
    yaw = atan2(f.to.x - f.x, f.to.z - f.z);
  const a = strength(pass, k),
    t = pass.quiet ? 0.4 : ease(k * 1.25);
  const n = pass.detailed ? 13 : 7;
  boundary(pass, p, f.radius, tone, 0.45 * a, yaw, 2.3);
  let last: V | undefined;
  for (let i = 0; i < n; i++) {
    const side = (i / (n - 1) - 0.5) * 2.3;
    const near = 1.2 + (f.radius - 1.2) * (1 - t);
    const curl = 0.5 * t;
    const head = polar(pass, p, yaw + side + curl, near, 0.5),
      tail = polar(pass, p, yaw + side, min(f.radius, near + 2.4), 0.36);
    pass.put(spark, pass.between(tail, head, 0.1), i % 2 ? tone : pale, a);
    if (last) pass.put(ray, pass.between(last, head, 0.055), tone, 0.75 * a);
    last = head;
  }
};
/** The crack opens from the hero outward and throws up splinters of light. */
const crack: Paint = (pass, f, k, tone) => {
  if (!f.to) return;
  const dx = f.to.x - f.x,
    dz = f.to.z - f.z,
    length = hypot(dx, dz) || 1,
    yaw = atan2(dx, dz);
  const a = strength(pass, k),
    front = pass.quiet ? 1 : out(k * 3);
  const n = Math.ceil(length / 1.5);
  for (let i = 0; i < n; i++) {
    const along = (i + 0.5) / n;
    if (along > front) break;
    const x = f.x + dx * along,
      z = f.z + dz * along;
    // Contact only counts right at the surface, so find the floor before asking what it is.
    const floor = surfaceHeight(pass.lens.layout, pass.map, x, z, f.y + 0.5);
    const hit = contactAt(pass, x, floor, z);
    if (!hit.supported || abs(floor - f.y) > 1.5) continue;
    const { point: p } = hit;
    const wobble = (noise(f.id, i) - 0.5) * 0.5;
    cracks(pass, hit, yaw + wobble, 2.4, tone, a);
    const age = pass.quiet ? 0.25 : clamp((front - along) * 2.4);
    const h = (1.1 + 0.9 * noise(f.id, i + 30)) * sin(PI * min(1, 0.25 + age)) * (1 - 0.6 * k);
    if (h > 0.05)
      pass.put(
        prism,
        pass.pose(p[0], p[1] - 0.1, p[2], yaw + i, 0.3 * wobble, wobble, 0.24, h, 0.24),
        tone,
        a,
      );
    if (i % 3 === 0) displace(pass, hit, f.id + i, k, 1.3, yaw);
    if (pass.detailed && i % 2) glow(pass, [p[0], p[1] + 0.3, p[2]], 0.9, tone, 0.5 * a);
  }
};
/** The ground answers a caught hammer or a hero at the end of the rope. */
const thump: Paint = (pass, f, k, tone) => {
  const p = base(pass, f),
    a = strength(pass, k);
  const r = f.radius * (pass.quiet ? 1 : out(k * 1.7));
  boundary(pass, p, r, tone, a);
  if (!pass.quiet) pass.put(blastwave, pass.pose(p[0], p[1] + 0.12, p[2], 0, 0, 0, r), tone, 0.7 * a);
  fracture(pass, f, k, f.radius * 0.6, tone);
  glow(pass, [p[0], p[1] + 0.6, p[2]], 1.6, tone, a * (1 - k));
};
const paints: Partial<Record<number, Paint>> = {
  [WeaponId.AssaultRifle]: tagged,
  [WeaponId.Shotgun]: doubleBarrel,
  [WeaponId.SniperRifle]: rail,
  [WeaponId.Minigun]: intercepted,
  [WeaponId.Bow]: skewer,
  [WeaponId.Crossbow]: (...args) => (args[1].to ? rope : thump)(...args),
  [WeaponId.Staff]: focus,
  [WeaponId.Greatsword]: crack,
  [WeaponId.DualDaggers]: cutAround,
  [WeaponId.Scythe]: reaped,
  [WeaponId.Hammer]: thump,
};
/** Draw what a mastery move did. Its effect is always replicated, so nothing here is a prediction. */
export function techniqueEffect(pass: CombatBudget, f: Effect, k: number, anchor?: Anchor) {
  paints[f.technique!]?.(pass, f, k, shotTone(f.technique!, f.element), anchor);
}

const heldMoves: number[] = [WeaponId.DualDaggers, WeaponId.Hammer, WeaponId.SwordAndShield];
/** Draw a weapon in flight with the finish it has in its owner's hands. */
export function thrownWeapon(
  stage: Stage,
  s: Projectile,
  owner: Player | undefined,
  t: number,
  still: boolean,
) {
  const weapon = s.technique!;
  if (!heldMoves.includes(weapon)) return false;
  const speed = hypot(s.vx, s.vy, s.vz);
  const yaw = atan2(s.vx, s.vz),
    pitch = -atan2(s.vy, hypot(s.vx, s.vz));
  const h = owner?.deck[owner.active];
  const slot = h?.weapons.indexOf(weapon) ?? -1;
  const finish = h?.finishes?.[slot] ?? 0;
  const moving = speed > 1 && !still;
  if (weapon === WeaponId.SwordAndShield) {
    stage.draw(
      'thrown guard/' + [s.element, finish].join('/'),
      (m) => shield(m, steel, 0xc89b4a, elements[s.element] ?? elements[0], 0.84, false, finish),
      T(s.x, s.y, s.z, moving ? t * 19 : yaw, PI / 2),
    );
    return true;
  }
  const spin = moving ? t * (weapon === WeaponId.Hammer ? 17 : 26) : 0;
  drawWeapon(
    stage,
    T(s.x, s.y, s.z, yaw, pitch + (moving ? spin : PI / 2)),
    weapon,
    s.element,
    0,
    1,
    1,
    undefined,
    finish,
  );
  return true;
}
/** Which hand is empty because its weapon is in the air. */
export function emptyHand(p: Player, projectiles: readonly Projectile[]) {
  const h = p.deck[p.active];
  if (!h.techniques) return;
  const weapon = h.weapons[h.weapon];
  if (weapon !== WeaponId.Hammer && weapon !== WeaponId.SwordAndShield) return;
  if (!projectiles.some((s) => s.owner === p.id && s.technique === weapon)) return;
  return weapon === WeaponId.Hammer ? 'main' : 'off';
}
