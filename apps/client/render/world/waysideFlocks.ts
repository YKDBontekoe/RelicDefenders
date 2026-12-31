import { elevation } from '../../../../packages/content/frontier/land';
import {
  type V,
  type M,
  type Sculpt,
  Mat,
  T,
  O,
  PI,
  TAU,
  at,
  sin,
  cos,
  clamp,
  multiply,
  sides,
  position,
} from '../core/sculpt';
import { contact } from './ambient';
import { type Verge, rooted, visible } from './waysideGround';

const wool = 0xf5ebca,
  boots = 0x493134,
  smoke = 0x644744;
const feet: V[] = [
  [-0.187, 0, 0.331],
  [0.187, 0, 0.331],
  [-0.187, 0, -0.348],
  [0.187, 0, -0.348],
];

function sheep(s: Sculpt, lamb: boolean) {
  s.oval([0, 0.71, 0], [0.399, 0.404, 0.626], wool, Mat.Fur, 10, 7);
  s.oval([0, 0.653, -0.623], [0.1, 0.176, 0.099], 0xfdf6dc, Mat.Fur, 6, 4);
  if (s.detail)
    for (let i = 0; i < 9; i++) {
      const a = (TAU * i) / 9;
      s.oval(
        [0.243 * sin(a), 0.813 + 0.068 * cos(3 * a), 0.418 * cos(a)],
        [0.181, 0.215, 0.194],
        0xfff6da,
        Mat.Fur,
        6,
        4,
      );
    }
  s.bind(1, () => {
    s.oval([0, 0, 0.205], [0.218, 0.198, 0.315], smoke, Mat.Fur, 9, 6);
    s.oval([0, -0.082, 0.434], [0.138, 0.108, 0.122], 0x835452, Mat.Fur, 7, 5);
    s.oval([0, 0.124, 0.168], [0.231, 0.141, 0.231], wool, Mat.Fur, 7, 5);
    for (const d of sides) {
      s.rod([d * 0.138, 0.067, 0.145], [d * 0.382, -0.027, 0.073], 0.079, boots, Mat.Fur, 0.034, 6);
      if (!lamb && s.detail)
        s.line(
          [
            [0.174 * d, 0.143, 0.186],
            [0.268 * d, 0.187, 0.134],
            [0.293 * d, 0.094, 0.069],
            [0.282 * d, 0.024, 0.141],
            [0.248 * d, 0.057, 0.206],
          ],
          0.043,
          0xbf8656,
          Mat.Fur,
          5,
        );
      s.oval([d * 0.147, 0.021, 0.372], [0.044, 0.051, 0.041], 0x201c2b, Mat.Cornea, 6, 4);
      if (s.detail) {
        s.oval([d * 0.155, 0.035, 0.407], [0.014, 0.016, 0.009], 0xfff9e1, Mat.Paint, 5, 3);
        s.oval([d * 0.046, -0.074, 0.548], [0.014, 0.013, 0.012], boots, Mat.Paint, 5, 3);
      }
    }
  });
  for (const [i, p] of feet.entries())
    s.bind(i + 2, () => {
      s.cylinder([p[0], 0.326, p[2]], 0.052, 0.533, smoke, Mat.Fur, 6, 0.086);
      s.cylinder([p[0], 0.059, p[2] + 0.01], 0.079, 0.118, boots, Mat.Fur, 6, 0.069);
    });
}

/** Plant all four hooves on their own triangles. A lamb occasionally springs
 * straight up. The muzzle follows its own slower grazing rhythm. */
export function sheepPose(seed: number, root: M, scale: number, t: number, lamb: boolean) {
  const u = clamp(((t % 8) - 3.06) / 0.47);
  const lift = lamb ? 0.36 * 4 * u * (1 - u) : 0;
  const graze = clamp(0.19 + 0.996 * sin(t * 1.522)) * (1 - clamp(lift * 12));
  root[7] += lift;
  const neck = T(
    0,
    0.866 - graze * 0.279,
    0.387,
    0.37 * sin(t * 1.93),
    -0.133 + 1.316 * graze,
    0.078 * cos(t * 1.35),
  );
  const pose = [root, multiply(root, neck)];
  for (const hoof of feet) {
    const [x, y, z] = at(root, hoof);
    const offset = (elevation(seed, x, z) + lift - y) / scale;
    pose.push(multiply(root, T(0, offset, 0, 0, 0, 0, 1, 1 - offset / 0.59, 1)));
  }
  return pose;
}

function graze(v: Verge, dx: number, dz: number, yaw: number, age: number, lamb: boolean) {
  const size = lamb ? 0.711 : 1.074;
  const root = rooted(v, dx, dz, yaw, size);
  const mask = visible(v, root, 0.73, 1.1);
  if (!mask) return;
  const foot = position(root);
  const pose = sheepPose(v.seed, root, size, v.e.still && lamb ? (dx > 0 ? 7.4 : 5.436) : v.time + age, lamb);
  v.stage.draw(
    lamb ? 'wayside/lamb' : 'wayside/ewe',
    (s) => sheep(s, lamb),
    root,
    0xffffff,
    1,
    'opaque',
    pose,
    Number(v.range < 24),
    undefined,
    mask,
  );
  if (v.range < 31) contact(v.stage, foot, 0.58 * size, 0.52 * mask, 0.873 * size, v.q.yaw + yaw);
}

export function graziers(v: Verge) {
  if (v.range > 62) return;
  if (v.q.kind === 'fold') {
    graze(v, 2.1, -0.38, 1.844, 1.35, false);
    graze(v, 2.42, -1.868, 2.554, 3.184, true);
    graze(v, 0.03, -0.971, -2.36, 5.896, false);
    graze(v, -2.12, -0.17, 0.774, 2.701, true);
  } else {
    graze(v, -1.33, 0.327, 1.562, 1.965, false);
    graze(v, 1.24, -0.56, -0.573, 2.671, false);
    graze(v, 0.325, 0.832, -0.227, 4.676, true);
  }
}

function bird(s: Sculpt, dark: boolean) {
  const plumage = dark ? 0x4d354c : 0xfff5dc,
    tip = dark ? 0xa35042 : 0x39435c;
  s.oval(O, [0.121, 0.103, 0.341], plumage, Mat.Feather, 6, 4);
  s.oval([0, 0.038, 0.297], [0.082, 0.079, 0.094], plumage, Mat.Feather, 6, 4);
  s.rod([0, 0.032, 0.362], [0, 0.023, 0.499], 0.034, 0xe08739, Mat.Paint, 0.004, 4);
  s.tri([-0.166, -0.044, -0.492], [0, 0, -0.073], [0.166, -0.044, -0.492], tip, Mat.Feather);
  for (const d of sides)
    s.bind(d < 0 ? 1 : 2, () => {
      s.quad(
        [0, 0, 0.156],
        [0.506 * d, 0.077, 0.222],
        [0.583 * d, 0.081, -0.166],
        [0, 0, -0.204],
        plumage,
        Mat.Feather,
      );
      s.tri(
        [0.506 * d, 0.077, 0.222],
        [1.062 * d, 0.114, -0.142],
        [0.583 * d, 0.081, -0.166],
        tip,
        Mat.Feather,
      );
      for (let i = 0; i < 3; i++)
        s.tri(
          [0.583 * d, 0.081, -0.166],
          [d * (0.66 + i * 0.133), 0.086, -0.298 + i * 0.046],
          [d * (0.763 + i * 0.119), 0.095, -0.042],
          tip,
          Mat.Feather,
        );
    });
}

/** A loose, banking flock over the grazing grounds. The wing tips coast between bursts. */
export function flyover(v: Verge) {
  const { q, time: t, stage } = v;
  const dark = q.biome === 1 || q.biome === 3;
  const base = q.kind === 'fold' ? 0 : q.x * 0.617 + q.z * 0.185;
  const y = elevation(v.seed, q.x, q.z) + (q.kind === 'fold' ? 10.473 : q.biome === 1 ? 21.34 : 14.161);
  for (let i = 0; i < (v.e.low ? 3 : 6); i++) {
    const a = t * 0.268 + base - i * 0.119;
    const r = 18.432 + 1.232 * sin(3.63 * i) + 0.98 * cos(2.267 * a);
    const wave = sin(t * 9.353 + i * 3.47);
    const flap = wave * clamp(1.42 * cos(2.13 * a + i * 0.25) + 0.217);
    const h = y + 1.256 * sin(1.851 * a + i * 0.768) - 0.065 * wave;
    const root = T(
      q.x + r * sin(a),
      h,
      q.z + r * cos(a),
      a + PI / 2,
      -0.13 * cos(1.851 * a + i * 0.768),
      -0.181 + 0.12 * sin(2 * a),
      0.596 + i * 0.056,
    );
    const bend = 0.074 + 0.488 * flap;
    const wings = [root, multiply(root, T(0, 0, 0, 0, 0, -bend)), multiply(root, T(0, 0, 0, 0, 0, bend))];
    stage.draw('wayside/bird/' + Number(dark), (s) => bird(s, dark), root, 0xffffff, 1, 'opaque', wings, 0);
  }
}
