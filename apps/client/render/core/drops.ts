import { gearFinish, SlotId, tiers } from '../../../../packages/progression/catalog';
import { equipment } from '../actors/equipment';
import { band, halo, line, mote } from '../world/ambient';
import { dropBounds, type View } from './api';
import type { Director } from './camera';
import { decal, ground, white } from './indicators';
import type { Environment, Stage } from './pipeline';
import { type V, Mat, O, T, TAU, color, cos, sin, dot, clamp, atan2, hypot, sub, unit } from './sculpt';

type Drops = NonNullable<Extract<View, { mode: 'mission' }>['drops']>;
const height = [0, 0, 0, 1.52, 2.104, 2.48, 2.84, 3.719];

function beam(stage: Stage, q: V, tier: number, c: number, t: number) {
  const h = height[tier];
  const tip: V = [q[0], q[1] + h, q[2]];
  const width = tier === 7 ? 0.05 : tier >= 4 ? 0.031 : 0.019;
  line(stage, q, tip, width, c, 0.61);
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
  const n = 1 + Math.ceil(tier * 0.65);
  if (tier >= 4) band(stage, p, 0.384 + 0.079 * sin(t * 2.7), c, 0.63, false, true);
  for (let i = 0; i < n; i++) {
    const k = (t * 0.396 + i * 0.317) % 1,
      a = (TAU * i) / n + t * (tier >= 4 ? 1.514 : 0.84);
    const r = tier >= 4 ? 0.411 : 0.325;
    const v: V = [p[0] + sin(a) * r, p[1] + k * 0.986, p[2] + cos(a) * r];
    mote(stage, v, tier === 6 ? 0.058 : 0.032, c, 1 - k * 0.786, 1.53, a, tier === 6 ? 0.513 : 0);
  }
  if (tier >= 4) halo(stage, lens, [p[0], p[1] + 0.178, p[2]], 0.651, c, 0.339);
}

function model(stage: Stage, lens: Director, drop: Drops[number], q: V, c: number, t: number, rim: boolean) {
  const slot = drop.slot ?? SlotId.RelicI,
    weapon = slot === SlotId.MainHand ? (drop.weapon ?? -1) : -1;
  const finish = gearFinish(drop.rarity);
  const skin = weapon < 0 ? 0 : (drop.skin ?? 0),
    element = weapon < 0 ? 0 : (drop.element ?? 0);
  const variant = finish || skin || element ? '/' + finish + '/' + element + '/' + skin : '';
  const key = 'equipment/' + slot + '/' + weapon + variant;
  const k = drop.targeted ? dropBounds.focusScale : 1;
  // Keep the broad face visible from either shoulder, including a steep look
  // down. Rock gently about that bearing instead of turning through edge-on.
  const [x, y, z] = unit(sub(lens.eye, q));
  const yaw = atan2(x, z) + 0.286 * sin(t * 0.91);
  const pitch = clamp(-atan2(y, hypot(x, z)), -1.34, 0.26);
  // A small, depth-tested cast behind the object leaves its own colors legible.
  if (rim) {
    stage.draw(
      key,
      (s) => s.cast(white, Mat.Light, white, () => equipment(s, slot, weapon, finish, element, skin)),
      T(
        q[0] - 0.069 * x,
        q[1] - 0.069 * y,
        q[2] - 0.069 * z,
        yaw,
        pitch,
        0,
        k * (drop.targeted ? 1.079 : 1.043),
      ),
      c,
      drop.targeted ? 0.72 : 0.32,
      'add',
      undefined,
      0,
    );
  }
  stage.draw(
    key,
    (s) => equipment(s, slot, weapon, finish, element, skin),
    T(...q, yaw, pitch, 0, k),
    white,
    1,
    'opaque',
    undefined,
    0,
  );
}

// Distant markers carry the color on their own. Use a much softer glow
// under a close, opaque piece so it retains its painted highlights.
function dropHalo(stage: Stage, lens: Director, q: V, c: number, close: boolean) {
  halo(stage, lens, q, close ? 0.621 : 0.74, c, close ? 0.164 : 0.61);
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
    const size = drop.targeted ? dropBounds.focusScale : 1;
    const q: V = [p[0], p[1] + dropBounds.hover * size + 0.033 * cos(t * 1.93), p[2]];
    if (close) {
      decal(stage, p, 0.328, 0x0b1021, 0.34);
      decal(stage, p, 0.219, 0x070b15, 0.46);
      model(stage, lens, drop, q, c, t, !!drop.targeted || distance < 10 ** 2);
      models++;
      if (drop.targeted) {
        band(stage, p, 0.489, white, 0.928, true, true);
        halo(stage, lens, q, 0.881, c, 0.192);
      }
      if (tier >= 2 && !low && sparks++ < 7) shimmer(stage, lens, p, t, tier, c);
    }
    const glow = tier > 0 || !close;
    if (glow || drop.targeted) {
      band(stage, p, 0.284 + 0.016 * tier, c, 0.82, true);
      if (glow) dropHalo(stage, lens, q, c, !!close);
      markers++;
    }
    if (valuable && beams++ < 20) beam(stage, close ? [q[0], q[1] + 0.481 * size, q[2]] : q, tier, c, t);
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

const coreLight = 0xffb45c;
const relicLight = 0xff7ad1;
/** The named core of a fallen boss, shown to the whole party for as long as the reveal lasts. */
export function drawRelic(
  stage: Stage,
  lens: Director,
  e: Environment,
  relic: { at: { x: number; y: number; z: number }; start: number; end: number },
  tick: number,
) {
  const t = e.still ? 0 : e.time;
  const age = Math.max(0, tick - relic.start) / 30;
  // Rise out of the fallen boss, hang in the air, then leave with its finder.
  const shown = Math.min(1, age / 0.6) * Math.min(1, Math.max(0, (relic.end - tick) / 20));
  if (shown <= 0) return;
  const p = ground(lens.layout, relic.at);
  const q: V = [p[0], p[1] + 0.8 + 1.6 * Math.min(1, age / 1.2) + 0.12 * sin(t * 1.8), p[2]];
  stage.draw(
    'core/relic',
    (s) => {
      s.crystal([0, -0.6, 0], 0.36, 1.2, 0xffd9f1, Mat.Light, 6);
      for (const tilt of [0.6, -0.6])
        s.group(T(0, 0, 0, 0, tilt), () => s.ring(O, 0.72, 0.04, relicLight, Mat.Light, 28));
      s.ring(O, 0.86, 0.06, 0xd8a24a, Mat.Brass, 28);
    },
    T(...q, t * 1.1, 0, 0, 1.25 * shown),
  );
  halo(stage, lens, q, 3.2 + 0.3 * sin(t * 2.6), relicLight, 0.6 * shown);
  band(stage, p, 2.1, relicLight, 0.9 * shown, true, true);
  // Rings run outward from the moment it appears, so the party sees it from anywhere.
  for (const lag of [0, 0.35, 0.7]) {
    const k = e.still ? 1 : (age - lag) / 1.4;
    if (k > 0 && k < 1) band(stage, p, 1.5 + 13 * k, relicLight, 0.8 * (1 - k), true);
  }
  line(stage, [q[0], q[1] + 0.7, q[2]], [p[0], p[1] + 32, p[2]], 0.32 * shown, relicLight, 0.55);
  line(stage, [q[0], q[1] + 0.7, q[2]], [p[0], p[1] + 32, p[2]], 0.09 * shown, white, 0.9);
  for (let i = 0; i < 12; i++) {
    const k = (t * 0.22 + i / 12) % 1;
    const a = (TAU * i) / 12 + t * 0.8;
    mote(
      stage,
      [q[0] + sin(a) * (1.7 - k), p[1] + k * 6, q[2] + cos(a) * (1.7 - k)],
      0.09,
      relicLight,
      (1 - k) * shown,
      1.8,
      a,
    );
  }
}
/** A sealed core: a caged stone under a tall pillar of light that reads from across the map. */
export function drawCoreDrop(
  stage: Stage,
  lens: Director,
  e: Environment,
  at: { x: number; y: number; z: number },
) {
  const t = e.still ? 0 : e.time;
  const p = ground(lens.layout, at);
  const q: V = [p[0], p[1] + 0.95 + 0.07 * sin(t * 2.1), p[2]];
  decal(stage, p, 0.6, 0x0b1021, 0.4);
  stage.draw(
    'core/sealed',
    (s) => {
      s.crystal([0, -0.42, 0], 0.27, 0.84, 0xffd49a, Mat.Light, 6);
      for (const tilt of [0.5, -0.5])
        s.group(T(0, 0, 0, 0, tilt), () => s.ring(O, 0.46, 0.035, 0xd8a24a, Mat.Brass, 24));
      s.ring(O, 0.52, 0.045, 0x5a4a6a, Mat.Metal, 24);
    },
    T(...q, t * 0.8),
  );
  halo(stage, lens, q, 1.5 + 0.12 * sin(t * 3.4), coreLight, 0.5);
  band(stage, p, 0.95, coreLight, 0.85, true, true);
  band(stage, p, 0.95 + ((t * 0.5) % 1) * 1.1, coreLight, 0.6 * (1 - ((t * 0.5) % 1)), true);
  line(stage, q, [q[0], q[1] + 15, q[2]], 0.11, coreLight, 0.5);
  line(stage, q, [q[0], q[1] + 15, q[2]], 0.035, white, 0.8);
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.3 + i / 6) % 1;
    const a = (TAU * i) / 6 + t;
    mote(stage, [q[0] + sin(a) * 0.55, p[1] + k * 3.4, q[2] + cos(a) * 0.55], 0.06, coreLight, 1 - k, 1.6, a);
  }
}
