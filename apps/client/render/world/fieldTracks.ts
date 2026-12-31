import {
  biomeAt,
  shore,
  biomes,
  elevation,
  field,
  landSeed,
  type Cell,
} from '../../../../packages/content/frontier/land';
import {
  cartTrack,
  carriageway,
  localAxis,
  marketLane,
} from '../../../../packages/content/frontier/geography';
import {
  type V,
  type Sculpt,
  Mat,
  UP,
  TAU,
  sin,
  cos,
  random,
  sides,
  blend,
  tint,
  clamp,
  fieldTint,
} from '../core/sculpt';
import { regionStyle } from './regions';

const size = field.chunk;
const local = (t: number) => localAxis(t, field.districts);
type Curve = (t: number) => Cell;
type Bend = Cell & { nx: number; nz: number };
type Sample = (x: number, z: number, rise: number) => V;
type Road = 'plaza' | 'dirt' | 'wagon' | 'cross' | 'market';
const dust = [0xc5a574, 0xb9a376, 0xb9d3ea, 0xa97759, 0xd2a864, 0xa68e66];
/** The road bed and the edges of the grooves meet in the same local soil. */
export function pathDust(biome: number, wave: number) {
  const r = regionStyle(biomes[biome].region);
  return blend(r.road, dust[biome], 0.56 + wave * 0.15);
}

// Use a centred tangent at a given station, independent of which chunk draws the next strip.
function bend(center: Curve, t: number): Bend {
  const prev = center(t - 0.01),
    next = center(t + 0.01);
  const x = next.z - prev.z,
    z = prev.x - next.x;
  const r = Math.hypot(x, z);
  return { ...center(t), nx: x / r, nz: z / r };
}

// All wear comes from the station on the road, including its colour at a
// chunk boundary. Keep the two wheel centres on the original carriageway.
function groove(s: Sculpt, sample: Sample, seed: number, path: Bend[], kind: Road, dir: number) {
  const wagon = kind === 'wagon';
  const lift = { dirt: 0.006, wagon: 0.009, cross: 0.012, market: 0.015, plaza: 0 }[kind];
  const rows = path.map(({ x, z, nx, nz }) => {
    const r = random(landSeed(seed + 291 + dir, Math.round(x * 9), Math.round(z * 9)));
    const center = dir * ((wagon ? 0.98 : 0.837) + 0.052 * sin(z * 0.49 + x * 0.22));
    // Both wheels pass through the same bands of loose soil. Each edge
    // crumbles independently, leaving the worn centre visible in patches.
    const loose = sin(x * 1.1 + z * 0.7);
    const wear = clamp(0.61 + 0.36 * sin(z * 0.89 - x * 0.51 + dir) + 0.24 * loose + 0.37 * (r() - 0.5));
    const width = (wagon ? 0.181 : 0.132) + loose * (0.03 + 0.039 * r());
    const bank = () => width + (r() - 0.5) * 0.045 * loose;
    const left = bank(),
      right = bank();
    const bed = lift * (0.42 + 0.58 * wear);
    const lip = () => bed + 0.002 + (0.004 + 0.009 * r()) * wear;
    const at = (w: number, h: number) => sample(x + nx * (center + w), z + nz * (center + w), h);
    const soil = pathDust(biomeAt(seed, x, z), cos(x * 0.748 - z * 0.58) * sin(z * 0.618 + x * 0.37));
    const points = [
      at(-left - 0.035 - 0.115 * r(), -0.008),
      at(-left, lip()),
      at(width * 0.66 * (r() - 0.5), bed),
      at(right, lip()),
      at(right + 0.035 + 0.115 * r(), -0.008),
    ];
    const colors = [
      0.99,
      0.99 + wear * (0.2 * r() - 0.13),
      0.98 - 0.31 * wear,
      0.99 + wear * (0.2 * r() - 0.11),
      0.99,
    ];
    return { points, colors: colors.map((v) => fieldTint(tint(soil, v), 1)) };
  });
  const last = rows.length - 1;
  s.terrain(() =>
    s.patch(
      4,
      last,
      (_u, _v, i, j) => rows[last - j].points[i],
      (u, v) => rows[Math.round(last * (1 - v))].colors[4 * u],
      Mat.Field,
    ),
  );
}

// Irregular, partly buried chips in small, wind-swept groups. The larger
// stone gets a bevel. Smaller flecks are worn flat against the slope.
function chip(
  s: Sculpt,
  sample: Sample,
  x: number,
  z: number,
  radius: number,
  color: number,
  r: () => number,
) {
  const angle = TAU * r();
  const rim: V[] = [];
  const top: V[] = [];
  for (let i = 0; i < 5; i++) {
    const a = angle + (i * TAU) / 5;
    const w = radius * (0.78 + 0.38 * r());
    const u = w * sin(a),
      v = w * 0.68 * cos(a);
    rim.push(sample(x + u, z + v, -0.019));
    top.push(sample(x + u * 0.73, z + v * 0.72, 0.008 + radius * (0.19 + 0.08 * r())));
  }
  if (radius > 0.084) {
    s.loft([rim, top], tint(color, 0.49), Mat.Stone, false, false, color);
    for (let i = 1; i < 4; i++) s.tri(top[0], top[i], top[i + 1], color, Mat.Stone, UP);
  } else {
    const peak = sample(x, z, 0.017);
    for (let i = 0; i < 5; i++)
      s.tri(rim[i], rim[(i + 1) % 5], peak, tint(color, 0.64), Mat.Stone, UP, color);
  }
}

function scatter(s: Sculpt, sample: Sample, p: Bend, biome: number, r: () => number, seed: number) {
  const palette = regionStyle(biomes[biome].region);
  const ground = pathDust(biome, r() * 2 - 1);
  const c = blend(ground, palette.stone, 0.36 + 0.49 * r());
  const dir = r() < 0.5 ? -1 : 1;
  const verge = r() < 0.66;
  const w = dir * (verge ? 1.45 + 1.18 * r() : 0.52 * r());
  const count = 2 + Math.floor(r() * 5);
  for (let i = 0; i < count; i++) {
    const along = (r() - 0.5) * 0.84,
      across = w + 0.59 * (r() - 0.5);
    const x = p.x + p.nx * across - p.nz * along;
    const z = p.z + p.nz * across + p.nx * along;
    if (shore(seed, x, z, biome) < 0.3) continue;
    const radius = (0.059 + r() * 0.094) * (i === 0 && verge ? 1.21 : 0.54);
    if (verge && i > 0 && biome !== 2 && biome !== 3 && r() < 0.36) {
      // Wind catches one side of a fallen leaf, exposing the paler underside.
      const a = r() * TAU,
        u = radius * 1.55 * sin(a),
        v = radius * 1.55 * cos(a);
      const end = sample(x + u, z + v, 0.004);
      const root = sample(x - u, z - v, 0.011);
      const color = blend(ground, r() < 0.5 ? 0xfeb541 : 0x84472c, 0.81);
      s.tri(root, sample(x + v * 0.52, z - u * 0.52, 0.029), end, color, Mat.Stone, UP, tint(color, 1.26));
      s.tri(end, sample(x - v * 0.36, z + u * 0.36, -0.002), root, tint(color, 0.83), Mat.Stone, UP, color);
    } else chip(s, sample, x, z, radius, tint(c, 0.63 + 0.72 * r()), r);
  }
}

// Five courses across the market. The outer two are narrower edging
// stones. Let the road bed show through joints and chipped corners.
function square(s: Sculpt, sample: Sample, x: number, z: number, region: number, r: () => number) {
  const palette = regionStyle(biomes[region].region);
  for (let j = -2; j <= 2; j++) {
    const side = Math.abs(j) === 2;
    const c = z + (side ? j * 0.726 : j * 0.77) + (r() - 0.5) * 0.024;
    const w = 0.412,
      d = side ? 0.268 : 0.364;
    const a = 0.035 + r() * 0.107,
      b = 0.035 + r() * 0.087;
    const cut = [
      [-w, d],
      [w - b, d],
      [w, d - b],
      [w, -d],
      [-w + a, -d],
      [-w, -d + a],
    ];
    const h = (side ? 0.048 : 0.037) + 0.006 * r();
    const foot = cut.map(([u, v]) => sample(x + u, c + v, -0.009));
    const face = cut.map(([u, v]) => sample(x + u * 0.935, c + v * 0.923, h));
    const color = tint(blend(palette.road, palette.stone, side ? 0.68 : 0.36), 0.92 + 0.29 * r());
    s.loft([foot, face], tint(color, 0.51), Mat.Stone, false, true, color);
  }
}

/** Each short ribbon belongs to its midpoint's chunk. Both wheel marks follow the same turn,
 * including the hairpins at the ends of the trader's circuit. */
export function cartRuts(s: Sculpt, seed: number, cell: Cell) {
  const x0 = cell.x * size,
    z0 = cell.z * size;
  const x = x0 + size / 2,
    z = z0 + size / 2;
  const cx = x - local(x),
    cz = z - local(z);
  const biome = biomeAt(seed, cx + 14, cz - 166);
  const rng = random(landSeed(seed + 179, cell.x, cell.z));
  const sample: Sample = (u, v, rise) => [u - x0, elevation(seed, u, v) + rise, v - z0];
  const run = (center: Curve, begin: number, end: number, count: number, kind: Road = 'dirt') => {
    let a = bend(center, begin);
    for (let i = 1; i <= count; i++) {
      const b = bend(center, begin + ((end - begin) * i) / count);
      const u = (a.x + b.x) * 0.5,
        v = (a.z + b.z) * 0.5;
      if (u >= x0 && u < x0 + size && v >= z0 && v < z0 + size) {
        const region = biomeAt(seed, u, v);
        if (shore(seed, u, v, region) >= 1.6) {
          if (kind === 'plaza') square(s, sample, u, v, region, rng);
          else {
            const step = (end - begin) / count;
            const path = [
              a,
              bend(center, begin + step * (i - 2 / 3)),
              bend(center, begin + step * (i - 1 / 3)),
              b,
            ];
            for (const dir of sides) groove(s, sample, seed, path, kind, dir);
            if (rng() < 0.61) scatter(s, sample, path[1], region, rng, seed);
          }
        }
      }
      a = b;
    }
  };
  if (Math.abs(x - cx) < 42) {
    run((t) => ({ x: cx + 12 * sin(t * 0.026), z: t }), z0, z0 + size, 48);
    const start = Math.max(cz - 168, z0),
      end = Math.min(cz, z0 + size);
    if (end > start)
      run((t) => ({ x: cx + 14 + marketLane(biome, t - cz + 166), z: t }), start, end, end - start, 'market');
  }
  if (Math.abs(z - cz) < 36) run((t) => ({ x: t, z: cz - 7 * cos(t * 0.042) }), x0, x0 + size, 48, 'cross');
  if (Math.abs(z - cz + 168) <= 24 && Math.abs(x - cx - 14) < 76) {
    run((t) => ({ x: cx + 14 + t, z: cz - 168 }), -23, 23, 54, 'plaza');
    for (const dir of sides) run((t) => ({ x: cx + 14 + dir * t, z: cz - 168 }), 23, 42, 19);
  }
  if (cartTrack(x - cx, z - cz) > 60 || Math.abs(x - cx) > 180 || Math.abs(z - cz + 90) > 75) return;
  const { x: ox, z: oz, rx, rz } = carriageway;
  run((t) => ({ x: cx + ox + rx * cos(t), z: cz + oz + rz * sin(t) }), 0, TAU, 700, 'wagon');
}
