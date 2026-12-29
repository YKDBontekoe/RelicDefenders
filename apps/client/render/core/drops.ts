import { SlotId, tiers } from '../../../../packages/progression/catalog';
import { equipment } from '../actors/equipment';
import { band, halo, line, mote } from '../world/ambient';
import type { View } from './api';
import type { Director } from './camera';
import { decal, ground, white } from './indicators';
import type { Environment, Stage } from './pipeline';
import { type V, Mat, O, T, TAU, color, cos, sin, dot, clamp } from './sculpt';

type Drops = NonNullable<Extract<View, { mode: 'mission' }>['drops']>;
const height = [0, 0, 0, 1.52, 2.104, 2.48, 2.84, 3.719];

function beam(stage: Stage, q: V, tier: number, c: number, t: number) {
  const h = height[tier];
  const tip: V = [q[0], q[1] + h, q[2]];
  const width = tier === 7 ? 0.072 : tier >= 4 ? 0.039 : 0.021;
  line(stage, q, tip, width, c, 0.74);
  stage.draw(
    'treasure-light',
    (s) =>
      s.lathe(
        O,
        [
          [0, 1.127],
          [0.816, 0.424],
          [1, 0.037],
        ],
        white,
        Mat.Mark,
        9,
        false,
        false,
      ),
    T(...q, 0, 0, 0, width * 4, h, width * 4),
    c,
    0.094,
    'add',
  );
  if (tier === 7) {
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 + t * 0.43;
      const p: V = [tip[0] + cos(a) * 0.328, tip[1] - 0.234, tip[2] + sin(a) * 0.328];
      line(stage, [q[0], tip[1] - 0.718, q[2]], p, 0.017, c, 0.72);
      mote(stage, p, 0.075, white, 0.84, 1.5, a);
    }
  }
}

function shimmer(stage: Stage, lens: Director, p: V, t: number, tier: number, c: number) {
  const n = 2 + tier;
  if (tier >= 4) band(stage, p, 0.384 + 0.079 * sin(t * 2.7), c, 0.63, false, true);
  for (let i = 0; i < n; i++) {
    const k = (t * 0.396 + i * 0.317) % 1,
      a = (TAU * i) / n + t * (tier >= 4 ? 1.514 : 0.84);
    const r = tier >= 4 ? 0.332 : 0.238;
    const v: V = [p[0] + sin(a) * r, p[1] + k * 0.986, p[2] + cos(a) * r];
    mote(stage, v, tier === 6 ? 0.058 : 0.032, c, 1 - k * 0.786, 1.53, a, tier === 6 ? 0.513 : 0);
  }
  if (tier >= 4) halo(stage, lens, [p[0], p[1] + 0.178, p[2]], 0.651, c, 0.339);
}

function model(stage: Stage, lens: Director, drop: Drops[number], q: V, c: number, t: number, rim: boolean) {
  const slot = drop.slot ?? SlotId.RelicI,
    weapon = slot === SlotId.MainHand ? (drop.weapon ?? -1) : -1;
  const key = 'equipment/' + slot + '/' + weapon;
  const k = drop.targeted ? 1.19 : 1;
  const yaw = t * 0.654;
  // Low-detail cast behind the item makes a lit contour without obscuring
  // the surface, and instances across all rarities of the same mesh.
  if (rim) {
    const d = lens.forward;
    stage.draw(
      key,
      (s) => s.cast(white, Mat.Light, white, () => equipment(s, slot, weapon)),
      T(q[0] + 0.076 * d[0], q[1] + 0.076 * d[1], q[2] + 0.076 * d[2], yaw, 0.074, 0, k * 1.092),
      c,
      drop.targeted ? 0.85 : 0.39,
      'add',
      undefined,
      0,
    );
  }
  stage.draw(
    key,
    (s) => equipment(s, slot, weapon),
    T(...q, yaw, 0.074, 0, k),
    white,
    1,
    'opaque',
    undefined,
    0,
  );
}

/** Draw the target first. Mesh, beam and particle budgets are independent
 * so distant valuables stay legible in a pile of ordinary gear. */
export function drawEquipment(stage: Stage, lens: Director, e: Environment, drops: Drops, low: boolean) {
  let models = 0,
    beams = 0,
    sparks = 0,
    markers = 0;
  const focus = drops.find((d) => d.targeted);
  const maxModels = low ? 14 : 32;
  const draw = (drop: Drops[number]) => {
    const tier = clamp(drop.rarity ?? 0, 0, 7);
    const valuable = tier >= 3;
    const distance = visibleDistance(lens, drop, valuable);
    if (distance === undefined) return;
    const close = drop.targeted || (distance < (low ? 13 : 19) ** 2 && models < maxModels);
    if (!close && (valuable ? beams >= 20 : markers >= 42)) return;
    const p = ground(lens.layout, drop);
    const c = color(tiers[tier].color);
    const phase = Math.abs(drop.x * 0.67 + drop.z * 1.992) % TAU;
    const t = (e.still || !close ? 0 : e.time) + phase;
    const q: V = [p[0], p[1] + 0.516 + 0.048 * cos(t * 2.23), p[2]];
    if (close) {
      decal(stage, p, 0.296, 0x151122, 0.536);
      model(stage, lens, drop, q, c, t, !!drop.targeted || distance < 10 ** 2);
      models++;
      if (drop.targeted) {
        band(stage, p, 0.489, white, 0.928, true, true);
        halo(stage, lens, q, 0.909, c, 0.484);
      }
      if (tier >= 2 && !low && sparks++ < 7) shimmer(stage, lens, p, t, tier, c);
    }
    const glow = tier > 0 || !close;
    if (glow || drop.targeted) {
      band(stage, p, 0.284 + 0.016 * tier, c, 0.82, true);
      if (glow) halo(stage, lens, q, close ? 0.621 : 0.74, c, close ? 0.383 : 0.67);
      markers++;
    }
    if (valuable && beams++ < 20) beam(stage, q, tier, c, t);
  };
  if (focus) draw(focus);
  for (const drop of drops) if (drop !== focus && (drop.rarity ?? 0) >= 3) draw(drop);
  for (const drop of drops) if (drop !== focus && (drop.rarity ?? 0) < 3) draw(drop);
}

function visibleDistance(lens: Director, drop: Drops[number], valuable: boolean) {
  const dx = drop.x - lens.eye[0],
    dz = drop.z - lens.eye[2],
    dy = drop.y - lens.eye[1];
  const distance = dx * dx + dz * dz + dy * dy;
  if (!drop.targeted && (distance > (valuable ? 68 : 32) ** 2 || dot([dx, dy, dz], lens.forward) < -1))
    return;
  return distance;
}
