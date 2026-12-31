import { CompanionId as Pet, type CatalogTable } from '../../../../packages/content/ids';
import {
  type Spell,
  arcPoint,
  base,
  edge,
  facing,
  markHeight,
  origin,
  phase,
  strength,
  trail,
} from './spell-kit';
import {
  spells,
  flame,
  droplet,
  splash,
  arcaneRune,
  eddy,
  voidHeart,
  shard,
  foam,
  prism,
} from './combat-shapes';
import { palette, lightning, infuse } from './elemental';
import { sin, cos, clamp, min, PI, TAU, type V, sides } from './sculpt';
import { contactAt, displace, rangeStroke, boundary } from './surface-response';
import { out, noise, polar, glow } from './combat-motion';
import { formTones } from '../companions/companion-tones';
import { drawGrove } from './companion-posts';
import type { CombatBudget } from './combat-budget';
import type { Effect } from '../../../../packages/sim/types';

// Independent pet and hero sockets permit simultaneous commands. A new
// companion never inherits an old companion's casting pose or mouth beam.
const mouth = (pass: CombatBudget, f: Effect, anchor?: Parameters<Spell>[4]) =>
  anchor?.pet ?? origin(pass, f, f.kind === 'summon' ? -0.82 : 0);
const center = (pass: CombatBudget, f: Effect) => origin(pass, f, -1.8);
function wings(pass: CombatBudget, p: V, yaw: number, t: number, c: number, a: number, r: number) {
  for (const d of sides) {
    const tilt = d * (0.39 + 0.63 * sin(t * PI * 2));
    pass.put(spells.wing, pass.pose(...p, yaw, -0.36, tilt, r * d, r, r), c, a);
  }
}
const dragon: Spell = (pass, f, k, _view, anchor) => {
  const t = phase(pass, k),
    a = strength(pass, k);
  const p = mouth(pass, f, anchor);
  if (!f.to) {
    if (anchor?.pet) glow(pass, p, 0.54, palette.fire, a);
    return;
  }
  const b = origin(pass, f.to),
    n = pass.detailed ? 11 : 6;
  const dx = b[0] - f.x,
    dz = b[2] - f.z;
  const yaw = Math.atan2(dx, dz);
  const width = f.width ?? 0.3;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.4) / n;
    const q = arcPoint(pass, p, b, u, 0.26);
    const angle = yaw + sin(11 * u - 6 * t) * 0.43;
    const s = 0.31 + sin(PI * u) * 0.59;
    pass.put(
      flame,
      pass.pose(...q, angle, 1.31, 0, s, 1.93 * s, s),
      i % 2 ? 0xff9637 : 0xffe5a9,
      a * (1 - 0.31 * u),
    );
    for (const d of sides) {
      const x = f.x + dx * u + d * width * cos(yaw),
        z = f.z + dz * u - d * width * sin(yaw);
      rangeStroke(pass, pass.point(x, f.y - 1, z), yaw + PI / 2, 0.41, 0.037, palette.fire, a * 0.4);
    }
  }
  trail(pass, p, b, 0.094, 0xffae4e, a);
  pass.light(p, palette.fire, 3.54, a * 2);
};
const owl: Spell = (pass, f, k, _view, anchor) => {
  const p = mouth(pass, f, anchor),
    t = phase(pass, k),
    a = strength(pass, k);
  const q = f.to ? origin(pass, f.to, 2.25 + 1.07 * out(t * 4)) : p;
  const yaw = facing(pass);
  pass.put(spells.sight, pass.pose(...q, yaw, 0, 0, 1.19), 0xffcf6d, a);
  for (const d of sides) {
    const rim = polar(pass, q, yaw + (d * PI) / 2, 0.63);
    pass.put(spells.cog, pass.pose(...rim, yaw, 0, d * t * 2.7, 0.58), 0x8cdaff, a);
  }
  if (f.to) {
    trail(pass, p, q, 0.032, 0x8cdaff, 0.71 * a);
    boundary(pass, origin(pass, f.to), f.radius, 0xffcf68, a * 0.41);
  }
};

const fox: Spell = (pass, f, k, view, anchor) => {
  const p = mouth(pass, f, anchor),
    a = strength(pass, k),
    t = phase(pass, k);
  const owner = view.snapshot.players.find((v) => v.id === f.owner);
  const end = owner ? origin(pass, owner, 1.03) : origin(pass, f, -0.77);
  for (let i = 0; i < 3; i++) {
    const q = arcPoint(pass, p, end, t, 0.96 + i * 0.19);
    const v = polar(pass, q, (TAU * i) / 3 + 4 * t, 0.48 * (1 - t), 0.11);
    pass.put(eddy, pass.pose(...v, t * 3.9 + i, 0.68, 0, 0.51), i === 0 ? 0xff9ddf : 0x89eaff, a);
    pass.put(prism, pass.pose(...v, t * PI, 0, 0, 0.12, 0.33, 0.12), 0xafffff, a);
  }
};
const golem: Spell = (pass, f, k) => {
  const p = center(pass, f),
    a = strength(pass, k),
    t = phase(pass, k);
  for (const d of sides) {
    const q = polar(pass, p, facing(pass) + d * 0.79, 1.79);
    for (let i = 0; i < 3; i++) {
      const v = polar(pass, q, facing(pass) + PI / 2, (i - 1) * 0.48, 0.11);
      pass.put(
        spells.tooth,
        pass.pose(...v, facing(pass), -0.34, d * 0.17, 0.78, 1.27 + 0.42 * sin(t * PI), 0.94),
        0xffdd9b,
        a,
      );
    }
    pass.put(spells.shield, pass.pose(q[0], q[1] + 1.71, q[2], facing(pass), 0.14, 0, 0.78), 0xffb873, a);
  }
  boundary(pass, p, f.radius, 0xffce73, a * 0.53);
  boundary(pass, p, 15, 0x93d9ff, a * 0.51);
  displace(pass, contactAt(pass, ...p), f.id, k, 2.63, undefined);
};
const phoenix: Spell = (pass, f, k, _view, anchor) => {
  const t = phase(pass, k),
    a = strength(pass, k);
  const from = mouth(pass, f, anchor),
    p = f.to ? origin(pass, f.to, 0.27) : from;
  const q = polar(pass, p, 0, 0, 0.36 + (f.to ? 1.97 : 1.02) * out(t * 1.6));
  wings(pass, q, facing(pass), t, 0xffb641, a, f.to ? 1.27 : 0.84);
  pass.put(flame, pass.pose(...p, t * PI, 0, 0, 0.61, f.to ? 2.27 : 1.44, 0.61), 0xffea95, a);
  if (f.to) trail(pass, from, q, 0.049, 0xffba70, 0.78 * a);
  infuse(pass, 'holy', q, f.id, t, 1.47, a, pass.detailed ? 10 : 4);
};
const slime: Spell = (pass, f, k) => {
  const a = strength(pass, k),
    t = phase(pass, k),
    p = center(pass, f);
  for (let i = 0; i < 5; i++) {
    const angle = (i * TAU) / 5 + t;
    const q = polar(pass, p, angle, 1.12 + 0.18 * sin(i + t * 6), 0.48 + 0.97 * t);
    const w = 0.41 + 0.13 * sin(i + t * 6);
    pass.put(droplet, pass.pose(...q, angle, -0.17, 0, w, w * 1.42, w), 0xa4fc81, a, 'body');
  }
  pass.put(spells.shield, pass.pose(f.x, f.y + 0.6, f.z, facing(pass), 0, 0, 0.53), 0x74ffac, a);
};
const wolf: Spell = (pass, f, k, _view, anchor) => {
  const a = strength(pass, k);
  const p = f.kind === 'bolt' ? origin(pass, f) : mouth(pass, f, anchor);
  if (f.kind === 'summon') {
    const yaw = facing(pass);
    for (const d of sides) {
      const q = polar(pass, p, yaw + (d * PI) / 2, 0.23, 0.31);
      pass.put(shard, pass.pose(...q, yaw, 0.81, d * 0.34, 0.094, 0.51, 0.12), 0xc7a3ff, a);
    }
  }
  if (f.to) lightning(pass, p, origin(pass, f.to), f.id, k, 0.043, 0xa785ff, a, true, 0.47);
};
const mimic: Spell = (pass, f, k, _view, anchor) => {
  // Coins tumble back into the chest. They have no pickup marker or amount.
  const p = mouth(pass, f, anchor),
    t = phase(pass, k),
    a = strength(pass, k);
  const count = pass.detailed ? 11 : 5;
  for (let i = 0; i < count; i++) {
    const u = clamp(t * 1.3 - (i % 3) * 0.12);
    const v = polar(
      pass,
      p,
      i * 2.399,
      (0.57 + noise(f.id, i) * 0.83) * sin(u * PI),
      0.24 + sin(u * PI) * (0.71 + noise(f.id, i + 4)),
    );
    pass.put(spells.coin, pass.pose(...v, i + u * 5, 0.29, t * 3.1, 0.162), 0xffdb79, a);
  }
};

const stag: Spell = (pass, f, k, view, anchor) => {
  if (f.kind === 'soak') {
    drawGrove(pass, base(pass, f), f.radius, f.id, (pass.tick - f.start) / 30, strength(pass, k));
    return;
  }
  const p = mouth(pass, f, anchor),
    t = phase(pass, k),
    a = strength(pass, k);
  for (const d of sides) {
    const q = polar(pass, p, facing(pass) + PI / 2, d * 0.31);
    pass.put(spells.root, pass.pose(...q, facing(pass), 0, d * 0.37, 0.63, 1.34, 0.68), 0xffdb7d, a);
  }
  for (const v of view.snapshot.players) {
    if (v.state !== 'alive' || (v.x - f.x) ** 2 + (v.y - f.y + 1.8) ** 2 + (v.z - f.z) ** 2 > f.radius ** 2)
      continue;
    const q = origin(pass, v, 1.33);
    const leaf = arcPoint(pass, p, q, t, 1.09);
    pass.put(spells.petal, pass.pose(...leaf, facing(pass), 0, t * 3.3, 0.62), 0x7dff9e, a);
    pass.put(spells.cross, pass.pose(...q, facing(pass), 0, 0, 0.34), 0xabff88, a);
  }
  boundary(pass, center(pass, f), f.radius, palette.nature, a * 0.42);
};
const beetle: Spell = (pass, f, k, view, anchor) => {
  const p = mouth(pass, f, anchor),
    a = strength(pass, k),
    t = phase(pass, k);
  pass.put(spells.cog, pass.pose(p[0], p[1] + 0.72, p[2], facing(pass), 0, 5.94 * t, 0.66), 0xffcc79, a);
  let count = pass.detailed ? 6 : 2;
  for (const v of view.snapshot.towers) {
    if ((v.x - f.x) ** 2 + (v.y - f.y + 1.8) ** 2 + (v.z - f.z) ** 2 > f.radius ** 2) continue;
    const q = origin(pass, v, 0.74);
    const b = arcPoint(pass, p, q, out(t * 1.26), 1.27);
    pass.put(spells.wrench, pass.pose(...b, facing(pass), 0, t * 6.28, 0.43), 0x99ecff, a);
    trail(pass, p, b, 0.024, 0x9fe5ff, a);
    if (!--count) break;
  }
  boundary(pass, center(pass, f), f.radius, 0x8edbff, a * 0.52);
};
const moth: Spell = (pass, f, k, view, anchor) => {
  const p = mouth(pass, f, anchor),
    t = phase(pass, k),
    a = strength(pass, k);
  const q = polar(pass, p, 0, 0, 1.42 * out(t * 2.4));
  wings(pass, q, facing(pass), t, 0xbd87ff, a, 0.92);
  pass.put(arcaneRune, pass.pose(...q, facing(pass), 0, 0, 0.53), 0xffc7ff, a);
  let count = pass.detailed ? 9 : 3;
  for (const e of view.snapshot.enemies) {
    if (e.hidden || e.hp <= 0 || pass.visibleDepth(e.x, e.y, e.z, 1) < 0.3) continue;
    const head = origin(pass, e, markHeight(e));
    pass.put(prism, pass.pose(...head, t * 2, 0, 0, 0.145, 0.16, 0.145), 0xe5a9ff, a);
    if (!--count) break;
  }
};
const otter: Spell = (pass, f, k, _view, anchor) => {
  const a = strength(pass, k);
  if (f.kind === 'summon') {
    const p = mouth(pass, f, anchor);
    infuse(pass, 'water', p, f.id, k, 1.47, a, 4);
    return;
  }
  const p = base(pass, f);
  const age = clamp((pass.tick - f.start) / 25);
  const progress = pass.quiet ? 0.32 : age;
  const n = pass.detailed ? 7 : 4;
  edge(pass, f, k, palette.water);
  // A crest collapses into broken, persistent ripples at the soaked spot.
  const crest = sin(PI * progress);
  const opacity = a * (1 - age ** 3);
  for (let i = 0; i < n && age < 1; i++) {
    const angle = (i * TAU) / n;
    const q = polar(pass, p, angle, min(f.radius, 5.9) * (0.47 + progress * 0.47), 0.12 + crest * 2.04);
    const b = polar(pass, p, angle, 0.51);
    pass.put(splash, pass.between(b, q, 0.46 - 0.26 * progress), 0x5acaff, opacity);
    const spray = polar(pass, q, angle, 0.48 * crest, 0.23 * crest);
    pass.put(droplet, pass.pose(...spray, angle, 1.14, 0, 0.14, 0.29, 0.14), 0xdfffff, opacity * crest);
  }
  if (!contactAt(pass, ...p).supported) return;
  const r = min(f.radius, 4) * (0.32 + 0.43 * progress);
  pass.put(foam, pass.pose(...p, 0, 0, 0, r, 0.008, r), 0xaffdff, a * 0.73);
  if (age < 1) displace(pass, contactAt(pass, ...p), f.id, age, 1.66, undefined);
};

const lynx: Spell = (pass, f, k, _view, anchor) => {
  const p = f.to ? base(pass, f.to) : mouth(pass, f, anchor);
  const a = strength(pass, k),
    t = phase(pass, k),
    yaw = facing(pass);
  // Rake the near side of the pack. Keep the ignition and edge on the hit.
  const front = polar(pass, p, yaw + PI, 1.11);
  for (let i = -1; i <= 1; i++) {
    const q = polar(pass, front, yaw + PI / 2, 0.59 * i, 0.39);
    const b = polar(pass, q, yaw + 1.13, 1.26, 1.96 + 1.06 * sin(PI * t));
    pass.put(flame, pass.between(q, b, 0.39), 0xffbb5c, a);
    trail(pass, q, b, 0.079, 0xff673a, a);
  }
  if (f.to) boundary(pass, p, f.radius, palette.fire, a * 0.47);
  infuse(pass, 'fire', p, f.id, t, 1.54, a, pass.detailed ? 5 : 2);
};
const finch: Spell = (pass, f, k, _view, anchor) => {
  const p = f.to ? base(pass, f.to) : mouth(pass, f, anchor);
  const a = strength(pass, k),
    t = phase(pass, k);
  const n = pass.detailed ? 8 : 4;
  for (let i = 0; i < n; i++) {
    const angle = (i * TAU) / n;
    const q = polar(pass, p, angle, 0.58 + 1.77 * out(t * 2), 0.3 + 1.66 * (1 - t));
    pass.put(spells.feather, pass.pose(...q, angle, 0.89, 0.31, 1.13), 0xacebff, a);
    pass.put(shard, pass.pose(...q, angle, 0.54, 0, 0.112, 0.85, 0.13), 0x77ccff, a);
  }
  if (f.to) boundary(pass, p, f.radius, palette.ice, a * 0.54);
};
const rift: Spell = (pass, f, k, _view, anchor) => {
  const p = f.to ? base(pass, f.to) : mouth(pass, f, anchor);
  const a = strength(pass, k),
    t = phase(pass, k);
  const lift = sin(t * PI);
  const r = 0.4 + lift * 0.4;
  const heart = polar(pass, p, 0, 0, 1.22 + 2.35 * lift);
  pass.put(voidHeart, pass.pose(...heart, t * 4, 0, 0, r, 1.2 * r, r), 0x9982ff, a);
  wings(pass, heart, facing(pass), t, 0x9f99ff, a, 1.21);
  for (let i = 0; i < 4; i++) {
    const angle = (i * PI) / 2 + t * 3.3;
    const q = polar(pass, p, angle, 0.51 + 3.1 * (1 - t), 0.42 + 1.56 * lift);
    pass.put(eddy, pass.pose(...q, angle, 0.64, 0, 0.97), palette.shadow, a);
    trail(pass, q, heart, 0.036, palette.lightning, 0.61 * a);
  }
  if (f.to) boundary(pass, p, f.radius, palette.shadow, a * 0.44);
};

const commands: CatalogTable<typeof Pet, Spell> = {
  [Pet.BabyDragon]: dragon,
  [Pet.MechanicalOwl]: owl,
  [Pet.SpiritFox]: fox,
  [Pet.StoneGolem]: golem,
  [Pet.Phoenix]: phoenix,
  [Pet.Slime]: slime,
  [Pet.ThunderWolf]: wolf,
  [Pet.Mimic]: mimic,
  [Pet.MossStag]: stag,
  [Pet.ClockworkBeetle]: beetle,
  [Pet.GlassMoth]: moth,
  [Pet.TideOtter]: otter,
  [Pet.EmberLynx]: lynx,
  [Pet.FrostFinch]: finch,
  [Pet.RiftRay]: rift,
};

export const commandEffect: Spell = (pass, f, k, view, owner) => {
  if (f.pet == null) return;
  const handler = commands[f.pet];
  const root = f.kind === 'summon' ? f.id : f.cast;
  const anchor = root != null && owner?.petCast === root ? owner : undefined;
  if (f.kind === 'summon' && !anchor?.pet && !f.to) {
    const player = view.snapshot.players.find((p) => p.id === f.owner);
    if (!player?.connected || player.active !== f.casterSlot || player.deck[player.active]?.pet !== f.pet)
      return;
  }
  const player = f.kind === 'summon' ? view.snapshot.players.find((p) => p.id === f.owner) : undefined;
  if (player?.petPost?.start === f.start) {
    depart(pass, f, k, anchor);
    return;
  }
  handler?.(pass, f, k, view, anchor);
};
/** A companion that leaves for its spot springs off in a swirl of its own color. */
const depart = (pass: CombatBudget, f: Effect, k: number, anchor?: Parameters<Spell>[4]) => {
  const p = anchor?.pet ?? center(pass, f),
    t = phase(pass, k),
    a = strength(pass, k);
  const color = formTones[f.pet!][1][3];
  for (let i = 0; i < 6; i++) {
    const q = polar(pass, p, (i * TAU) / 6 + t * 3, 0.3 + 0.7 * out(t * 2), 0.2 + 0.6 * t);
    pass.put(eddy, pass.pose(...q, t * 4 + i, 0.6, 0, 0.36), color, a * (1 - 0.6 * t));
  }
  glow(pass, p, 0.9, color, a * (1 - t));
};
