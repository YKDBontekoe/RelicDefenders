import { bank } from './geography';

/** Spacing of the road crossings, independent of the climate wavelengths. */
export const districtSpan = 480;

const { abs, imul, floor, max, min, round, SQRT1_2: diagonal } = Math;
const east = [1, diagonal, 0, -diagonal, -1, -diagonal, 0, diagonal];
const north = [0, diagonal, 1, diagonal, 0, -diagonal, -1, -diagonal];
function gradient(seed: number, x: number, z: number, u: number, v: number) {
  let k = seed ^ imul(x, 0x1f123bb5) ^ imul(z, 0x5f356495);
  k = imul(k ^ (k >>> 16), 0x7feb352d);
  const i = imul(k ^ (k >>> 15), 0x846ca68b) >>> 29;
  return east[i] * u + north[i] * v;
}

function fade(x: number) {
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Sample improved Perlin noise from signed coordinates independently of chunk load order. */
export function perlin(seed: number, x: number, z: number) {
  const i = floor(x),
    j = floor(z);
  const u = x - i,
    v = z - j;
  const a = gradient(seed, i, j, u, v);
  const b = gradient(seed, i + 1, j, u - 1, v);
  const c = gradient(seed, i, j + 1, u, v - 1);
  const d = gradient(seed, i + 1, j + 1, u - 1, v - 1);
  const across = fade(u);
  const lo = a + (b - a) * across;
  return lo + (c + (d - c) * across - lo) * fade(v);
}

// Broad swells deflect the ranges and two shorter wavelengths break the
// edges into headlands, sheltered pockets and branching woodland.
function warp(seed: number, u: number, v: number) {
  return (
    239 * perlin(seed, u / 393 + 0.717, v / 393 - 0.335) +
    54 * perlin(seed + 11, v / 119 - 0.591, -u / 119 + 0.128) +
    12 * perlin(seed + 23, u / 38 - 0.119, v / 38 + 0.517)
  );
}

// The first destinations are fixed but their ranges are not. Each adds
// influence around a particular landscape in the warped climate field.
// The two radius columns describe its east-west and north-south spread.
const starts = [
  [1, -529, -532, 493, 399],
  [2, -448, -14, 534, 444],
  [3, -513, 461, 418, 524],
  [4, 28, -521, 534, 401],
  [0, -24, -42, 454, 412],
  [5, 37, 452, 405, 544],
  [3, 433, -518, 422, 524],
  [4, 526, 26, 504, 441],
  [1, 481, 414, 536, 423],
];

function scores(seed: number, x: number, z: number) {
  const u = x * 0.8 - z * 0.6,
    v = x * 0.6 + z * 0.8;
  const a = x + warp(seed + 1021, u, v);
  const b = z + warp(seed + 1567, v, -u);
  const warmth = perlin(seed + 3761, (a + b * 0.37) / 723 + 0.613, (b - a * 0.37) / 723 - 0.489);
  const wet = perlin(seed + 3169, (a - b * 0.7) / 865 - 0.462, (b + a * 0.7) / 865 + 0.184);
  const exposed = perlin(seed + 2971, (a + b * 0.19) / 546 + 0.373, (b - a * 0.19) / 546 - 0.647);
  // Greenvale, Oldwood, Frostpass, Ashlands, Highlands and Wetlands.
  const values = [-wet, -exposed, -warmth, warmth, exposed, wet];
  if (abs(a) < 1100 && abs(b) < 1100) {
    for (const [biome, centerX, centerZ, width, depth] of starts) {
      const falloff = 1 - ((a - centerX) / width) ** 2 - ((b - centerZ) / depth) ** 2;
      if (falloff > 0) values[biome] += 1.18 * falloff * falloff;
    }
  }
  return values;
}

function strongest(values: number[]) {
  let result = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[result]) result = i;
  return result;
}

function proximity(distance: number, core: number, edge: number) {
  const t = max(0, min(1, (edge - distance) / (edge - core)));
  return t * t * (3 - 2 * t);
}

// Follow the cross-town road past the shrine and keep riding gates clear.
// The short approach protects the actual street between the cottages.
function market(u: number, v: number) {
  const dx = abs(u - 14),
    dz = v + 166;
  if (dx > 124 || dz < -72 || dz > 123) return 0;
  const street = Math.hypot(max(0, dx - 50), dz);
  const lane = Math.hypot(dx, max(0, -dz, dz - 68));
  return max(proximity(street, 27, 71), proximity(lane, 19, 54));
}

function homelands(biome: number, u: number, v: number) {
  let weight = proximity(Math.hypot(u, v), 77, 161);
  if (biome === 0) {
    const glade = Math.hypot(max(0, -u - 163, u), v - 21);
    const farm = Math.hypot(u + 51, v + 76);
    weight = max(weight, proximity(glade, 23, 74), proximity(farm, 48, 113));
  }
  if (biome === 2 || biome === 5) weight = max(weight, proximity(bank(biome, u, v), 24, 55));
  if (biome === 4) weight = max(weight, proximity(Math.hypot(u - 99, v - 3), 38, 108));
  return weight;
}

/** Fraction of each region contributing to the local landform and pigments.
 * Guarantee the six starting routes and their named locations. Distant
 * towns use the climate at their own market, with no inherited tile ID. */
export function climateWeights(seed: number, x: number, z: number) {
  const i = round(x / districtSpan),
    j = round(z / districtSpan);
  const u = x - i * districtSpan,
    v = z - j * districtSpan;
  const starter = abs(i) <= 1 && abs(j) <= 1 ? starts[(i + 1) * 3 + j + 1][0] : -1;
  const lock = max(market(u, v), starter < 0 ? 0 : homelands(starter, u, v));
  const anchor =
    starter >= 0 || !lock ? starter : strongest(scores(seed, i * districtSpan + 14, j * districtSpan - 166));
  if (lock >= 1) {
    const result = [0, 0, 0, 0, 0, 0];
    result[anchor] = 1;
    return result;
  }
  const values = scores(seed, x, z);
  const peak = values[strongest(values)];
  const width = 0.166 + max(0, peak - 0.45) * 0.376;
  let sum = 0;
  for (let k = 0; k < values.length; k++) {
    values[k] = proximity(peak - values[k], 0, width);
    sum += values[k];
  }
  for (let k = 0; k < values.length; k++) values[k] *= (1 - lock) / sum;
  if (lock) values[anchor] += lock;
  return values;
}

/** The largest influence owns the ecology, quests and regional rewards. */
export function climateAt(seed: number, x: number, z: number) {
  return strongest(climateWeights(seed, x, z));
}
