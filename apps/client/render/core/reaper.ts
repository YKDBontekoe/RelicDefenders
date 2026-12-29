import type { Spell } from './spell-kit';
import {
  base,
  edge,
  facing,
  formation,
  fracture,
  phase,
  strength,
  trail,
  origin,
  arcPoint,
} from './spell-kit';
import { droplet, shard, spells, eddy } from './combat-shapes';
import { palette, infuse } from './elemental';
import { glow, noise, polar, out } from './combat-motion';
import { PI, TAU, sin, min, atan2 } from './sculpt';

const crimson = 0xff4b71,
  spectral = 0xa98dff;
export const price: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  const heart = origin(pass, f, 2.26 + 0.38 * sin(t * PI));
  const pulse = 0.46 + 0.11 * sin(t * PI * 4);
  pass.put(spells.heart, pass.pose(...heart, facing(pass), 0, 0, pulse), crimson, a);
  edge(pass, f, k, crimson);
  const n = pass.detailed ? 9 : 5;
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n + 1.98 * t + noise(f.id, i + 4) * 0.4;
    const r = (0.41 + 0.39 * noise(f.id, i)) * f.radius * (1 - t * t);
    const q = polar(pass, p, angle, r, 0.27 + 1.97 * t + 0.42 * sin(PI * t + i));
    const tail = polar(pass, q, angle - 0.58, 0.58, -0.41);
    if (pass.detailed)
      trail(pass, q, arcPoint(pass, q, heart, 0.55 + 0.43 * t, 0.33), 0.018, 0xff85b1, 0.49 * a);
    pass.put(droplet, pass.pose(...q, angle, -0.56, 0, 0.15, 0.38, 0.15), crimson, a, 'body');
    trail(pass, tail, q, 0.046, crimson, 0.79 * a);
  }
  if (!pass.quiet) glow(pass, heart, 0.53, crimson, a * 0.68);
};

export const shade: Spell = (pass, f, k) => {
  const a = strength(pass, k),
    t = phase(pass, k);
  if (f.kind === 'dash' && f.to) {
    const from = origin(pass, f, -1.23),
      to = origin(pass, f.to);
    const yaw = atan2(to[0] - from[0], to[2] - from[2]);
    const n = pass.detailed ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.62 * t) / n;
      const q = arcPoint(pass, from, to, u, 0.17);
      const h = 1.61 * (0.39 + 0.61 * u) * (1 - 0.58 * t);
      pass.put(
        spells.ghost,
        pass.pose(...q, yaw, 0.71 * (1 - u), 0, 1.03, h, 1.17),
        spectral,
        a * (0.31 + u * 0.65),
      );
    }
    trail(pass, from, to, 0.061, spectral, a * 0.83);
  } else if (f.kind === 'shock') {
    edge(pass, f, k, spectral);
    infuse(pass, 'shadow', base(pass, f), f.id, t, 2.4, a, pass.detailed ? 7 : 3);
  }
};

export const grave: Spell = (pass, f, k) => {
  const p = base(pass, f),
    t = phase(pass, k),
    a = strength(pass, k);
  edge(pass, f, k, 0x77c8ff);
  formation(pass, f, k, shard, 0xb7baff, min(4.5, f.radius * 0.73), 2.71, pass.detailed ? 7 : 4);
  const n = pass.detailed ? 5 : 2;
  for (let i = 0; i < n; i++) {
    const q = polar(pass, p, (TAU * i) / n + 0.78, 1.33, 1.92 * out(t * 1.72));
    pass.put(spells.ghost, pass.pose(...q, facing(pass), -0.14, 0.26 * sin(i), 1.16), 0x9adaff, a * 0.86);
  }
  fracture(pass, f, k, 2.65, 0x75baff);
};

export const harvest: Spell = (pass, f, k) => {
  const a = strength(pass, k),
    t = phase(pass, k),
    r = min(4.64, f.radius * 0.81);
  edge(pass, f, k, 0x8cffe3);
  const n = pass.detailed ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n - 0.83 + out(t * 1.31) * 4.91;
    const scale = r * (0.22 + 0.23 * i + 0.44 * sin(t * PI));
    pass.put(
      spells.scythe,
      pass.pose(f.x, f.y + 0.71 + i * 0.34, f.z, angle, 0.29 * sin(angle), 0.12, scale, 1.26, scale),
      i % 2 ? 0x9c6dff : 0x74ffe5,
      a,
    );
  }
  infuse(pass, 'shadow', base(pass, f), f.id, t, 3.8, a, pass.detailed ? 8 : 3);
};

export const nightParade: Spell = (pass, f, k) => {
  if (f.kind !== 'ring') return;
  const p = base(pass, f),
    t = phase(pass, k),
    a = strength(pass, k);
  const scale = pass.simplified(f) ? 0.53 : 1;
  const n = scale < 1 ? 2 : pass.detailed ? 7 : 3;
  for (let i = 0; i < n; i++) {
    const yaw = (i * TAU) / n + 2.89 * t;
    const q = polar(pass, p, yaw, 1.09 + min(8, f.radius * 0.53) * (1 - t) ** 2, 0.36 + 1.67 * sin(t * PI));
    pass.put(
      spells.ghost,
      pass.pose(
        ...q,
        facing(pass) + 0.4 * sin(yaw),
        0.29,
        0.39 * sin(2 * yaw),
        1.71 * scale,
        2.28 * scale,
        1.71 * scale,
      ),
      i % 2 ? 0x57ffe7 : spectral,
      a,
    );
    if (pass.detailed) pass.put(eddy, pass.pose(...q, yaw, 0, 0, 1.1), palette.shadow, a * 0.69);
  }
  edge(pass, f, k, spectral);
};
