import type { Spell } from './spell-kit';
import { base, edge, facing, grow, phase, strength, trail, origin } from './spell-kit';
import { palette, lightning, flare } from './elemental';
import { spells, spark, arcaneRune } from './combat-shapes';
import { noise, out, polar } from './combat-motion';
import { detonate } from './detonation';
import { sin, cos, clamp, PI, TAU, type V, sides } from './sculpt';

const steel = 0x9fe7ff,
  brass = 0xffcf72;
export const charge: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  // Segments of the explosive casing peel away on the hit tick.
  const n = pass.detailed ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n + noise(f.id, 1);
    const q = polar(pass, p, angle, 0.2 + 2.32 * out(t), 0.19 + sin(t * PI) * (1.23 + 1.33 * noise(f.id, i)));
    pass.put(spells.shell, pass.pose(...q, angle, t * 6.92, i + t * 2.7, 0.72 - 0.44 * t), brass, a);
  }
  detonate(pass, f, k);
};

export const repair: Spell = (pass, f, k, view) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k),
    yaw = facing(pass);
  const c = 0x5dfbd6;
  for (const d of sides) {
    const q = polar(pass, p, yaw + d * 1.35, 1.37, 1.25 + 0.69 * out(t * 3));
    pass.put(spells.wrench, pass.pose(...q, yaw, 0.13, d * (0.62 - 0.71 * sin(PI * t)), 0.91), c, a);
    pass.put(spells.cross, pass.pose(q[0], q[1] + 0.72 + t, q[2], yaw, 0, 0, 0.28), 0xaaff95, a);
  }
  edge(pass, f, k, c);
  let targets = pass.detailed ? 6 : 2;
  for (const tower of view.snapshot.towers) {
    if ((tower.x - f.x) ** 2 + (tower.y - f.y) ** 2 + (tower.z - f.z) ** 2 > f.radius ** 2) continue;
    const q = origin(pass, tower, 1.03);
    trail(pass, origin(pass, f, 1.17), q, 0.029, c, a * 0.74);
    pass.put(spells.cog, pass.pose(...q, yaw, 0, t * 3.23, 0.49), c, a);
    if (!--targets) break;
  }
};

export const overclock: Spell = (pass, f, k) => {
  const p = base(pass, f),
    t = phase(pass, k),
    a = strength(pass, k);
  if (f.kind === 'shock') {
    flare(pass, p, steel, t, 2.4, a);
    if (pass.detailed)
      for (let i = 0; i < 4; i++) {
        const end = polar(pass, p, (i * PI) / 2, 3.8, 0.17);
        lightning(pass, p, end, f.id + i, t, 0.031, steel, a, false, 0.97);
      }
    return;
  }
  const n = pass.detailed ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const yaw = facing(pass) + (i - (n - 1) * 0.5) * 1.21;
    const q = polar(pass, p, yaw, 1.16 + 1.31 * out(t * 2), 1.1 + 0.53 * cos(2 * i + 3 * t));
    const r = (i % 2 ? 0.76 : 1.04) * (0.52 + 0.48 * grow(pass, k));
    pass.put(
      spells.cog,
      pass.pose(...q, yaw, 0.12, (i % 2 ? 1 : -1) * t * t * 8.3, r),
      i % 2 ? brass : steel,
      a,
    );
    if (pass.detailed) trail(pass, p, q, 0.023, palette.lightning, a);
  }
  edge(pass, f, k, steel);
};

function crosshairs(pass: Parameters<Spell>[0], p: V, yaw: number, r: number, a: number, c: number) {
  for (let i = 0; i < 4; i++) {
    const angle = yaw + (i * PI) / 2;
    const q = polar(pass, p, angle, r, 0.31);
    const end = polar(pass, p, angle, r * 0.71, 0.13);
    for (const d of sides) trail(pass, polar(pass, q, angle + (d * PI) / 2, 0.27), end, 0.047, c, a);
  }
}

export const bombardment: Spell = (pass, f, k) => {
  const a = strength(pass, k),
    t = phase(pass, k);
  if (f.kind === 'mark') {
    const p = base(pass, f);
    edge(pass, f, k, brass);
    crosshairs(pass, p, 0, f.radius * (0.41 + 0.35 * (1 - out(t * 2))), a, brass);
    const remaining = pass.quiet ? 3 : clamp(Math.ceil((26 - (pass.tick - f.start)) / 4), 0, 5);
    for (let i = 0; i < remaining; i++) {
      const q = polar(pass, p, (i * TAU) / 5, 1.73, 2.53 + 0.3 * sin(i + t * 5));
      pass.put(spells.shell, pass.pose(...q, i, PI + 0.41, 0, 0.79), brass, a);
    }
    return;
  }
  if (f.kind === 'beam' && f.to) {
    const from = origin(pass, f),
      to = origin(pass, f.to);
    trail(pass, from, to, 0.085, brass, a);
    if (pass.detailed) pass.put(spark, pass.between(to, from, 0.22 * (1 - t)), 0xff8244, a);
  }
  if (f.kind === 'explosion') detonate(pass, f, k);
};

export const skyBattery: Spell = (pass, f, k) => {
  if (f.kind === 'beam' && f.to && (pass.quiet || pass.simplified(f))) {
    // Even the cheapest strike still connects the cannon to its true endpoint.
    lightning(pass, origin(pass, f), origin(pass, f.to), f.id, k, 0.062, steel, strength(pass, k), false);
  }
  if (f.kind !== 'mark') return;
  const a = strength(pass, k),
    t = phase(pass, k);
  const p = origin(pass, f, 5.91);
  // A segmented turret around the fixed discharge point. The barrels
  // index once per authoritative four-tick volley, including late joins.
  const turn = pass.quiet ? 0 : clamp((pass.tick - f.start - 8) / 48) * TAU;
  pass.put(spells.cog, pass.pose(...p, turn, PI * 0.36, 0, 1.66), steel, a);
  const n = pass.detailed ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const yaw = (i * TAU) / n + turn;
    const q = polar(pass, p, yaw, 1.81 + 0.34 * sin(PI * t), -0.47);
    pass.put(spells.shell, pass.pose(...q, yaw, PI + 0.33, 0, 1.53), steel, a);
    pass.put(arcaneRune, pass.pose(...q, yaw, 0, 0, 0.72), brass, a * 0.8);
  }
  edge(pass, f, k, steel);
  crosshairs(pass, base(pass, f), turn, 1.98, a, steel);
};
