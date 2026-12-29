import type { Spell } from './spell-kit';
import {
  base,
  edge,
  facing,
  formation,
  fracture,
  grow,
  phase,
  strength,
  surface,
  trail,
  origin,
} from './spell-kit';
import { palette, flare, infuse } from './elemental';
import { spells, gleam } from './combat-shapes';
import { noise, out, polar } from './combat-motion';
import { rangeStroke, contactAt, cracks, displace } from './surface-response';
import { sin, cos, min, max, atan2, PI, TAU, sides } from './sculpt';

const gold = palette.holy;

export const shieldRush: Spell = (pass, f, k) => {
  const t = phase(pass, k),
    a = strength(pass, k);
  if (f.kind === 'dash' && f.to) {
    const from = origin(pass, f),
      to = origin(pass, f.to, 1.05);
    const yaw = atan2(to[0] - from[0], to[2] - from[2]);
    for (const side of sides) {
      const head = polar(pass, to, yaw + (side * PI) / 2, 0.66, -0.23);
      trail(pass, polar(pass, from, yaw + (side * PI) / 2, 0.4, -0.23), head, 0.046, 0xffe6aa, a * 0.72);
      // The leading crest breaks around the runner, leaving an open sight line.
      const crest = polar(pass, to, yaw + side * 1.14, 0.84 + 0.93 * out(t * 1.8), 0.11);
      pass.put(
        spells.shield,
        pass.pose(...crest, yaw + side * 0.53, -0.26 + 0.21 * t, side * 0.16, 0.84, 1.08, 0.89),
        gold,
        a * 0.82,
      );
    }
  } else if (f.kind === 'shock') {
    edge(pass, f, k, gold);
    fracture(pass, f, k, 3.2, gold);
    flare(pass, base(pass, f), gold, t, 2.1, a);
  }
};

export const oath: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  edge(pass, f, k, 0x93d9ff);
  const n = pass.detailed ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const yaw = facing(pass) + ((i - (n - 1) * 0.5) * 3.99) / n;
    const r = 1.48 + out(t * 3.1) * 0.81;
    const q = polar(pass, p, yaw, r, 0.97);
    const h = grow(pass, k, (i % 2) * 0.07);
    if (h > 0.01)
      pass.put(
        spells.shield,
        pass.pose(...q, yaw, 0.29 * (1 - t), 0, 1.07, h * 1.25, 1),
        i % 2 ? 0xa9d9ff : 0xffe6a3,
        a,
      );
  }
};

export const warHorn: Spell = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  const yaw = facing(pass);
  const q = polar(pass, p, yaw, 0.3, 2.2 + 0.63 * out(t * 3));
  pass.put(spells.horn, pass.pose(...q, yaw, -0.2, t * 0.26, 1.26), gold, a);
  edge(pass, f, k, gold);
  const count = pass.detailed ? 8 : 4;
  for (let i = 0; i < count; i++) {
    const angle = (i * TAU) / count + yaw;
    const tip = polar(
      pass,
      p,
      angle,
      min(5, f.radius * 0.55) * (0.25 + 0.75 * out(t * 1.7)),
      1.57 + sin(PI * t) * 0.48,
    );
    const root = polar(pass, tip, angle + PI, 0.64 * (1 - t), -0.85);
    pass.put(spells.feather, pass.between(root, tip, 0.5), 0xffcf65, a);
  }
  infuse(pass, 'holy', p, f.id, k, 2.48, a, pass.detailed ? 10 : 4);
};

export const earthsplitter: Spell = (pass, f, k) => {
  if (!f.to) return;
  const t = phase(pass, k),
    a = strength(pass, k);
  const dx = f.to.x - f.x,
    dz = f.to.z - f.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) return;
  const yaw = atan2(dx, dz);
  const detailed = pass.detailed;
  const n = min(detailed ? 9 : 5, max(2, Math.ceil(length / 2.45)));
  const w = f.width ?? f.radius;
  // Raise two staggered banks of stone. Keep the centre of the attack open
  // so the caster can see which enemies were staggered down the lane.
  for (let i = 0; i < n; i++) {
    for (const side of sides) {
      const u = (i + 0.48 + 0.14 * side) / n;
      const x = f.x + dx * u,
        z = f.z + dz * u;
      const outside = side * w;
      const bx = x + outside * cos(yaw),
        bz = z - outside * sin(yaw);
      const by = surface(pass, bx, f.y - 1, bz);
      if (Number.isFinite(by))
        rangeStroke(
          pass,
          pass.point(bx, by, bz),
          yaw + PI / 2,
          min(0.52, (length / n) * 0.22),
          0.042,
          gold,
          a * 0.4,
        );
      const h = grow(pass, k, 0.34 * u);
      if (h < 0.001) continue;
      const seed = i * 2 + (side > 0 ? 1 : 0);
      const lateral = outside * (0.34 + 0.22 * noise(f.id, seed));
      const qx = x + cos(yaw) * lateral,
        qz = z - sin(yaw) * lateral;
      const y = surface(pass, qx, f.y - 1, qz);
      if (!Number.isFinite(y)) continue;
      const size = h * (1.29 + 0.99 * noise(f.id, seed + 20));
      const roll = -side * (0.24 + 0.23 * out(t * 2));
      pass.put(
        spells.tooth,
        pass.pose(qx, y - 0.052, qz, yaw, 0.23 + 0.18 * t, roll, 1.08, size, 1.28),
        0xffb565,
        a,
      );
      if (!detailed) continue;
      const hit = contactAt(pass, qx, y, qz);
      cracks(pass, hit, yaw - side * 1.29, min(1.86, Math.abs(lateral)) * h, gold, a * 0.83);
      if ((i + (side > 0 ? 1 : 0)) % 3 === 0) displace(pass, hit, f.id + seed, k, 1.66, yaw + side * 0.97);
      pass.put(gleam, pass.billboard(qx, y + size * 0.47, qz, size * 0.21), gold, a * 0.55);
    }
  }
};

export const citadel: Spell = (pass, f, k) => {
  if (f.kind !== 'shock') return;
  const light = pass.simplified(f);
  formation(
    pass,
    f,
    k,
    spells.tower,
    0xffdf93,
    min(6.6, f.radius * 0.73),
    light ? 1.82 : 3.7,
    light ? 3 : pass.detailed ? 9 : 5,
  );
  edge(pass, f, k, gold);
  if (!light) fracture(pass, f, k, 4.27, gold);
};
