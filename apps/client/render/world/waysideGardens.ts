import { tales } from '../../../../packages/content/frontier/tales';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  O,
  TAU,
  sin,
  cos,
  segment,
  position,
  sides,
  tint,
} from '../core/sculpt';
import { lantern } from './ambient';
import { leaf } from './gardens';
import { type Verge, grounded, prop, rooted } from './waysideGround';

const sap = 0x875236,
  timber = 0x663827,
  straw = 0xedb54e,
  rim = 0xffde96,
  cloud = 0xf5ebca,
  green = 0x358073;

function sunflower(s: Sculpt, x: number, z: number, h: number, phase: number) {
  const end: V = [x + 0.128 * cos(phase), h, z + 0.16 * sin(phase)];
  const stem: V = [x, -0.21, z];
  s.rod(stem, end, 0.032, 0x59833b, Mat.Leaf, 0.025, 5);
  for (const d of sides) {
    const base: V = [(stem[0] + end[0]) * 0.5, h * (0.45 + d * 0.08), (stem[2] + end[2]) * 0.5];
    leaf(s, base, [x + d * 0.363, base[1] + 0.253, z + 0.19], 0.158, 0.095, d < 0 ? 0x5d9238 : 0x84a737);
  }
  s.group(T(...end, 0.573 * cos(phase), -0.25, 0.36 * phase), () => {
    s.oval(O, [0.131, 0.131, 0.071], 0x77331c, Mat.Paint, 7, 4);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      const p: V = [0.253 * sin(a), 0.253 * cos(a), 0.035];
      const b: V = [0.106 * sin(a - 0.367), 0.106 * cos(a - 0.367), 0.012];
      const c: V = [0.106 * sin(a + 0.367), 0.106 * cos(a + 0.367), 0.012];
      s.tri(b, p, c, i % 2 ? 0xffbe15 : 0xffe256, Mat.Leaf);
    }
  });
}
function sunflowers(s: Sculpt) {
  for (let i = 0; i < 6; i++)
    sunflower(s, 0.42 * cos(i * 4.367), 0.368 * sin(i * 4.367), 1.22 + 0.465 * cos(i * 4.012), i);
}

function post(s: Sculpt) {
  s.box([0, 0.323, 0], [0.167, 1.372, 0.159], sap, Mat.Wood, 0.024);
  s.box([0, 0.925, 0], [0.194, 0.078, 0.199], timber, Mat.Wood, 0.014);
  s.box([0, 0.998, 0], [0.198, 0.073, 0.207], rim, Mat.Wood, 0.017);
}
function rail(s: Sculpt) {
  s.box([0, 0.5, 0], [0.114, 1, 0.112], sap, Mat.Wood);
}

/** Rake the rails to meet the posts even on opposite sides of a triangle seam. */
function hurdle(v: Verge, ends: [number, number][]) {
  let last: V | undefined;
  for (const [x, z] of ends) {
    const root = rooted(v, x, z);
    prop(v, 'post', post, root, 0.31, 1.09);
    const p = position(root);
    if (last) {
      const [x0, y0, z0] = last;
      for (const h of [0.317, 0.764]) {
        const a: V = [x0, y0 + h, z0],
          b: V = [p[0], p[1] + h, p[2]];
        prop(v, 'rail', rail, segment(a, b), 0.76, 0.36);
      }
    }
    last = p;
  }
}
function dovecote(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.355, 0.412],
      [0.235, 0.393],
      [0.359, 0.254],
      [0.583, 0.243],
    ],
    0x907f75,
    Mat.Stone,
    8,
  );
  s.cylinder([0, 1.295, 0], 0.176, 1.849, timber, Mat.Wood, 8);
  for (let i = 0; i < 4; i++) {
    const a = (TAU * i) / 4;
    s.rod([0, 1.31, 0], [0.695 * sin(a), 2.115, 0.695 * cos(a)], 0.074, sap, Mat.Wood, 0.082, 5);
  }
  s.cylinder([0, 2.127, 0], 0.939, 0.154, sap, Mat.Wood, 8);
  s.cylinder([0, 2.786, 0], 0.747, 1.249, cloud, Mat.Paint, 8);
  for (const y of [2.236, 2.796, 3.389]) {
    s.cylinder([0, y, 0], 0.791, 0.133, timber, Mat.Wood, 8);
    s.cylinder([0, y + 0.045, 0], 0.797, 0.046, straw, Mat.Brass, 8);
  }
  for (let i = 0; i < 8; i++) {
    s.group(T(0, 0, 0, (TAU * (i + 0.5)) / 8), () => {
      for (const y of [2.481, 3.039]) {
        s.box([0, y, 0.699], [0.231, 0.231, 0.034], 0x332333, Mat.Paint);
        s.oval([0, y + 0.084, 0.703], [0.121, 0.122, 0.028], 0x332333, Mat.Paint, 9, 5);
        s.box([0, y - 0.123, 0.787], [0.338, 0.065, 0.226], sap, Mat.Wood, 0.013);
      }
    });
  }
  for (let i = 0; i < 3; i++) {
    const r = 1.069 - i * 0.281;
    s.cylinder([0, 3.613 + i * 0.294, 0], r, 0.367, tint(green, 0.77 + i * 0.122), Mat.Tile, 8, r - 0.393);
  }
  s.cylinder([0, 4.452, 0], 0.089, 0.587, sap, Mat.Wood, 7, 0.055);
  s.oval([0, 4.66, 0], [0.174, 0.204, 0.174], straw, Mat.Brass, 8, 4);
  s.tri([0, 4.424, 0], [0.946, 4.327, 0.161], [0, 4.074, 0], 0xd63e26, Mat.Banner);
}

function hay(s: Sculpt) {
  for (const [x, y, z, angle] of [
    [-0.35, 0.237, 0, -0.045],
    [0.376, 0.223, -0.021, 0.067],
    [0.023, 0.712, 0.049, 0.245],
  ]) {
    s.group(T(x, y, z, angle), () => {
      s.box(O, [0.714, 0.499, 1.004], straw, Mat.Leaf, 0.069);
      for (const d of sides) s.box([0, 0, d * 0.268], [0.727, 0.507, 0.064], 0xbf8134, Mat.Leather, 0.01);
      if (s.detail)
        for (let i = 0; i < 13; i++) {
          const a = (TAU * i) / 13;
          s.rod(
            [0.269 * sin(a), 0.122 * cos(a), -0.441],
            [0.319 * sin(a), 0.172 * cos(a), -0.569],
            0.023,
            rim,
            Mat.Leaf,
            0.007,
            4,
          );
        }
    });
  }
}

/** A lantern on a stack of roadside stones. Its local cloth uses the same
 * colour as the neighboring warden. There is deliberately no quest light. */
function waymark(s: Sculpt, biome: number) {
  const hue = tales[biome].hue;
  const rock = [0x8c8275, 0x607a63, 0xa0bdd5, 0x66505a, 0x8b6254, 0x597878][biome];
  s.lathe(
    O,
    [
      [-0.296, 0.522],
      [0.31, 0.461],
      [0.417, 0.315],
      [0.76, 0.287],
      [0.828, 0.192],
    ],
    rock,
    Mat.Stone,
    6,
  );
  s.cylinder([0, 1.532, 0], 0.088, 1.699, timber, Mat.Wood, 6);
  s.cylinder([0, 2.349, 0], 0.122, 0.145, straw, Mat.Brass, 6);
  s.box([0.17, 2.164, 0], [1.327, 0.105, 0.139], sap, Mat.Wood, 0.015);
  s.rod([0, 1.726, 0], [0.452, 2.158, 0], 0.051, sap, Mat.Wood, 0.053, 5);
  s.rod([0.655, 2.173, 0], [0.655, 1.962, 0], 0.021, timber, Mat.Metal);
  lantern(s, [0.655, 1.699, 0], 0xffb863, 1.06);
  s.quad(
    [-0.433, 2.169, 0],
    [-0.078, 2.169, 0],
    [-0.097, 1.41, 0.069],
    [-0.453, 1.41, 0.069],
    hue,
    Mat.Banner,
  );
  s.tri([-0.452, 1.414, 0.069], [-0.097, 1.414, 0.069], [-0.356, 1.186, 0.04], rim, Mat.Banner);
}
export function waysideGarden(v: Verge) {
  const { q } = v;
  if (q.kind === 'fold') {
    hurdle(v, [
      [-3.844, -1.167],
      [-3.621, 1.51],
      [-1.458, 2.494],
      [0.984, 2.577],
      [3.467, 2.409],
    ]);
    prop(v, 'dovecote', dovecote, rooted(v, -1.797, 1.413), 1.14, 4.9);
    prop(v, 'hay', hay, rooted(v, -2.962, 1.062, 0.45, 0.9));
    prop(v, 'sunflowers', sunflowers, rooted(v, 0.866, 2.747, 2.45, 0.829), 0.75);
    prop(v, 'sunflowers', sunflowers, rooted(v, -3.331, -1.645, 2.03), 0.78);
  } else if (q.kind === 'garden') {
    hurdle(v, [
      [-2.15, -0.573],
      [0.017, -0.37],
      [1.667, -1.003],
    ]);
    for (const [x, z, h] of [
      [-1.727, 0.587, 0.83],
      [-0.811, 0.153, 1.212],
      [0.267, 0.653, 0.868],
      [1.551, 0.182, 0.947],
    ])
      prop(v, 'sunflowers', sunflowers, rooted(v, x, z, 0, h), 0.78);
  } else if (q.kind === 'waymark') {
    prop(v, 'waymark/' + q.biome, (s) => waymark(s, q.biome), rooted(v), 1.096, 2.44);
  } else if (q.kind === 'rest') {
    hurdle(v, [
      [-2.187, -0.749],
      [0.386, -1.379],
      [2.217, -0.343],
    ]);
    prop(v, 'hay', hay, grounded(v.seed, rooted(v, 0.998, -0.127, 0.293), 0.693, 0.515));
    prop(v, 'waymark/' + q.biome, (s) => waymark(s, q.biome), rooted(v, -1.473, 0.185), 1.096, 2.44);
  }
}
