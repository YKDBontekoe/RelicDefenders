import {
  biomeAt,
  terrainSeed,
  isLegacy,
  shore,
  biomes,
  elevation,
  field,
  landSeed,
  cellKey,
  type Cell,
} from '../../../../packages/content/frontier/land';
import {
  cropRows,
  localAxis,
  waterline,
  cartTrack,
  marketLane,
} from '../../../../packages/content/frontier/geography';
import {
  Mat,
  type Sculpt,
  type V,
  UP,
  random,
  blend,
  tint,
  clamp,
  sin,
  cos,
  unit,
  fieldTint,
} from '../core/sculpt';
import { groundBlend, strongestRegion } from '../../../../packages/content/frontier/relief';
import { regionStyle } from './regions';
import { boulder, tuft } from './landscape';
import { leaf, lily } from './gardens';
import { cartRuts, pathDust } from './fieldTracks';
import { groundShade, moisture, wildflowers } from './fieldFlora';
import { shortGrass } from './fieldSward';
import { beneath, type Layout } from '../../../../packages/content/layout';
import type { FrontierView } from '../../../../packages/sim/types';

const size = field.chunk;
const local = (t: number) => localAxis(t, field.districts);

export function trail(x: number, z: number, biome: number) {
  const u = local(x),
    v = local(z);
  const high = Math.abs(u - 12 * sin(z * 0.026));
  const cross = Math.abs(v + 7 * cos(x * 0.042));
  const villageRoad = Math.hypot(Math.max(0, Math.abs(u - 14) - 49), v + 168);
  const approach = Math.hypot(u - 14 - marketLane(biome, v + 166), Math.max(0, Math.abs(v + 84) - 84));
  return Math.min(high, cross, villageRoad, approach, cartTrack(u, v) * 1.21);
}

function topsoil(seed: number, biome: number, x: number, z: number, y: number, dye: number) {
  const country = biomes[biome],
    r = regionStyle(country.region);
  const variation = sin(x * 0.18) * cos(z * 0.14);
  const u = local(x),
    v = local(z);
  const edge = shore(seed, x, z, biome);
  if (biome === 0 && cropRows(u, v)) return blend(0xb87543, 0xe3b44a, dye * 0.8);
  let soil = blend(r.turf, country.color, 0.45 + variation * 0.3);
  if (biome === 1) soil = blend(0x23504b, 0x68a74b, 0.46 + variation * 0.43);
  if (biome === 2) soil = blend(0xe4f1ff, 0xaac7e6, 0.55 + variation * 0.337);
  if (biome === 3) soil = blend(0x4c3a50, 0x9b5140, 0.45 + variation * 0.331 + dye * 0.18);
  if (biome === 4) soil = blend(0x9bb855, 0xb3985d, clamp((y - 10) / 14));
  if (biome === 5) soil = blend(0xcab679, soil, clamp(edge / 7));
  const wet = moisture(x, z, trail(x, z, biome));
  const dry = clamp(1.13 - wet * 2.26 + 0.13 * sin(x * 1.5 - z * 0.7));
  const sun = [0xc7c35a, 0x7baa49, 0xf6fbff, 0xbf6834, 0xe7bf58, 0x98ae52][biome];
  return blend(blend(soil, sun, 0.34 * dry), groundShade(biome), 0.57 * wet * wet);
}

// Keep the middle of the road clear. At the edges the bank crumbles in
// irregular scallops, with a darker fringe where grass meets packed soil.
function roadBed(x: number, z: number, biome: number, soil: number, dye: number) {
  const road = trail(x, z, biome);
  const wave = cos(x * 0.748 - z * 0.58) * sin(z * 0.618 + x * 0.37);
  const width = 3.04 + 0.48 * wave + (dye - 0.5) * 0.72;
  const ramp = clamp(0.5 + (width - road) * 0.78);
  const route = ramp * ramp * (3 - 2 * ramp);
  const verge = clamp(1 - Math.abs(road - width + 0.14) * 0.73);
  const sand = pathDust(biome, wave);
  const color = blend(soil, sand, route);
  return { color: tint(color, 0.91 + 0.16 * dye - 0.164 * verge), route };
}

function legacyGround(seed: number, x: number, z: number, y: number, dye: number) {
  const biome = biomeAt(seed, x, z);
  let soil = topsoil(seed, biome, x, z, y, dye);
  if (Math.max(Math.abs(local(x)), Math.abs(local(z))) > field.districts / 2 - 40) {
    for (const step of [14, 9, 4]) {
      const neighbour = [
        biomeAt(seed, x - step, z),
        biomeAt(seed, x + step, z),
        biomeAt(seed, x, z - step),
        biomeAt(seed, x, z + step),
      ].find((id) => id !== biome);
      if (neighbour !== undefined) soil = blend(soil, topsoil(seed, neighbour, x, z, y, dye), 0.195);
    }
  }
  return { biome, soil };
}

// The same climate that shapes ridges and valleys also feathers the pigment.
// Water, route ownership and rewards continue to use a single region.
function climateGround(seed: number, x: number, z: number, y: number, dye: number) {
  const weights = groundBlend(seed, x, z);
  const biome = strongestRegion(weights);
  let soil = topsoil(seed, biome, x, z, y, dye),
    amount = weights[biome];
  for (let i = 0; i < weights.length; i++) {
    if (i === biome || !weights[i]) continue;
    amount += weights[i];
    soil = blend(soil, topsoil(seed, i, x, z, y, dye), weights[i] / amount);
  }
  return { biome, soil };
}

function surface(seed: number, x: number, z: number, y: number, dye: number) {
  const { biome, soil } = isLegacy(seed)
    ? legacyGround(seed, x, z, y, dye)
    : climateGround(seed, x, z, y, dye);
  const variation = sin(x * 0.18) * cos(z * 0.14);
  const edge = shore(seed, x, z, biome);
  const { color, route } = roadBed(x, z, biome, soil, dye);
  if (biome !== 2 || edge > 3) return fieldTint(color, route);
  const bankWeight = clamp((edge + 2) / 5);
  const ice = blend(0x5ca8ce, 0xb1eeff, 0.52 + 0.38 * variation);
  return fieldTint(blend(ice, color, bankWeight), route * bankWeight);
}

// The water plane clips against the same bank triangles used by the hero's feet.
function shallows(s: Sculpt, seed: number, x: number, z: number) {
  for (let u = 0; u < size; u += 2)
    for (let v = 0; v < size; v += 2) {
      const edge = shore(seed, x + u + 1, z + v + 1, 5);
      if (edge > 6) continue;
      const c = blend(0x82e0ba, 0x1e8b9b, clamp(0.24 - edge * 0.073));
      const h = waterline;
      s.quad([u, h, v], [u, h, v + 2], [u + 2, h, v + 2], [u + 2, h, v], c, Mat.Channel, UP);
    }
}

// Use the same signed slope on either side of the border, even when the
// neighbouring cell uses coarser triangles or has not been streamed yet.
function edgeNormal(seed: number, x: number, z: number) {
  const d = field.step / 2;
  return unit([
    elevation(seed, x - d, z) - elevation(seed, x + d, z),
    2 * d,
    elevation(seed, x, z - d) - elevation(seed, x, z + d),
  ]);
}

// Rows run north to south so the patch shares the X+Z diagonal used by elevation().
// Each metre gets a pigment and a road weight, including both sides of
// every seam. Subdividing the original planes keeps the visible floor exact.
export function floor(s: Sculpt, seed: number, cell: Cell) {
  const x = cell.x * size,
    z = cell.z * size;
  const count = size;
  s.terrain(() =>
    s.patch(
      count,
      count,
      (_u, _v, i, j) => {
        const dx = i,
          dz = size - j;
        return [dx, elevation(seed, x + dx, z + dz), dz];
      },
      (_u, _v, [dx, y, dz]) => {
        const a = x + dx,
          b = z + dz;
        const variation = landSeed(seed + 121, Math.round(a), Math.round(b)) / 4294967296;
        return surface(seed, a, b, y, variation);
      },
      Mat.Field,
      false,
      undefined,
      (i, j, [dx, , dz]) =>
        i === 0 || j === 0 || i === count || j === count ? edgeNormal(seed, x + dx, z + dz) : undefined,
    ),
  );
  if (!isLegacy(seed) || biomeAt(seed, x + 24, z + 24) === 5) shallows(s, seed, x, z);
}

function rushes(s: Sculpt, [x, y, z]: V, k: number) {
  for (let i = 0; i < 5; i++) {
    const a = i * 2.39 + k * 7;
    const h = 0.68 + 0.385 * cos(a * 0.38) + 0.42 * k;
    const base: V = [x + sin(a) * 0.21, y, z + cos(a) * 0.21];
    leaf(
      s,
      base,
      [x + sin(a) * 0.447, y + h * 0.86, z + cos(a) * 0.447],
      h * 0.232,
      0.061,
      i % 2 ? 0xaac34a : 0x538442,
    );
    if (i > 2) continue;
    const end: V = [x + 0.316 * sin(a), y + h, z + 0.316 * cos(a)];
    s.rod(base, end, 0.017, 0x81923a, Mat.Leaf, 0.013, 4);
    s.rod(end, [end[0], end[1] + 0.216, end[2]], 0.044, 0x783c32, Mat.Wood, 0.037, 5);
  }
}
function fen(s: Sculpt, p: V, edge: number, k: number) {
  if (edge > 5.28) return false;
  if (edge > -2.72) rushes(s, p, k);
  else if (k < 0.174) {
    const [x, , z] = p;
    const y = waterline + 0.059;
    s.ring([x, y, z], 0.41, 0.41, 0x609643, Mat.Leaf, 11, 0.012, 5.77);
    lily(s, [x, y + 0.051, z], 0.265, k > 0.087 ? 0xffefe3 : 0xff9fba, 7);
    s.ring([x - 0.496, y, z + 0.259], 0.256, 0.256, 0x81b44d, Mat.Leaf, 9, 0.539, 6.124);
  }
  return true;
}
function frost(s: Sculpt, [x, y, z]: V, edge: number, k: number) {
  if (edge > 0) {
    if (k < 0.38) boulder(s, [x, y, z], 0.079 + k * 0.567, 0xdee8ef, 17);
    return;
  }
  if (k < 0.72 || edge > -5.665) return;
  // Fine branches in the ice carry the light, not a second animated water surface.
  const a = k * 20;
  const h = waterline + 0.015;
  s.tri(
    [x, h, z],
    [x + 0.065, h, z + 0.095],
    [x + 2.35 * sin(a), h, z + 2.35 * cos(a)],
    0xebffff,
    Mat.Paint,
    UP,
  );
  s.tri(
    [x, h, z],
    [x - 0.036, h, z - 0.04],
    [x + sin(a - 2.437), h, z + cos(a - 2.437)],
    0xbaf5ff,
    Mat.Paint,
    UP,
  );
}
function slag(s: Sculpt, [x, y, z]: V, k: number) {
  if (k < 0.28) boulder(s, [x, y, z], 0.17 + 0.89 * k, 0x503849, 19);
  if (k < 0.924) return;
  for (let j = 0; j < 3; j++) {
    const h = 0.228 + 0.29 * cos(j * k);
    s.crystal(
      [x + 0.243 * sin(j * 2.09), y + h * 0.436, z + cos(j * 2.09) * 0.243],
      0.095,
      h + 0.29,
      0xff7831,
      j ? Mat.Hot : Mat.Stone,
      4,
    );
  }
}
// The first draws still place the original rocks, grasses and reeds. The second pass
// samples a jittered grid, so a bed can grow across the gaps without obvious rows.
const original = 226;
function* scatter(seed: number, cell: Cell) {
  const rng = random(landSeed(seed + 317, cell.x, cell.z));
  for (let i = 0; i < original; i++) yield { i, u: rng() * size, v: rng() * size, k: rng() };
  const rows = 32;
  for (let i = 0; i < rows * rows; i++) {
    const u = (((i % rows) + 0.097 + 0.806 * rng()) * size) / rows;
    const v = ((Math.floor(i / rows) + 0.097 + 0.806 * rng()) * size) / rows;
    yield { i: i + original, u, v, k: rng() };
  }
}

type Clearing = Cell & { radius: number };

function cutMask(scene: Layout, seed: number, cell: Cell, stops: readonly Clearing[]) {
  const grid = scene.spatial;
  const clear = stops.filter(
    ({ x, z, radius }) =>
      Math.max(Math.abs(x - (cell.x + 0.5) * size), Math.abs(z - (cell.z + 0.5) * size)) <=
      size / 2 + radius + 0.83,
  );
  if ((!grid || !scene.solids.length) && !clear.length) return '';
  let mask = '';
  for (const { i, u, v } of scatter(seed, cell)) {
    const x = cell.x * size + u,
      z = cell.z * size + v;
    if (clear.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < (q.radius + 0.83) ** 2)) {
      mask = mask.padEnd(i, '.') + 'x';
      continue;
    }
    if (!grid) continue;
    const near = grid.nearby({ x, z }, 0.83);
    if (!near.length) continue;
    const y = elevation(seed, x, z);
    if (near.some((q) => q.y <= y + 1.68 && q.y + q.h >= y - 0.08 && beneath(q, x, z, 0.83))) {
      mask = mask.padEnd(i, '.') + 'x';
    }
  }
  return mask;
}

const gardens = new WeakMap<Layout, { source: string; cuts: Map<string, string> }>();
/** Use the camera's occupied ground, including adjacent cells and town buildings.
 * Only actual changes to the cut pattern need a new model, even in a long battle. */
export function groundCover(scene: Layout, world: FrontierView, waysides: readonly Clearing[] = []) {
  const seed = terrainSeed(world.land);
  const sites = world.sites.filter((q) => q.kind !== 'rift' && q.kind !== 'caravan');
  const source =
    seed +
    '|' +
    world.holdings.map((c) => c.id + '/' + c.geometry).join(',') +
    '|' +
    sites.map((q) => q.id).join('/') +
    '|' +
    waysides.map((q) => [q.x, q.z, q.radius].join(',')).join('/');
  const old = gardens.get(scene);
  const cuts = old?.source === source ? old.cuts : new Map<string, string>();
  if (old?.cuts !== cuts) gardens.set(scene, { source, cuts });
  let stops: Clearing[] | undefined;
  return (cell: Cell) => {
    const key = cellKey(cell);
    let cut = cuts.get(key);
    if (cut === undefined) {
      if (cuts.size >= 24) cuts.clear();
      stops ??= [
        ...waysides,
        ...sites.map(({ x, z, kind }) => ({
          x,
          z,
          radius: kind === 'treasure' ? 1.8 : kind === 'ruins' || kind === 'boss' ? 5.5 : 3.5,
        })),
      ];
      cut = cutMask(scene, seed, cell, stops);
      cuts.set(key, cut);
    }
    return cut;
  };
}

/** Bake the nearby ground cover together with the floor, so even fully paved cells have a surface. */
export function undergrowth(s: Sculpt, seed: number, cell: Cell, cut: string) {
  cartRuts(s, seed, cell);
  const x = cell.x * size,
    z = cell.z * size;
  for (const { i, u, v, k } of scatter(seed, cell)) {
    if (cut[i] === 'x') continue;
    const a = x + u,
      b = z + v;
    const biome = biomeAt(seed, a, b);
    const p: V = [u, elevation(seed, a, b) - 0.032, v];
    const edge = shore(seed, a, b, biome);
    const road = trail(a, b, biome);
    if (road < 3.05 || (!biome && cropRows(local(a), local(b)))) continue;
    if (i >= original) {
      const patch = sin(a * 0.223 + b * 0.18 + 1.65 * cos(b * 0.176));
      const wet = moisture(a, b, road);
      if (edge > 1.2) shortGrass(s, seed, cell, p, biome, wet, k);
      wildflowers(s, p, biome, wet, patch, k, edge);
      continue;
    }
    if (biome === 5 && fen(s, p, edge, k)) continue;
    if (biome === 2) {
      frost(s, p, edge, k);
      continue;
    }
    if (biome === 3) {
      slag(s, p, k);
      continue;
    }
    const country = biomes[biome];
    const r = regionStyle(country.region);
    if (i % 11 === 0) {
      boulder(s, p, 0.041 + k * 0.146, blend(r.stone, r.road, k), i + 22);
      continue;
    }
    const h = 0.11 + k * 0.28;
    tuft(s, p, tint(country.color, 0.67 + 0.38 * k), h, i + 43);
  }
}
