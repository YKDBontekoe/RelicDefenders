import { trapAt } from '../../../../packages/content';
import { type CatalogTable, CompanionId } from '../../../../packages/content/ids';
import type { PetPost } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { ease, glow, noise, polar } from './combat-motion';
import {
  arcaneRune,
  bubbles,
  droplet,
  eddy,
  flame,
  foam,
  leaf,
  prism,
  shard,
  spells,
  splash,
  voidHeart,
} from './combat-shapes';
import { infuse, lightning, palette } from './elemental';
import { PI, TAU, type V, cos, min, sin } from './sculpt';
import { facing, trail } from './spell-kit';
import { boundary, surfaceHeight } from './surface-response';

/** Height above the spot and size of a companion that works away from its hero. */
const perch: CatalogTable<typeof CompanionId, { height: number; scale: number }> = {
  [CompanionId.BabyDragon]: { height: 6, scale: 1.9 },
  [CompanionId.MechanicalOwl]: { height: 2.3, scale: 1.25 },
  [CompanionId.SpiritFox]: { height: 0, scale: 0.9 },
  [CompanionId.StoneGolem]: { height: 0, scale: 2.6 },
  [CompanionId.Phoenix]: { height: 0.85, scale: 1.25 },
  [CompanionId.Slime]: { height: 0, scale: 1.9 },
  [CompanionId.ThunderWolf]: { height: 0, scale: 1.3 },
  [CompanionId.Mimic]: { height: 0, scale: 1.8 },
  [CompanionId.MossStag]: { height: 0, scale: 1.6 },
  [CompanionId.ClockworkBeetle]: { height: 0, scale: 1.2 },
  [CompanionId.GlassMoth]: { height: 1.9, scale: 1.4 },
  [CompanionId.TideOtter]: { height: 1.15, scale: 1.15 },
  [CompanionId.EmberLynx]: { height: 0, scale: 1.2 },
  [CompanionId.FrostFinch]: { height: 3.2, scale: 1.3 },
  [CompanionId.RiftRay]: { height: 3, scale: 1.4 },
};
export const postScale = (kind: number) => perch[kind]?.scale ?? 1;
/** Where the companion itself is at this moment, relative to the simulated spot. */
export function postPlace(kind: number, post: PetPost, seconds: number, still: boolean): V {
  const height = perch[kind]?.height ?? 0;
  const angle = still ? 0.6 : seconds * 1.15;
  if (kind !== CompanionId.BabyDragon) return [post.x, post.y + height, post.z];
  const reach = post.radius * 0.6;
  return [post.x + sin(angle) * reach, post.y + height, post.z + cos(angle) * reach];
}

type Scene = {
  pass: CombatBudget;
  post: PetPost;
  /** Middle of the area on the ground. */
  p: V;
  /** Presented position of the companion. */
  pet: V;
  /** Seconds since the companion was sent, held still with reduced motion. */
  t: number;
  a: number;
  /** Stable seed for this departure. */
  id: number;
};
const spin = (s: Scene, i: number, count: number, r: number, height: number, speed: number) =>
  polar(s.pass, s.p, (i * TAU) / count + s.t * speed, r, height);
/** Rest a point on the floor under it. Points beyond a ledge are left out. */
function settle({ pass, p }: Scene, q: V, lift = 0) {
  const y = surfaceHeight(pass.lens.layout, pass.map, q[0], q[2], p[1]);
  if (!Number.isFinite(y) || Math.abs(y - p[1]) > 1.6) return;
  q[1] = y + lift;
  return q;
}
const ring = (s: Scene, color: number, strength = 0.55, r = s.post.radius) => {
  boundary(s.pass, s.p, r, color, s.a * strength);
};

const scenes: CatalogTable<typeof CompanionId, (s: Scene) => void> = {
  [CompanionId.BabyDragon]: (s) => {
    ring(s, palette.fire);
    s.pass.light(s.pet, palette.fire, 3, s.a);
  },
  [CompanionId.MechanicalOwl]: (s) => {
    const { pass, a, t, pet, post } = s;
    ring(s, 0xffcf6d, 0.5);
    // Two beams sweep the road like a lighthouse.
    for (const d of [0, PI]) {
      const end = settle(s, polar(pass, s.p, t * 0.9 + d, post.radius * 0.82), 0.1);
      if (!end) continue;
      trail(pass, pass.point(pet[0], pet[1] + 1, pet[2]), end, 0.05, 0xffd76a, a * 0.16);
      glow(pass, end, 0.9, 0xffd76a, a * 0.4);
    }
    pass.put(spells.sight, pass.pose(pet[0], pet[1] + 1.95, pet[2], facing(pass), 0, 0, 0.7), 0xffcf6d, a);
    pass.light(pet, 0xffd76a, 4, a);
  },
  [CompanionId.SpiritFox]: (s) => {
    const { pass, a, t } = s;
    ring(s, 0xff8a7a, 0.4);
    for (let i = 0; i < 4; i++) {
      const q = spin(s, i, 4, 0.75, 0.5 + 0.4 * sin(t * 2 + i * 1.7), 1.7);
      pass.put(eddy, pass.pose(...q, t * 2 + i, 0.68, 0, 0.34), i % 2 ? 0xff9ddf : 0x89eaff, a * 0.8);
    }
  },
  [CompanionId.StoneGolem]: (s) => {
    const { pass, a } = s;
    ring(s, 0xffb873, 0.6);
    const n = pass.level ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const angle = (i * TAU) / n;
      const q = settle(s, polar(pass, s.p, angle, 2.3), -0.05);
      if (!q) continue;
      const h = 0.8 + 0.5 * noise(s.id, i);
      pass.put(spells.tooth, pass.pose(...q, angle, 0.24, 0, 0.6, h * min(1, s.t * 3), 0.6), 0xd9a06a, a);
    }
  },
  [CompanionId.Phoenix]: (s) => {
    const { pass, a, t, post } = s;
    ring(s, palette.fire, 0.65);
    const n = pass.level ? 11 : 6;
    for (let i = 0; i < n; i++) {
      const inner = i % 2;
      const q = settle(
        s,
        polar(pass, s.p, i * 2.399, inner ? 0.9 : post.radius * (0.45 + 0.4 * noise(s.id, i))),
      );
      if (!q) continue;
      const h = (inner ? 1.15 : 0.75) * (0.8 + 0.25 * sin(t * 7 + i * 2.1));
      pass.put(flame, pass.pose(...q, t + i, 0, 0, 0.36, h, 0.36), inner ? 0xffd070 : 0xff7a3a, a);
    }
    // The woven nest under the bird.
    for (let i = 0; i < 7; i++) {
      const q = spin(s, i, 7, 0.62, 0.22, 0);
      const b = spin(s, i + 1.5, 7, 0.78, 0.42, 0);
      pass.put(spells.root, pass.between(q, b, 0.16), 0x7a4030, a);
    }
    pass.light(s.pet, palette.fire, 4, a * 1.4);
  },
  [CompanionId.Slime]: (s) => {
    const { pass, a, t, post } = s;
    ring(s, 0x8fe04a, 0.7);
    pass.put(
      foam,
      pass.pose(...s.p, 0, 0, 0, post.radius * 0.94, 0.012, post.radius * 0.94),
      0x6fae3a,
      a * 0.85,
    );
    const n = pass.level ? 9 : 4;
    for (let i = 0; i < n; i++) {
      const u = pass.quiet ? 0.5 : (t * 0.6 + noise(s.id, i)) % 1;
      const q = settle(
        s,
        polar(pass, s.p, i * 2.399, post.radius * (0.35 + 0.55 * noise(s.id, i + 20))),
        0.05,
      );
      if (!q) continue;
      const w = 0.26 * sin(u * PI);
      pass.put(droplet, pass.pose(...q, i, 0, 0, w, w * 1.2, w), 0xa4fc81, a, 'body');
    }
  },
  [CompanionId.ThunderWolf]: (s) => {
    const { pass, a, pet, t } = s;
    for (let i = 0; i < 2; i++) {
      const from = polar(pass, pet, t * 5 + i * PI, 0.55, 0.3);
      const to = polar(pass, pet, t * 5 + i * PI + 1.6, 0.7, 1);
      lightning(pass, from, to, s.id + i, (t * 3) % 1, 0.03, 0x9fc8ff, a, true, 0.3);
    }
    pass.light(pet, palette.lightning, 2.4, a);
  },
  [CompanionId.Mimic]: (s) => {
    const { pass, a, t, pet, post } = s;
    ring(s, 0xffd34a, 0.5);
    const n = pass.level ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const u = pass.quiet ? 0.5 : (t * 0.55 + i / n) % 1;
      const q = polar(pass, pet, i * 2.399, 0.9 * u, 1 + sin(u * PI) * 1.1 - u);
      pass.put(spells.coin, pass.pose(...q, t * 5 + i, 0.3, t * 4, 0.16), 0xffdb79, a);
    }
    glow(pass, pass.point(pet[0], pet[1] + 1.1, pet[2]), 1.5, 0xffd34a, a * 0.5);
    pass.light(pet, 0xffd34a, min(4, post.radius), a * 1.2);
  },
  [CompanionId.MossStag]: (s) => {
    grove(s, s.post.radius, 0xd8ffb0);
    s.pass.light(s.pet, palette.nature, 3, s.a);
  },
  [CompanionId.ClockworkBeetle]: (s) => {
    const { pass, a, t, pet } = s;
    pass.put(spells.cog, pass.pose(pet[0], pet[1] + 1.5, pet[2], facing(pass), 0, t * 3, 0.36), 0xffcc79, a);
    for (const d of [-1, 1]) {
      const q = polar(pass, pet, facing(pass) + (d * PI) / 2, 0.62, 1.1);
      pass.put(spells.wrench, pass.pose(...q, facing(pass), 0, d * sin(t * 8) * 0.7, 0.32), 0x99ecff, a);
    }
  },
  [CompanionId.GlassMoth]: (s) => {
    const { pass, a, t, post } = s;
    ring(s, 0xd79bff, 0.6);
    // Rings of light sink from the wings to the road.
    for (let i = 0; i < 3; i++) {
      const u = pass.quiet ? (i + 0.5) / 3 : (t * 0.4 + i / 3) % 1;
      ring(s, i % 2 ? 0xffc86a : 0xd79bff, 0.5 * sin(u * PI), post.radius * (0.25 + 0.7 * u));
    }
    for (let i = 0; i < 4; i++)
      pass.put(
        arcaneRune,
        pass.pose(
          ...spin(s, i, 4, post.radius * 0.55, 1.2 + 0.25 * sin(t * 2 + i), 0.8),
          facing(pass),
          0,
          t,
          0.3,
        ),
        i % 2 ? 0xffc86a : 0xe5a9ff,
        a,
      );
  },
  [CompanionId.TideOtter]: (s) => {
    const { pass, a, t, pet, post } = s;
    const n = pass.level ? 9 : 5;
    const floor = pass.point(pet[0], post.y, pet[2]);
    for (let i = 0; i < n; i++) {
      const angle = (i * TAU) / n;
      const side = polar(pass, floor, angle, post.radius * 0.24);
      const crest = polar(pass, floor, angle, post.radius * 0.72, 0.95 + 0.25 * sin(t * 6 + i * 1.7));
      pass.put(splash, pass.between(side, crest, 0.62), i % 2 ? 0x5acaff : 0x8fe4ff, a);
      const drop = polar(pass, crest, angle, 0.25, 0.2 * sin(t * 9 + i));
      pass.put(droplet, pass.pose(...drop, angle, 1.1, 0, 0.12, 0.26, 0.12), 0xdfffff, a);
    }
    pass.put(foam, pass.pose(...floor, 0, 0, 0, post.radius, 0.012, post.radius), 0xaffdff, a * 0.8);
    pass.put(bubbles, pass.pose(floor[0], post.y + 0.4, floor[2], t * 2, 0, 0, 1.1), 0xdfffff, a);
  },
  [CompanionId.EmberLynx]: (s) => {
    const { pass, a, t, post } = s;
    for (let i = 0; i < 5; i++) {
      if (!((post.traps ?? 0) & (1 << i))) continue;
      const offset = trapAt(i);
      const q = settle(s, pass.point(post.x + offset.x, post.y, post.z + offset.z), 0.03);
      if (!q) continue;
      // A trap opens like a jaw with a coal glowing between its teeth.
      for (let j = 0; j < 6; j++) {
        const angle = (j * TAU) / 6 + i;
        const v = polar(pass, q, angle, 0.42);
        pass.put(spells.tooth, pass.pose(...v, angle, 0.5, 0, 0.17, 0.42, 0.17), 0xb0a6a8, a);
      }
      const h = 0.42 + 0.1 * sin(t * 8 + i * 2);
      pass.put(flame, pass.pose(...q, t + i, 0, 0, 0.17, h, 0.17), 0xff8a3a, a);
      boundary(pass, q, 1.6, 0xff6a3a, a * 0.6);
    }
  },
  [CompanionId.FrostFinch]: (s) => {
    const { pass, a, t, post } = s;
    ring(s, palette.ice, 0.65);
    const n = pass.level ? 18 : 8;
    for (let i = 0; i < n; i++) {
      const u = pass.quiet ? 0.5 : (t * 0.8 + noise(s.id, i)) % 1;
      const angle = i * 2.399 + t * 1.6;
      const q = polar(pass, s.p, angle, post.radius * (0.2 + 0.75 * noise(s.id, i + 40)), 3 * (1 - u));
      const w = 0.07 * sin(u * PI);
      pass.put(shard, pass.pose(...q, angle, 0.5, 0.3, w, w * 6, w), 0xc8f0ff, a);
    }
    for (let i = 0; i < 3; i++) {
      const q = spin(s, i, 3, post.radius * 0.6, 0.7 + i * 0.6, 1.4);
      pass.put(eddy, pass.pose(...q, t * 2 + i, 0.4, 0, 1.3, 0.5, 1.3), 0xa8e4ff, a * 0.6);
    }
  },
  [CompanionId.RiftRay]: (s) => {
    const { pass, a, t, post } = s;
    ring(s, 0xa883ff, 0.7);
    // The rift swells until it bursts.
    const full = min(1, (t * 30) / (post.end - post.start));
    const heart = pass.point(s.p[0], s.p[1] + 1.35, s.p[2]);
    const size = 0.45 + 0.6 * full + 0.05 * sin(t * 6);
    pass.put(voidHeart, pass.pose(...heart, t * 3, 0, 0, size, size * 1.1, size), 0x9982ff, a);
    for (let i = 0; i < 5; i++) {
      const u = pass.quiet ? 0.5 : 1 - ((t * 0.7 + i / 5) % 1);
      const q = polar(pass, s.p, i * 2.399 + t * 2, post.radius * 0.9 * u, 0.3 + 1.05 * (1 - u));
      pass.put(prism, pass.pose(...q, t * 4, 0, 0, 0.1, 0.24, 0.1), 0xffb060, a);
      trail(pass, q, heart, 0.03, 0xb89aff, a * 0.5 * (1 - u));
    }
    pass.light(heart, 0x9982ff, 4, a * (0.8 + full));
  },
};
/** Flowers that stand on the ground inside a healing area, with drifting petals. */
function grove(s: Scene, radius: number, color: number) {
  const { pass, a, t } = s;
  ring(s, palette.nature, 0.6, radius);
  const n = pass.level ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const r = radius * Math.sqrt((i + 0.8) / n) * 0.92;
    const q = settle(s, polar(pass, s.p, i * 2.399, r));
    if (!q) continue;
    const h = (0.45 + 0.5 * noise(s.id, i)) * ease(t * 2 - r / radius);
    const sway = 0.14 * sin(t * 1.8 + i);
    pass.put(leaf, pass.pose(...q, i, sway, 0, 0.19, h, 0.19), 0x6fd36a, a);
    if (i % 2) pass.put(spells.petal, pass.pose(q[0], q[1] + h, q[2], i, 0.5, sway, 0.2), color, a);
  }
  infuse(
    pass,
    'nature',
    s.p,
    s.id,
    pass.quiet ? 0.3 : (t * 0.4) % 1,
    radius * 0.55,
    a * 0.8,
    pass.level ? 6 : 2,
  );
}

/** Draw the area a companion works in. The simulation owns its position, size and end. */
export function drawPost(pass: CombatBudget, kind: number, post: PetPost, tick: number, pet: V) {
  const t = Math.max(0, tick - post.start) / 30;
  const fade = ease(min(t / 0.4, (post.end - tick) / 8));
  const p = pass.point(post.x, post.y + 0.04, post.z);
  if (fade > 0)
    scenes[kind]?.({ pass, post, p, pet, t: pass.quiet ? 0.7 : t, a: pass.strength * fade, id: post.start });
}
/** Show the grove that a wildheart leaves behind on a dodge. */
export function drawGrove(pass: CombatBudget, p: V, radius: number, id: number, seconds: number, a: number) {
  grove(
    {
      pass,
      p,
      pet: p,
      t: pass.quiet ? 0.7 : seconds,
      a,
      id,
      post: { x: p[0], y: p[1], z: p[2], radius, start: 0, end: 0 },
    },
    radius,
    0xffa8c8,
  );
}
