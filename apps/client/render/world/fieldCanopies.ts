import {
  Mat,
  type Sculpt,
  type V,
  sin,
  cos,
  TAU,
  random,
  lerp,
  tint,
  sides,
  blend,
  T,
  UP,
} from '../core/sculpt';
import { limb, reach, roots } from './fieldBark';

type Tree = 'oak' | 'maple' | 'willow' | 'elder' | 'apple';

interface Bouquet {
  p: V;
  a: number;
  r: number;
  base: number;
  sun: number;
  seed: number;
}

function leaf(s: Sculpt, p: V, a: number, w: number, rise: number, c: number) {
  const mid = reach(p, a, w * 0.5, rise * 0.52 + w * 0.16);
  const end = reach(p, a, w, rise);
  for (const side of sides) {
    const edge = reach(mid, a + side * 1.57, w * 0.276, -w * 0.128);
    const shade = tint(c, 1 + 0.11 * side);
    s.tri(p, edge, mid, tint(shade, 0.74), Mat.Leaf, undefined, shade);
    s.tri(mid, edge, end, shade, Mat.Leaf, undefined, tint(shade, 1.19));
  }
}

/** A spray starts inside a crown and splits across its edge. Uneven
 * lengths leave a fringe of overlapping leaves against the sky. */
function spray(s: Sculpt, p: V, a: number, r: number, c: number) {
  for (const j of sides) leaf(s, p, a + j * 0.66, r * (0.77 + 0.09 * j), -r * (0.31 + 0.174 * j), c);
  leaf(s, p, a, r * 1.07, r * 0.27, tint(c, 1.04));
}

function fruit(s: Sculpt, p: V, a: number, far: boolean) {
  const stem = reach(p, a, 0.018, -0.054);
  const tip = reach(stem, a, 0.004, -0.027);
  s.rod(p, tip, 0.004, 0x68442d, Mat.Wood, 0.002, 4);
  s.oval(tip, [0.033, 0.036, 0.034], 0x922222, Mat.Paint, 6, 4, true, 0xff6531);
  if (!far) leaf(s, stem, a + 0.51, 0.041, 0.018, 0x8fbd36);
}

function curtain(s: Sculpt, p: V, a: number, c: number, rng: () => number, far: boolean) {
  const length = 0.234 + 0.268 * rng();
  const width = far ? 0.035 : 0.026;
  const drift = rng() - 0.5;
  const steps = far ? 3 : 6;
  let left = reach(p, a + 1.57, width, 0),
    right = reach(p, a - 1.57, width, 0);
  const fringe = blend(c, 0xc0e253, 0.58);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const sweep = 0.063 * sin(u * 2.67) + 0.061 * u;
    const q = reach(p, a + drift * u * 1.4, sweep, -length * u);
    const shade = blend(c, fringe, u * 0.82);
    const span = width * (1 - u * u * 0.94);
    const b = a + Math.PI / 2 + 0.45 * sin(u * 4.169 + drift);
    const l = reach(q, b, span, 0);
    const r = reach(q, b, -span, 0);
    // Sharing the ends of the hanging leaves keeps each strand continuous in wind.
    s.quad(left, right, r, l, tint(shade, 0.85), Mat.Leaf, undefined, shade);
    if (!far) {
      const side = i % 2 ? 1 : -1;
      const tip = reach(q, b, span * 2.12 * side, -0.042);
      const joint = lerp(side === 1 ? left : right, q, 0.37);
      const edge = reach(joint, a, 0.015, 0);
      s.tri(joint, edge, tip, shade, Mat.Leaf, UP, fringe);
      s.tri(edge, side === 1 ? l : r, tip, tint(shade, 0.76), Mat.Leaf, undefined, fringe);
    }
    left = l;
    right = r;
  }
}

// A heavy shaded underside, a broken outer edge and a patch of sun above.
// The branch enters at the centre, where the crown is deepest.
function foliage(s: Sculpt, q: Bouquet, tree: Tree, far: boolean, outside: boolean) {
  const { p, r, a, seed, base, sun } = q;
  const rng = random(seed);
  const count = 9;
  const high = reach(p, a + 0.85, r * 0.194, r * (0.53 + 0.262 * rng()));
  const low = reach(p, a - 0.72, r * 0.107, -r * 0.51);
  const edge: V[] = [],
    shoulder: V[] = [];
  const phase = rng() * TAU;
  for (let j = 0; j < count; j++) {
    const t = phase + (j * TAU) / count;
    const w = 1 + 0.192 * cos(t * 3) + 0.091 * sin(t * 4 + 0.77);
    const rise = 0.185 * cos(t - a) + 0.197 * rng() - 0.235;
    edge.push(reach(p, t, r * w * (0.847 + 0.294 * rng()), r * rise));
    shoulder.push(reach(p, t + 0.191, r * w * (0.575 + 0.249 * rng()), r * (rise + 0.331 + 0.236 * rng())));
  }
  for (let j = 0; j < count; j++) {
    const next = (j + 1) % count;
    const u = edge[j],
      v = edge[next],
      m = shoulder[j],
      n = shoulder[next];
    const t = phase + (j * TAU) / count;
    const wash = tint(sun, 0.82 + 0.24 * rng());
    const shade = blend(base, wash, 0.372);
    s.tri(low, v, u, base, Mat.Leaf, undefined, shade);
    if (far) {
      s.tri(u, v, high, shade, Mat.Leaf, undefined, sun);
      if (j % 2 === 0) s.tri(u, v, reach(u, t, 0.26 * r, -0.23 * r), wash, Mat.Leaf, undefined, shade);
      continue;
    }
    s.quad(u, v, n, m, shade, Mat.Leaf, undefined, wash);
    s.tri(m, n, high, wash, Mat.Leaf, undefined, tint(sun, 1.08));
    const tuft = lerp(p, u, 0.75);
    const peak = reach(tuft, t, 0.47 * r, r * (0.127 + 0.27 * rng()));
    s.tri(tuft, m, peak, wash, Mat.Leaf, undefined, sun);
    s.tri(v, u, peak, shade, Mat.Leaf, undefined, wash);
    s.tri(m, v, peak, wash, Mat.Leaf, undefined, sun);
    spray(s, lerp(u, peak, 0.46), t, r * (0.321 + 0.19 * rng()), wash);
    if (j % 2 === 0) {
      // The rider sees the lower fringe of a canopy before its top.
      // Break up the shadow under the eaves with short drooping sprays.
      const joint = lerp(low, u, 0.61);
      leaf(s, joint, t + 0.36, 0.62 * r, -0.216 * r, blend(shade, wash, 0.41));
      leaf(s, joint, t - 0.52, 0.48 * r, -0.37 * r, shade);
      leaf(s, lerp(high, m, 0.631), t + 0.77, 0.54 * r, 0.16 * r, sun);
    }
  }
  if (!outside) return;
  const detail = random(seed + 129);
  if (tree === 'willow') {
    for (let i = 0; i < 6; i++) {
      const b = a + (i - 2.5) * 0.432;
      const start = reach(p, b, r * (0.4 + detail() * 0.145), r * 0.039);
      curtain(s, start, b, blend(base, sun, 0.59), detail, far);
    }
  }
  if (tree === 'apple') {
    for (let i = 0; i < (far ? 1 : 3); i++) fruit(s, lerp(low, edge[i * 3], 0.65), a + i * 2.091, far);
  }
}

const foliageColors = {
  oak: [
    [0x275437, 0xbcd957],
    [0x2a5b44, 0x9aca52],
    [0x305b3b, 0xd3ca52],
  ],
  maple: [
    [0x883b29, 0xffaf26],
    [0xa64424, 0xffcf54],
    [0x793027, 0xff8133],
  ],
  willow: [
    [0x155345, 0x8cc34c],
    [0x1b5b40, 0xb4dc57],
    [0x195646, 0x71bc73],
  ],
  elder: [
    [0x103f3a, 0x3da26e],
    [0x193e3c, 0x82bd5c],
    [0x103a37, 0x59b58f],
  ],
  apple: [
    [0x354c29, 0xb1cf42],
    [0x364927, 0xbdca47],
    [0x24583a, 0x97c53d],
  ],
};

interface Branch {
  pivot: V;
  turn: number;
  seed: number;
  index: number;
  far: boolean;
  variant: number;
  tree: Tree;
  bark: number;
}
function fork(s: Sculpt, branch: Branch) {
  const { pivot, turn: a, seed, index, far, variant, tree, bark } = branch;
  const rng = random(seed);
  const arch = tree === 'willow';
  const low = index < 3;
  const radius = (low ? 0.304 : 0.166) * (0.84 + 0.301 * rng()) + (arch ? 0.057 : 0);
  const rise = (low ? 0.557 : 0.739) + rng() * 0.102 - pivot[1];
  const elbow = reach(pivot, a + 0.26, radius * 0.42, rise * 0.62);
  const knuckle = reach(pivot, a - 0.135, radius * 0.79, rise * (arch ? 1.09 : 0.682));
  const top = reach(pivot, a, radius, rise);
  const thickness = tree === 'elder' ? 0.041 : 0.032;
  const [base, sun] = foliageColors[tree][variant];
  const r = (low ? 0.179 : 0.195) * (0.89 + 0.214 * rng());
  limb(s, [pivot, elbow, knuckle, top], [thickness, thickness * 0.72, 0.013, 0.006], bark, far ? 3 : 6);
  foliage(s, { p: top, a, r, seed, base, sun: tint(sun, low ? 0.916 : 1.04) }, tree, far, true);
  const side = index % 2 ? 1 : -1;
  const tip = reach(elbow, a + side * 0.965, radius * 0.555, rise * (0.274 + 0.44 * rng()));
  if (far) limb(s, [elbow, tip], [thickness * 0.498, 0.003], bark, 3);
  else limb(s, [elbow, lerp(knuckle, tip, 0.49), tip], [thickness * 0.498, 0.011, 0.003], bark, 4);
  foliage(
    s,
    { p: tip, a: a + side, r: r * 0.75, seed: seed + 79, base, sun: tint(sun, 0.9) },
    tree,
    far,
    false,
  );
}

function scar(s: Sculpt, p: V, a: number, w: number, c: number) {
  const knee = reach(p, a, w * 1.38, w * 0.4);
  const cut = reach(p, a + 0.31, w * 1.91, w * 0.94);
  limb(s, [p, knee, cut], [w * 0.456, w * 0.36, w * 0.249], c, 7);
  const end = lerp(knee, cut, 1.04);
  s.rod(cut, end, w * 0.196, 0xbb803b, Mat.Wood, w * 0.188, 7);
}

/** Angular forks carry two crowns each. The same branch stations and
 * colour choices drive the close tree and its distant silhouette. */
export function canopy(s: Sculpt, tree: Tree, height: number, variant: number, far: boolean) {
  const old = tree === 'elder';
  const seed = variant * 833 + tree.charCodeAt(0) * 31 + Math.floor(height * 148);
  const rng = random(seed);
  const w = old ? 0.081 : tree === 'willow' ? 0.067 : 0.056;
  const bark = tree === 'willow' ? 0x715249 : old ? 0x694633 : 0x805038;
  const lean = (rng() - 0.5) * 0.167;
  const trunk: V[] = [
    [0, -0.116, 0],
    [0.008, 0.021, 0],
    [-0.012, 0.133, 0.019],
    [0.01 + lean * 0.52, 0.264, 0.04],
    [lean, 0.383, 0.012],
    [lean * 0.92 - 0.043, 0.522, -0.011],
    [lean + 0.013, 0.665, 0.006],
    [lean * 0.871, 0.856, 0.047],
  ];
  const angle = rng() * TAU;
  s.group(T(0, 0, 0, 0, 0, 0, height * (0.945 + 0.12 * rng())), () => {
    limb(s, trunk, [1.44 * w, 1.4 * w, w, w * 0.856, w * 0.789, w * 0.512, 0.022, 0.005], bark, far ? 5 : 12);
    roots(s, trunk[2], w, bark, seed, far, old);
    if (!far) scar(s, lerp(trunk[2], trunk[3], 0.688), angle + 1.6, w, bark);
    for (let i = 0; i < 6; i++)
      fork(s, {
        pivot: trunk[3 + Math.floor(i / 2)],
        turn: angle + i * 2.419 + 0.195 * rng(),
        seed: seed + i * 247,
        index: i,
        far,
        variant,
        tree,
        bark,
      });
    const [base, sun] = foliageColors[tree][variant];
    foliage(s, { p: trunk[7], a: angle, r: 0.217, seed: seed + 47, base, sun }, tree, far, false);
  });
}
