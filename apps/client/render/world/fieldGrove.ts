import { cropRows, localAxis } from '../../../../packages/content/frontier/geography';
import {
  biomes,
  terrainSeed,
  shore,
  biomeAt,
  field,
  elevation,
  landSeed,
  type Cell,
} from '../../../../packages/content/frontier/land';
import { castleRules, cores } from '../../../../packages/content/frontier/rules';
import type { FrontierView } from '../../../../packages/sim/types';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import { Mat, T, O, type Sculpt, type V, random, clamp, sin, cos, TAU } from '../core/sculpt';
import { boulder, rockSpire } from './landscape';
import { canopy } from './fieldCanopies';
import { fir } from './fieldFirs';
import { regionStyle } from './regions';
import { halo, mote } from './ambient';
import { trail } from './fieldSurface';
import type { Wayside } from './waysides';

const local = (t: number) => localAxis(t, field.districts);

const knot = (k: number) => k * 2.39;

function chimney(s: Sculpt, kind: number) {
  const h = [2.55, 5.385, 8.298, 3.077, 1.35][kind];
  for (let i = 0; i < 7; i++) {
    const y = i === 0 ? h : h * (0.508 + 0.206 * sin(i * 7.9));
    const a = (i * TAU) / 6;
    const p: V = i === 0 ? [0, 0, 0] : [1.261 * sin(a), 0, 1.261 * cos(a)];
    const r = i === 0 ? 0.863 : 0.559;
    s.lathe(
      p,
      [
        [-1.147, r * 1.22],
        [y * 0.72, r],
        [y - 0.036, r * 0.923],
        [y, r * 0.873],
      ],
      0x332834,
      Mat.Stone,
      6,
      false,
      true,
      0x654954,
    );
    if (i % 3 === 0) {
      s.cylinder([p[0], y + 0.012, p[2]], r * 0.722, 0.043, 0xf16a32, Mat.Lava, 6);
      s.rod(
        [p[0], y, p[2] + r * 0.921],
        [p[0], y * 0.327, p[2] + r * 1.101],
        0.052,
        0xff893e,
        Mat.Hot,
        0.018,
        4,
      );
    }
  }
}
// Broad talus fans break up the red beds. The flank and cap share the same top ring.
function crag(s: Sculpt, kind: number, far: boolean) {
  const rng = random(kind * 479);
  const h = [0, 0, 2.38, 4.87, 8.29][kind];
  for (let i = 0; i < 3; i++) {
    const tall = h * (1 - 0.286 * i);
    const r = (2.36 + kind * 0.258) * (1 - 0.215 * i);
    const dx = i * 1.829,
      dz = sin(i * 3.69) * 2.751;
    const n = 8;
    const radii = Array.from({ length: n }, () => 0.685 + 0.421 * rng());
    const ring = (y: number, k: number, tilt: number): V[] =>
      radii.map((radius, j) => {
        const a = (TAU * j) / n;
        return [
          dx + radius * k * r * sin(a) + y * 0.072,
          y + tilt * sin(a + 0.716),
          dz + radius * k * r * cos(a),
        ];
      });
    const top = ring(tall, 0.741, 0.202);
    const ledge = ring(tall * 0.739, 0.802, 0.227);
    s.loft(
      [ring(-3.483, 1.56, 0), ring(tall * 0.382, 0.957, 0.591), ledge],
      0x60454a,
      Mat.Stone,
      false,
      false,
      0xc57750,
    );
    s.loft(
      [ledge, ring(tall * 0.784, 0.844, 0.226), ring(tall - 0.219, 0.81, 0.206), top],
      0xe8a575,
      Mat.Stone,
      false,
      false,
      0x864939,
    );
    s.loft([top, ring(tall + 0.099, 0.633, 0.18)], 0x9ab44c, Mat.Grass, false, true, 0xcdc36c);
    if (!far)
      for (let j = 0; j < 4; j++) {
        const a = (TAU * j) / 4 + 1.972 * i;
        boulder(s, [dx + sin(a) * r, -0.518, dz + cos(a) * r], 1.281 + 0.519 * rng(), 0xb07154, kind + j);
      }
  }
}
// Keep the valley floor open. The sandstone ledges emerge from the two rising banks.
function growth(biome: number, i: number, x: number, z: number) {
  if (biome !== 4) return i % 5;
  const v = local(z);
  const wall = Math.abs(local(x) - 19 * sin(v * 0.032) - 9 * sin(v * 0.074));
  if (wall < 42 || wall > 119) return i % 3;
  return 2 + (i % 3);
}

function tree(s: Sculpt, biome: number, kind: number, variant: number, far: boolean) {
  if (biome === 1 && kind < 2) return canopy(s, 'elder', 14.623 + kind * 1.76, variant, far);
  if (biome === 2 && kind === 0) return rockSpire(s, [0, -0.91, 0], 2.08, 9.239, 0x6880a4, true, 13);
  if (biome === 3) return chimney(s, kind);
  if (biome === 4 && kind > 1) return crag(s, kind, far);
  if (biome === 5 && kind < 3) return canopy(s, 'willow', 7.4 + kind * 0.51, variant, far);
  if (kind < 2 && biome !== 2) return canopy(s, kind ? 'maple' : 'oak', 6.8 + kind, variant, far);
  fir(s, biome, kind, variant, far);
}
function blocked(world: FrontierView, x: number, z: number) {
  if (world.holdings.some((c) => Math.hypot(x - c.x, z - c.z) < cores[c.level - 1].radius + 4)) return true;
  return world.sites.some((q) =>
    q.kind === 'settlement'
      ? Math.max(Math.abs(x - q.x), Math.abs(z - q.z)) < castleRules.settlementMargin
      : Math.hypot(x - q.x, z - q.z) < (q.kind === 'fort' ? 14 : 9),
  );
}
function barley(s: Sculpt, far: boolean) {
  for (let i = 0; i < (far ? 11 : 27); i++) {
    const a = knot(i),
      r = (i % 7) * 0.154;
    const x = r * sin(a),
      z = r * cos(a),
      w = 0.073 + 0.044 * Number(far);
    const h = 0.729 + 0.123 * sin(i * 7.713),
      c = i % 3 ? 0xdb9939 : 0xefbd52;
    s.tri([x - w, -0.29, z], [x + w, -0.29, z], [x + 0.129, h, z + 0.154], c, Mat.Leaf, [0, 1, 0]);
    s.tri(
      [x + 0.068, h - 0.273, z + 0.133],
      [x + 0.189, h - 0.165, z + 0.238],
      [x + 0.218, h + 0.077, z + 0.155],
      0xffda73,
      Mat.Leaf,
      [0, 1, 0],
    );
  }
}
function crops(stage: Stage, world: FrontierView, x: number, z: number, camera: Director) {
  if (!cropRows(local(x), local(z)) && Math.abs(local(x) + 51) > 58) return;
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 24; j++) {
      const a = x + i * 2,
        b = z + j * 2;
      const kind = cropRows(local(a), local(b));
      if (!kind || (kind === 2 && (i % 3 || j % 3))) continue;
      const d = Math.hypot(a - camera.eye[0], b - camera.eye[2]);
      if (d < 1.6 || d > 100 || blocked(world, a, b)) continue;
      if (kind === 2 && d < 13 && camera.obscuresHero([a, camera.eye[1], b], 3.8)) continue;
      const far = d > 26;
      const variant = kind === 1 ? 0 : landSeed(world.land.seed, a, b) % 3;
      stage.draw(
        'crop/' + kind + '/' + Number(far) + '/' + variant,
        (s) => (kind === 1 ? barley(s, far) : canopy(s, 'apple', 4.52, variant, far)),
        T(a, elevation(terrainSeed(world.land), a, b), b, knot(i + j)),
        0xffffff,
        1,
        'opaque',
        undefined,
        far ? 0 : 1,
      );
    }
}
function sparks(stage: Stage, lens: Director, center: V, t: number, ash: boolean) {
  const [x, y, z] = center;
  const c = ash ? 0xff8437 : 0xf9fc9c;
  for (let j = 0; j < 6; j++) {
    const a = j * 2.399 + t * 0.852;
    const f = (t * 0.385 + j / 6) % 1;
    const r = ash ? f * 1.119 : 3.839;
    const p: V = [x + r * cos(a), y + (ash ? 2.585 * f : 1.923 + 1.073 * sin(a * 1.475)), z + r * sin(a)];
    mote(stage, p, 0.047, c, 0.86);
    if (j % 2 === 0) halo(stage, lens, p, 0.529, c, 0.41);
  }
}

function clearSight(camera: Director, x: number, z: number, scale: number, biome: number, kind: number) {
  const width = biome === 4 && kind > 1 ? 6.1 : kind < 2 ? 2.4 : 1.75;
  return !camera.obscuresHero([x, camera.eye[1], z], width * scale + 1.6);
}

function roomForGrowth(seed: number, x: number, z: number, biome: number, road: number) {
  const u = local(x),
    v = local(z);
  if (road < 3.7 || shore(seed, x, z, biome) < 3) return false;
  if (biome !== 0) return true;
  // Bare soil between the four planted beds is a lane too. Check the corners
  // of a tree's canopy so the row openings and the headland stay clear.
  const spread = 5.25;
  return !(
    cropRows(u, v) ||
    cropRows(u - spread, v - spread) ||
    cropRows(u - spread, v + spread) ||
    cropRows(u + spread, v - spread) ||
    cropRows(u + spread, v + spread)
  );
}

/** Keep the crossroads open. Thin distant plants in a stable order on low detail. */
function inGrove(x: number, z: number, range: number, low: boolean, index: number) {
  if (range > field.view + 12 || range < 1.6 || Math.hypot(x, z) < 13) return false;
  return !low || range <= 79 || index % 3 === 0;
}

/** Draw individual silhouettes so the camera can part tree cover and a growing estate clears its land. */
export function grove(
  stage: Stage,
  world: FrontierView,
  cell: Cell,
  camera: Director,
  e: Environment,
  waysides: readonly Wayside[] = [],
) {
  const seed = terrainSeed(world.land),
    size = field.chunk;
  const rng = random(landSeed(seed + 8, cell.x, cell.z));
  const cx = cell.x * size,
    cz = cell.z * size;
  const zone = biomeAt(seed, cx + 24, cz + 24);
  if (zone === 0) crops(stage, world, cx, cz, camera);
  const count = [24, 52, 22, 18, 14, 26][zone];
  for (let i = 0; i < count; i++) {
    const x = cx + size * rng(),
      z = cz + size * rng(),
      a = rng() * TAU,
      k = 0.52 + 0.82 * rng();
    const range = Math.hypot(x - camera.eye[0], z - camera.eye[2]);
    if (!inGrove(x, z, range, e.low, i)) continue;
    if (blocked(world, x, z)) continue;
    const biome = biomeAt(seed, x, z);
    const road = trail(x, z, biome);
    if (!roomForGrowth(seed, x, z, biome, road)) continue;
    const kind = growth(biome, i, x, z);
    const reach = biome === 4 && kind > 1 ? 8.8 * k : 1.55 * k;
    if (
      waysides.some(
        (p) => Math.abs(p.x - x) < p.radius + reach && Math.hypot(p.x - x, p.z - z) < p.radius + reach,
      )
    )
      continue;
    const y = elevation(seed, x, z),
      root = T(x, y - 0.18, z, a, 0, 0, k);
    if (i % 6 === 0) {
      stage.draw(
        'wildstone/' + biome,
        (s) => boulder(s, O, 0.77, regionStyle(biomes[biome].region).stone, 30),
        root,
      );
      continue;
    }
    // Sandstone shelves spread well beyond their first pillar. Leave both wheel tracks clear
    // even on the inside of a tight turn. The other trees need room only for their trunk.
    if (biome === 4 && kind > 1 && road < 3.2 + 8.8 * k) continue;
    if (range < 15 && !clearSight(camera, x, z, k, biome, kind)) continue;
    const far = range > (e.low ? 21 : 46);
    // Vary branch paths independently of planting order. A camera move
    // or a graphics change must leave the tree's silhouette in place.
    const variant = landSeed(seed, Math.floor(x), Math.floor(z)) % 3;
    const key = 'wildtree/' + biome + '/' + kind + '/' + Number(far) + '/' + variant;
    stage.draw(
      key,
      (s) => tree(s, biome, kind, variant, far),
      root,
      0xffffff,
      1,
      'opaque',
      undefined,
      far ? 0 : 1,
      undefined,
      clamp((range - 1.6) / 2),
    );
    if (range < 31 && kind === 1 && [1, 3].includes(biome))
      sparks(
        stage,
        camera,
        [x, y + (biome === 3 ? 5.385 * k - 0.16 : 0), z],
        e.still ? 0 : e.time,
        biome === 3,
      );
  }
}
