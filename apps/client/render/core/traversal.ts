import { floorAt } from '../../../../packages/content/layout';
import type { Effect, Player } from '../../../../packages/sim/types';
import type { Anchor } from '../actors/arms';
import type { CombatBudget } from './combat-budget';
import { arcaneRune, spells, spark, prism } from './combat-shapes';
import { ease, out, polar } from './combat-motion';
import { contactAt, displace } from './surface-response';
import { atan2, clamp, PI, sides, sin } from './sculpt';
import {
  arcPoint,
  edge,
  formation,
  fracture,
  origin,
  phase,
  strength,
  trail,
  type Mission,
} from './spell-kit';

const wind = 0x75edff,
  sun = 0xffbc53;
type Cue = NonNullable<Player['traversal']>;

function dash(pass: CombatBudget, p: Player, cue: Cue, k: number) {
  if (!cue.from) return;
  const yaw = atan2(p.x - cue.from[0], p.z - cue.from[2]);
  const a = strength(pass, k),
    t = phase(pass, k);
  const at = origin(pass, p, 0.84);
  const start = pass.point(cue.from[0], cue.from[1] + 0.86, cue.from[2]);
  for (const d of sides) {
    const nose = polar(pass, at, yaw + d * 1.57, 0.39);
    const tail = polar(pass, arcPoint(pass, start, at, 0.74 * t * t, 0.12), yaw + d * 1.57, 0.86);
    trail(pass, tail, nose, 0.042, wind, a * 0.75);
    for (let i = 0; i < (pass.detailed ? 3 : 1); i++) {
      const q = arcPoint(pass, nose, tail, 0.09 + i * 0.17, 0.35);
      pass.put(spells.feather, pass.pose(...q, yaw, -1.17, d * (0.39 + t * 0.31), 0.38 - i * 0.064), wind, a);
    }
  }
}

function tether(pass: CombatBudget, p: Player, cue: Cue, k: number, anchor?: Anchor) {
  if (!cue.to) return;
  const start = anchor?.palm ?? anchor?.hand ?? origin(pass, p, 1.1);
  const end = pass.point(cue.to[0], cue.to[1] + 0.09, cue.to[2]);
  const a = strength(pass, k);
  const slack = pass.quiet ? 0 : 0.36 * (1 - out(k * 3.1)) + 0.045 * sin(k * PI * 4);
  const n = pass.detailed ? 9 : 3;
  let previous = start;
  for (let i = 1; i <= n; i++) {
    const next = arcPoint(pass, start, end, i / n, -slack);
    trail(pass, previous, next, i % 2 ? 0.038 : 0.026, i % 2 ? sun : 0xfffada, a);
    previous = next;
  }
  pass.put(spells.hook, pass.pose(...end, atan2(p.x - end[0], p.z - end[2]), -0.65, 0, 0.52), sun, a);
}

// Follow the nearest face that can support a wall run. Stop emitting
// material fragments as soon as the feet have cleared the lip.
function foothold(pass: CombatBudget, p: Player, cue: Cue, a: number) {
  const step = pass.quiet ? 0.46 : ((pass.tick - cue.start) % 6) / 6;
  let x = p.x,
    z = p.z,
    nearest = 0.67 ** 2;
  for (const s of pass.lens.layout.solids) {
    const u = clamp(p.x, s.x - s.w / 2, s.x + s.w / 2),
      v = clamp(p.z, s.z - s.d / 2, s.z + s.d / 2);
    const d = (p.x - u) ** 2 + (p.z - v) ** 2;
    if (d <= 0 || d > nearest || s.y > p.y + 0.22 || floorAt(s, u, v) < p.y + 0.22) continue;
    nearest = d;
    x = u;
    z = v;
  }
  const yaw = atan2(p.vx, p.vz);
  const foot = pass.point((x + p.x) * 0.5, p.y + 0.11, z + (p.z - z) * 0.5);
  for (let i = 0; i < 3; i++) {
    const q = polar(pass, foot, yaw, -0.51 * (i + step), -0.061 * i);
    pass.put(spells.cog, pass.pose(...q, yaw, PI / 2, -0.33, 0.21, 0.25, 0.14), sun, a * (1 - i * 0.25));
  }
  if (nearest < 0.67 ** 2) displace(pass, contactAt(pass, x, p.y + 0.22, z), cue.start, step, 0.67, yaw + PI);
}

function sails(pass: CombatBudget, p: Player, cue: Cue, a: number) {
  const t = (pass.tick - cue.start) / 30;
  const fold = pass.quiet ? 0 : 1 - out(t * 5) + 0.05 * sin(t * 5.4);
  for (const d of sides) {
    const root = polar(pass, origin(pass, p, 1.42), p.yaw + d * 1.57, 0.19);
    pass.put(
      spells.wing,
      pass.pose(...root, p.yaw + d * (0.21 + fold), 0.23, d * (0.09 + 0.48 * fold), d * 1.18, 1, 1),
      wind,
      a,
    );
    if (pass.detailed) {
      const tip = polar(pass, root, p.yaw + d * (2.03 + fold), 1.81, 0.6 + fold * 0.67);
      trail(pass, tip, polar(pass, tip, p.yaw, -1.02, 0.07), 0.019, wind, a * 0.69);
    }
  }
}

function plunge(pass: CombatBudget, p: Player, cue: Cue, a: number) {
  const h = pass.quiet || !cue.from ? 1.8 : clamp(cue.from[1] - p.y, 0.42, 3.8);
  const foot = origin(pass, p, 0.16);
  for (let i = 0; i < 4; i++) {
    const angle = (i * PI) / 2 + 0.6;
    const at = polar(pass, foot, angle, 0.38, 0.41);
    pass.put(prism, pass.pose(...at, angle, -0.37, 0, 0.15, 0.7, 0.15), sun, a);
    trail(pass, at, polar(pass, at, angle, 0.13, h), 0.04, sun, a * 0.66);
  }
}

function blink(pass: CombatBudget, cue: Cue, k: number) {
  if (!cue.to || !cue.from) return;
  const yaw = atan2(cue.to[0] - cue.from[0], cue.to[2] - cue.from[2]);
  const from = pass.point(cue.from[0], cue.from[1] + 1.16, cue.from[2]),
    to = pass.point(cue.to[0], cue.to[1] + 1.16, cue.to[2]);
  const t = phase(pass, k),
    a = strength(pass, k);
  for (const d of sides) {
    const place = d < 0 ? from : to,
      width = d < 0 ? 1 - t : out(5 * t);
    const c = d < 0 ? 0xc579ff : wind;
    pass.put(arcaneRune, pass.pose(...place, yaw, 0, 0, 0.44 + 0.94 * width, 1.18, 0.92), c, a);
    for (let i = 0; i < (pass.detailed ? 5 : 2); i++) {
      const f = (t * 1.4 + i * 0.23) % 1;
      const at = arcPoint(pass, from, to, f, 0.3 * sin(7 * i));
      const q = polar(pass, at, yaw + d * 1.57, 0.57 + 0.21 * sin(f * PI), sin(9 * f) * 0.4);
      pass.put(spark, pass.pose(...q, yaw, 1.57, 0, 0.045, 0.81, 0.045), c, a);
    }
  }
}

export function travel(pass: CombatBudget, view: Mission, anchors: Map<string, Anchor>, local: boolean) {
  if (pass.stale) return;
  for (const p of view.snapshot.players) {
    const cue = p.traversal;
    const end = cue?.end ?? Infinity;
    if (
      !cue ||
      (p.id === view.me) !== local ||
      !p.connected ||
      p.state !== 'alive' ||
      p.active !== cue.slot ||
      pass.tick < cue.start ||
      pass.tick >= end
    )
      continue;
    pass.traversal(local, cue.start);
    const age = pass.tick - cue.start;
    const k = age / (end - cue.start);
    const a = pass.strength * ease((end - pass.tick) / 2.8);
    switch (cue.skill) {
      case 'teleport':
        blink(pass, cue, k);
        break;
      case 'airDash':
        dash(pass, p, cue, k);
        break;
      case 'grapple':
        tether(pass, p, cue, k, anchors.get(p.id));
        break;
      case 'wallRun':
        foothold(pass, p, cue, a);
        break;
      case 'glide':
        sails(pass, p, cue, a);
        break;
      case 'slam':
        plunge(pass, p, cue, a);
        break;
    }
  }
}

export function landing(pass: CombatBudget, view: Mission, f: Effect, k: number) {
  if (f.mobility === 'slam') {
    edge(pass, f, k, sun);
    formation(pass, f, k, spells.tooth, sun, f.radius * 0.77, 1.36, pass.detailed ? 10 : 5);
    fracture(pass, f, k, f.radius * 0.91, 0xf28d36);
    return;
  }
  // The extra dash tick from air dash / grapple has its own continuous trail.
  if (f.mobility) return;
  const p = view.snapshot.players.find((v) => v.id === f.owner);
  const yaw = p ? atan2(p.vx, p.vz) : 0;
  if (f.kind === 'dash' && p) {
    const t = phase(pass, k);
    for (const d of sides) {
      const tail = polar(pass, origin(pass, f, 0.48), yaw + (d * PI) / 2, 0.37);
      const q = polar(pass, origin(pass, p, 0.39), yaw + (d * PI) / 2, 0.39);
      trail(pass, arcPoint(pass, tail, q, t * t, 0.15), q, 0.024, 0xfcebc5, strength(pass, k) * 0.66);
    }
  }
  displace(pass, contactAt(pass, f.x, f.y, f.z), f.id, k, 0.94, f.kind === 'dash' ? yaw + PI : undefined);
}
