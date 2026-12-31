import { climateAt, climateWeights, districtSpan, perlin } from './biomeField';
import { bank, localAxis, waterline } from './geography';

const { abs, max, min, hypot } = Math;

function ease(x: number) {
  const t = max(0, min(1, x));
  return t * t * (3 - 2 * t);
}

function plaza(u: number, v: number) {
  return hypot(max(0, abs(u - 14) - 55), v + 166);
}

interface Basin {
  seed: number;
  x: number;
  z: number;
  biome: number;
  lean: number;
  breadth: number;
  depth: number;
}

// A lake or braided river belongs to its whole catchment. Picking the
// biome afresh for each metre of water would shear it off at a tree line.
// Bounded memoization only. Sampling a route backwards gives the same basin.
const basins: (Basin | undefined)[] = new Array(128);
function basin(seed: number, x: number, z: number) {
  const slot = ((x / districtSpan) * 59 + (z / districtSpan) * 17) & 127;
  const last = basins[slot];
  if (last && last.seed === seed && last.x === x && last.z === z) return last;
  const biome = climateAt(seed, x, z);
  const a = x / districtSpan + 0.41,
    b = z / districtSpan - 0.69;
  const extent = abs(x) <= districtSpan && abs(z) <= districtSpan ? 0 : 1;
  const lean = extent * 0.34 * perlin(seed + 47, a, b);
  const breadth = 1 + extent * 0.34 * perlin(seed + 23, a, b);
  const depth = 1 + extent * 0.26 * perlin(seed + 51, a, b);
  return (basins[slot] = { seed, x, z, biome, lean, breadth, depth });
}

const dry = { biome: -1, edge: Infinity };

/** Return the basin biome and signed shore distance. Positive distances are on dry land. */
export function watershed(seed: number, x: number, z: number) {
  const u = localAxis(x, districtSpan),
    v = localAxis(z, districtSpan);
  const reach = max(abs(u), abs(v));
  if (reach >= 230) return dry;
  const catchment = basin(seed, x - u, z - v);
  const { biome, lean, breadth, depth } = catchment;
  if (biome !== 2 && biome !== 5) return dry;
  const edge = bank(biome, u * breadth + v * lean, v * depth - u * lean);
  if (edge > 67) return dry;
  const shelf = perlin(seed + 1957, x / 43, z / 43);
  const shingle = perlin(seed + 1209, x / 13, z / 13);
  const drift = 11 * shelf + 2.67 * shingle;
  const water = edge + drift;
  // Bring a channel to a rounded end before a village. Preserve clearance
  // on the long street between the two quest endpoints.
  const margin = max(0, reach - 174) ** 2 / 37;
  return { biome, edge: max(water + margin, 55 - plaza(u, v), reach - 191) };
}

/** Blend climate weights into the basin terrain near a river or lake. */
export function groundBlend(seed: number, x: number, z: number, water = watershed(seed, x, z)) {
  const weights = climateWeights(seed, x, z);
  if (water.edge < 32) {
    const inland = ease((water.edge - 5) / 27);
    for (let i = 0; i < weights.length; i++) weights[i] *= inland;
    weights[water.biome] += 1 - inland;
  }
  return weights;
}

/** Select the dominant biome, resolving ties in stable catalog order. */
export function strongestRegion(weights: readonly number[]) {
  let index = 0;
  for (let i = 1; i < weights.length; i++) if (weights[i] > weights[index]) index = i;
  return index;
}

/** Resolve the biome for encounters and rewards, including the strip along the shoreline. */
export function regionAt(seed: number, x: number, z: number) {
  const water = watershed(seed, x, z);
  if (water.edge <= 5) return water.biome;
  if (water.edge >= 32) return climateAt(seed, x, z);
  return strongestRegion(groundBlend(seed, x, z, water));
}

function waterHeight(base: number, shore: number, biome: number) {
  if (shore >= 32) return base;
  const floor = biome === 5 ? waterline - 0.154 : waterline;
  return floor + 0.77 * ease(shore / 7.3) + (base - floor - 0.77) * ease((shore - 6) / 26);
}

/** Climate lifts the actual triangles, not just their colour. Gentle hills
 * carry through the borders. Every street has a level landing at both ends. */
export function shapedHeight(seed: number, x: number, z: number, clearing: number, town: number) {
  const u = localAxis(x, districtSpan),
    v = localAxis(z, districtSpan);
  const water = watershed(seed, x, z);
  const weights = groundBlend(seed, x, z, water);
  const plateau = perlin(seed + 173, x / 178 + 0.41, z / 178 - 0.67);
  const roll = perlin(seed + 569, x / 64 - 0.25, z / 64 + 0.05);
  const ripple = perlin(seed + 31, x / 19, z / 19);
  const natural = 7.4 + 8.7 * plateau + 4.6 * roll + 0.92 * ripple;

  // Winding valleys below the high plateau. Continue the ridge through
  // the old cell edge, where the original terrain returned to a flat shelf.
  const bend = 23 * perlin(seed + 193, x / 127, z / 127);
  const canyon = abs(localAxis(x - bend, districtSpan));
  const bluff = ease((canyon - 33 + 9 * roll) / 42);
  const pass = 1 - ease((canyon - 8) / 28);
  const heights = (15 + 6 * plateau + 5 * roll) * bluff - 2.6 * pass;
  const crease = abs(perlin(seed + 622, x / 143, z / 143));
  const outcrops = 7.34 * ease(1 - abs(crease - 0.25) / 0.17) + 2.4 * roll;
  const hill = natural + weights[1] * 3.8 * roll + weights[3] * outcrops + weights[4] * heights;
  const street = 1 - ease((plaza(u, v) - 21) / 42);
  const ground = waterHeight(hill + (town - hill) * street, water.edge, water.biome);
  const fade = ease((hypot(x, z) - clearing * Math.SQRT2) / 50);
  return 3 + fade * (ground - 3);
}
