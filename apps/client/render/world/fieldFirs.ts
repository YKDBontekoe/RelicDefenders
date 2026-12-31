import { Mat, type Sculpt, type V, sin, cos, TAU, random, lerp, tint, sides, blend, T } from '../core/sculpt';
import { limb, reach, roots } from './fieldBark';

interface Bough {
  fork: V;
  a: number;
  length: number;
  lift: number;
  width: number;
  shade: number;
  sun: number;
  snow: boolean;
}

/** A pitched fan sits astride a woody spine. Each tooth branches from
 * that ridge, sweeps out to the side and curls down at the end. */
function frond(s: Sculpt, b: Bough, phase: number, far: boolean) {
  const { fork, a, length, lift, width, shade, sun, snow } = b;
  const point = (u: number, w: number, h: number) =>
    reach(reach(fork, a, length * u, lift * u + width * h), a + Math.PI / 2, w * width, 0);
  const start = point(0, 0, 0.24);
  const ridge = point(0.395, 0, 0.48);
  const tip = point(1.038, 0, 0.095);
  if (!far)
    limb(s, [fork, point(0.29, 0, 0.02), point(0.8, 0, 0.062)], [0.0085, 0.0051, 0.0019], 0x72523b, 3);
  for (const side of sides) {
    const base = point(0.18, 0.355 * side, 0.074);
    const edge = point(0.636, 0.775 * side, -0.127);
    const c = tint(sun, 1 + side * 0.063);
    // Keep the entire length and width of each main bough at distance.
    s.tri(start, base, ridge, shade, Mat.Leaf, undefined, c);
    s.tri(base, edge, ridge, tint(shade, 1.12), Mat.Leaf, undefined, c);
    s.tri(ridge, edge, tip, c, Mat.Leaf, undefined, sun);
    if (far) {
      s.tri(ridge, edge, point(0.89, side * 1.019, -0.21), c, Mat.Leaf, undefined, shade);
      continue;
    }
    const n = 4;
    for (let i = 0; i < n; i++) {
      const u = i * 0.191 + 0.023;
      const shape = 1 + 0.168 * sin(i * 8.02 + phase + side);
      const w = (0.82 + 0.31 * sin(i * 1.498) - 0.105 * i) * shape;
      const p = point(u, 0, 0.31 + 0.134 * cos(i * 0.927));
      const q = point(u + 0.194, 0, 0.365 - 0.063 * i);
      const peak = point(u + 0.22, side * w * 0.58, 0.284 + 0.164 * cos(i * 4.182 + phase));
      const tooth = point(u + 0.41, side * w, -0.24 - 0.19 * shape);
      const inner = point(u + 0.149, side * w * 0.825, -0.168);
      const lit = tint(c, 0.86 + 0.18 * shape - 0.078 * (i % 2));
      s.tri(p, inner, peak, lit, Mat.Leaf, undefined, sun);
      s.tri(p, q, peak, sun, Mat.Leaf, undefined, lit);
      s.tri(q, peak, tooth, lit, Mat.Leaf, undefined, snow ? 0x9fc2de : tint(sun, 0.88));
      s.tri(peak, inner, tooth, lit, Mat.Leaf, undefined, shade);
      const bottom = point(u + 0.278, side * w * 0.61, -0.39);
      s.tri(p, bottom, tooth, tint(shade, 0.68), Mat.Leaf, undefined, shade);
      s.tri(inner, bottom, tooth, shade, Mat.Leaf, undefined, tint(shade, 1.19));
      // Little forked ends notched into the outline of the spray.
      s.tri(
        peak,
        inner,
        point(u + 0.315, side * w * 1.146, -0.37),
        tint(lit, 0.91),
        Mat.Leaf,
        undefined,
        sun,
      );
    }
  }
}

function crown(s: Sculpt, p: V, high: V, c: number, snow: boolean, far: boolean) {
  const sun = snow ? 0xf9fcff : tint(c, 1.37);
  for (let i = 0; i < 8; i++) {
    const a = 2.4 * i;
    const root = lerp(p, high, 0.067 * i);
    const mid = reach(root, a, 0.022, 0.035);
    const w = reach(mid, a + 1.57, 0.026, -0.036);
    const tip = reach(mid, a, 0.038 - 0.003 * i, -0.063);
    s.tri(root, w, tip, c, Mat.Leaf, undefined, sun);
    s.tri(w, tip, high, sun, Mat.Leaf, undefined, sun);
    if (!far) s.tri(root, mid, reach(w, a, 0.023, 0.02), c, Mat.Leaf, undefined, sun);
  }
}

/** Spruce, silver fir and snow-loaded alpine fir. Climbing the trunk with
 * a spiral leaves gaps between individual fans, including on the skyline. */
export function fir(s: Sculpt, biome: number, kind: number, variant: number, far: boolean) {
  const snow = biome === 2;
  const seed = kind * 431 + variant * 713 + biome * 19;
  const rng = random(seed);
  const height = (4.3 + kind * 1.55) * (0.935 + 0.119 * rng());
  const c = snow
    ? [0x3f727f, 0x45768b, 0x427480][variant]
    : biome === 1
      ? [0x23785e, 0x387a4c, 0x1e6c52][variant]
      : biome === 5
        ? [0x2d6851, 0x32816a, 0x54894b][variant]
        : [0x30684d, 0x327968, 0x497e46][variant];
  const bark = snow ? 0x69504b : 0x754331;
  const lean = (rng() - 0.5) * 0.136;
  const curve = (u: number): V => [lean * u + 0.011 * sin(u * 7.9), u, -0.014 * sin(u * 6.37)];
  const stations = [-0.098, 0.022, 0.165, 0.355, 0.52, 0.721, 0.895, 1.023];
  const trunk = stations.map(curve);
  s.group(T(0, 0, 0, 0, 0, 0, height), () => {
    limb(s, trunk, [0.061, 0.059, 0.038, 0.032, 0.024, 0.016, 0.009, 0.002], bark, far ? 4 : 9);
    roots(s, trunk[2], 0.039, bark, seed, far);
    const count = 38 + 2 * variant,
      start = rng() * TAU;
    for (let i = 0; i < count; i++) {
      const u = (i + rng() * 0.49) / count;
      const level = 0.218 + 0.73 * u;
      const t = stations.findIndex((y) => y > level);
      const fork = lerp(trunk[t - 1], trunk[t], (level - stations[t - 1]) / (stations[t] - stations[t - 1]));
      const a = i * 2.4 + start + rng() * 0.376;
      const length =
        (0.034 + [0.197, 0.242, 0.169][variant] * (1 - u ** 1.49)) * (0.739 + 0.343 * rng() + 0.095 * sin(a));
      const lift = length * (0.43 * u - 0.24 + 0.19 * rng() - (snow ? 0.08 : 0));
      const width = 0.016 + length * (0.355 + 0.21 * rng());
      const shade = tint(c, 0.617 + 0.43 * u);
      const summer = blend(c, 0xb7d464, 0.09 + 0.273 * u + 0.14 * rng());
      const sun = snow ? blend(0xaccfe8, 0xf6fbff, 0.23 + 0.61 * u + 0.146 * rng()) : summer;
      frond(s, { fork, a, length, lift, width, shade, sun, snow }, i + start, far);
    }
    crown(s, trunk[6], trunk[7], c, snow, far);
  });
}
