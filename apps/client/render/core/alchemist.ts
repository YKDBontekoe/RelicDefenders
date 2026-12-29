import type { Spell } from './spell-kit';
import { base, edge, facing, phase, strength, trail, origin } from './spell-kit';
import { droplet, splash, flame, spells, arcaneRune, eddy } from './combat-shapes';
import { palette, infuse, lightning, element } from './elemental';
import { noise, polar, out, puff } from './combat-motion';
import { PI, TAU, sin, min, sides } from './sculpt';
import { contactAt, displace } from './surface-response';
import { detonate } from './detonation';

export const venom: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  const n = pass.detailed ? 9 : 4;
  edge(pass, f, k, palette.poison);
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n;
    const d = (0.41 + 0.37 * noise(f.id, i)) * min(f.radius, 5);
    const q = polar(
      pass,
      p,
      angle,
      d * out(t * 2.15),
      0.17 + d * sin(t * PI) * (0.42 + noise(f.id, i + 4) * 0.45),
    );
    const r = 0.16 + 0.13 * sin(t * PI);
    pass.put(splash, pass.between(p, q, r * 1.18), 0xacf747, a * (1 - 0.68 * t));
    pass.put(droplet, pass.pose(...q, angle, 2.8 * t, 0, r, r * 1.46, r), i % 2 ? 0xe5ff64 : 0x87ff7e, a);
    if (pass.detailed) puff(pass, q, 0.31 + 0.56 * t, 0x80ae38, a * 0.44);
  }
  displace(pass, contactAt(pass, f.x, f.y, f.z), f.id, k, 1.58, undefined);
};

export const flashFire: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  for (let i = 0; i < 3; i++) {
    const angle = (i * TAU) / 3 - 1.11 * t,
      q = polar(pass, p, angle, 1.18 + 0.67 * t);
    pass.put(flame, pass.pose(...q, angle + t, -0.44, 0, 0.78, 1.27 + 2.59 * sin(t * PI), 0.78), 0xffcf74, a);
  }
  detonate(pass, f, k);
};

export const storm: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  if (f.kind === 'soak') {
    edge(pass, f, k, palette.water);
    const n = pass.detailed ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const angle = (i * TAU) / n + 0.78 * t;
      const q = polar(pass, p, angle, 1.17 + 2.51 * out(t * 2), 0.24 + 0.97 * sin(PI * t));
      pass.put(splash, pass.between(p, q, 0.33), palette.water, 0.86 * a);
    }
    return;
  }
  const top = origin(pass, f, 2.66 + 0.71 * t);
  pass.put(eddy, pass.pose(...top, t * 5.7, 0, 0, 2.27, 0.97, 2.27), palette.lightning, a);
  const n = pass.detailed ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const q = polar(pass, p, (TAU * i) / n, 0.93 + 1.94 * out(t * 2));
    lightning(pass, top, q, f.id + i, t, 0.053, 0xbab4ff, a, i === 0);
  }
  pass.light(top, 0x8faeff, 4.35, a * 1.81);
};

export const elixir: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  const n = pass.detailed ? 7 : 4;
  edge(pass, f, k, 0x7bffa2);
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n + t;
    const q = polar(pass, p, angle, 1.42 + 0.49 * sin(i), 0.53 + 1.81 * t);
    for (const d of sides) {
      const r = polar(pass, q, angle + (d * PI) / 2, 0.42, 0.81);
      pass.put(spells.petal, pass.between(q, r, 0.69), d === 1 ? 0x6fffbd : 0xffe465, a);
    }
    if (i % 2 === 0)
      pass.put(spells.cross, pass.pose(q[0], q[1] + 0.96, q[2], facing(pass), 0, 0, 0.32), 0xa4ff87, a);
  }
};

export const transmutation: Spell = (pass, f, k) => {
  if (f.kind !== 'explosion') return;
  const p = base(pass, f),
    t = phase(pass, k),
    a = strength(pass, k);
  const motif = element(f.element);
  const color = palette[motif];
  edge(pass, f, k, color);
  if (pass.simplified(f)) {
    const q = polar(pass, p, f.element * 1.57 + t, 2.4, 1.08 + 1.93 * t);
    pass.put(arcaneRune, pass.pose(...q, facing(pass), 0, t * 0.7, 0.68), color, a);
    infuse(pass, motif, q, f.id, t, 1.28, a, 2);
    return;
  }
  const n = pass.detailed ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const yaw = (i * TAU) / n + t * 1.95 + f.element;
    const q = polar(pass, p, yaw, 1.1 + 2.7 * out(t * 1.5), 0.64 + 2.16 * t);
    pass.put(arcaneRune, pass.pose(...q, yaw, 0, 0.28 * t, 0.81), color, a * 0.72);
    const b = polar(pass, p, yaw + TAU / n, 1.1 + 2.7 * out(t * 1.5), 0.64 + 2.16 * t);
    trail(pass, q, b, 0.038, color, a * 0.5);
  }
  infuse(pass, motif, p, f.id, t, 3.31, a * 0.78, n);
  if (pass.density < 2) displace(pass, contactAt(pass, f.x, f.y, f.z), f.id, k, 2.21, undefined);
};
