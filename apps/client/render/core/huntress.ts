import type { Spell } from './spell-kit';
import { base, edge, facing, formation, grow, phase, strength, trail, origin, plumeFan } from './spell-kit';
import { spells, leaf, shard } from './combat-shapes';
import { infuse, palette } from './elemental';
import { out, polar } from './combat-motion';
import { sin, cos, PI, TAU, min, sides } from './sculpt';

export const split: Spell = (pass, f, k, _view, anchor) => {
  const a = strength(pass, k),
    t = phase(pass, k);
  if (f.kind === 'shot' && f.to) {
    // Each of the seven traces resolves separately against terrain, homing
    // and penetration. The bow flourish belongs only to their shared summon.
    const tip = origin(pass, f.to);
    trail(pass, anchor?.muzzle ?? origin(pass, f), tip, 0.023, 0xd7ff9a, a * 0.68);
    return;
  }
  if (f.kind !== 'summon') return;
  const yaw = f.heading == null ? facing(pass) : (f.heading * TAU) / 256;
  const socket = anchor?.muzzle ?? origin(pass, f, 0.77);
  // Seven short fletchings fan out at the bow. Flights and hit results
  // beyond this point come from the real projectiles and contacts.
  for (let i = -3; i <= 3; i++) {
    const angle = yaw + i * 0.025 * (f.width ?? 4);
    const end = polar(pass, socket, angle, 0.91 + 2.61 * out(t * 2), 0.25 + 0.26 * cos(i * 0.68));
    const tail = polar(pass, end, angle + PI, 0.97, -0.37);
    pass.put(spells.feather, pass.between(tail, end, 0.73), i === 0 ? 0xffdb82 : palette.nature, a);
    trail(pass, socket, tail, 0.019, palette.nature, a * 0.72);
  }
};

export const briars: Spell = (pass, f, k) => {
  const p = base(pass, f),
    t = phase(pass, k),
    a = strength(pass, k);
  formation(pass, f, k, spells.root, 0x93f291, min(f.radius, 5.6), 2.71, pass.detailed ? 11 : 5);
  edge(pass, f, k, palette.nature);
  const n = pass.detailed ? 10 : 4;
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n + t * 1.27;
    const q = polar(pass, p, angle, 1.1 + 0.87 * sin(i * 2.33), 0.64 + 1.43 * t);
    pass.put(leaf, pass.pose(...q, angle, -0.32, t * 3 + i, 0.17, 0.37, 0.17), 0xbaff7e, a);
  }
  infuse(pass, 'nature', p, f.id, t, 2.7, a, n);
};

export const quarry: Spell = (pass, f, k, view) => {
  const a = strength(pass, k),
    t = phase(pass, k),
    yaw = facing(pass);
  const p = base(pass, f);
  const q = polar(pass, p, yaw, 0, 1.48 + 0.79 * out(t * 4));
  pass.put(spells.sight, pass.pose(...q, yaw, 0, 0, 1.09), 0xffd457, a);
  edge(pass, f, k, 0xffd457);
  if (view.snapshot.markedUntil) return;
  let chosen = pass.detailed ? 8 : 3;
  for (const e of view.snapshot.enemies) {
    if (e.hidden || e.hp <= 0 || (e.x - f.x) ** 2 + (e.y - f.y) ** 2 + (e.z - f.z) ** 2 > f.radius ** 2)
      continue;
    // Tuck the pointed tips just above their shoulders, below health labels.
    const tip = origin(pass, e, e.flying ? 0.61 : 1.83);
    pass.put(spells.sight, pass.pose(...tip, yaw, 0, 0, 0.32), 0xffe682, a);
    if (!--chosen) break;
  }
};

export const vault: Spell = (pass, f, k) => {
  const a = strength(pass, k),
    t = phase(pass, k);
  const p = base(pass, f);
  edge(pass, f, k, palette.ice);
  const n = pass.detailed ? 9 : 5;
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n + 0.31;
    const q = polar(pass, p, angle, 1.16 + 2.32 * out(t * 2), 0.12 + 0.43 * sin(PI * t));
    const h = 0.28 + 1.43 * grow(pass, k);
    pass.put(shard, pass.pose(...q, angle, 0.9, 0, 0.23, h, 0.23), 0xadfeff, a);
  }
  infuse(pass, 'ice', p, f.id, t, 2.38, a, n);
};

export const wildHunt: Spell = (pass, f, k) => {
  if (f.kind !== 'summon') return;
  const scale = pass.simplified(f) ? 0.55 : 1;
  const p = origin(pass, f, 0.83),
    yaw = facing(pass),
    a = strength(pass, k),
    t = phase(pass, k);
  for (const side of sides) {
    const q = polar(pass, p, yaw + (side * PI) / 2, 0.36);
    pass.put(
      spells.wing,
      pass.pose(
        ...q,
        yaw,
        -0.19,
        side * (0.69 - 0.62 * out(t * 2)),
        side * 1.8 * scale,
        1.84 * scale,
        1.7 * scale,
      ),
      0x6fffbe,
      a,
    );
  }
  plumeFan(pass, p, yaw, k, 0x87ff9b, 3.1 * scale);
};
