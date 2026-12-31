import { elevation, field, type Cell } from '../../../../packages/content/frontier/land';
import { type Sculpt, type V, UP, Mat, TAU, random, sin, cos, blend, tint } from '../core/sculpt';

// Roots and two sunlit tip colours. The same meadow can have spring grass
// in the hollows and straw on a ridge. Snow and cinders have fewer stems.
const stems = [
  [0x47632c, 0x9aca45, 0xefd768],
  [0x0f4138, 0x71b65a, 0xc3b357],
  [0x647991, 0xbbd8ed, 0xffecba],
  [0x492c3a, 0xc67637, 0xffbd54],
  [0x67512d, 0xbacf49, 0xf1bd64],
  [0x1e4e41, 0x77c478, 0xcacf66],
];

type Ground = (x: number, z: number) => number;
function blades(
  s: Sculpt,
  ground: Ground,
  x: number,
  z: number,
  height: number,
  root: number,
  tip: number,
  next: () => number,
) {
  const turn = next() * TAU;
  const count = 5 + Math.floor(next() * 4);
  for (let j = 0; j < count; j++) {
    const a = turn + j * 2.39,
      u = sin(a),
      v = cos(a);
    const scatter = next() * 0.168;
    const px = x + u * scatter,
      pz = z + v * scatter;
    const h = height * (0.49 + 0.51 * next());
    const bend = h * (0.26 + 0.73 * next());
    const w = 0.018 + h * 0.154;
    // Bury each root in its own triangle. On hills the next shoot may
    // sit on a different grade from the one at the centre of the clump.
    const base = ground(px, pz) - 0.02;
    s.tri(
      [px + v * w, base, pz - u * w],
      [px - v * w, base, pz + u * w],
      [px + u * bend + h * 0.26, base + h, pz + v * bend],
      root,
      Mat.Grass,
      UP,
      tint(tip, 0.85 + 0.3 * next()),
    );
  }
}

/** Short blades cluster in the same damp pockets as the taller flowers.
 * The entire patch stays inside its parent's clearance allowance. */
export function shortGrass(s: Sculpt, seed: number, cell: Cell, p: V, biome: number, wet: number, k: number) {
  const dry = biome === 2 || biome === 3;
  const next = random(Math.floor(k * 4294967296));
  const cover = wet + next() * 0.39;
  if (cover < (dry ? 0.71 : 0.29)) return;
  const [base, fresh, straw] = stems[biome];
  const tip = blend(straw, fresh, 0.77 * wet + 0.23 * next());
  const root = tint(base, 0.86 + 0.28 * next());
  const height = (dry ? 0.086 : 0.111) + wet * 0.103;
  const x = cell.x * field.chunk,
    z = cell.z * field.chunk;
  const ground: Ground = (u, v) => elevation(seed, x + u, z + v);
  const count = dry ? 1 : cover > 0.77 ? 4 : cover > 0.48 ? 3 : 2;
  const turn = next() * TAU;
  for (let i = 0; i < count; i++) {
    const dist = 0.132 + next() * 0.245,
      a = turn + i * 2.399;
    blades(s, ground, p[0] + sin(a) * dist, p[2] + cos(a) * dist, height, root, tip, next);
  }
}
