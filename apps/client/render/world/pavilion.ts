import {
  Mat,
  O,
  PI,
  T,
  TAU,
  blend,
  cos,
  lerp,
  mix,
  sides,
  sin,
  sum,
  tint,
  type Sculpt,
  type V,
} from '../core/sculpt';
import { bolt, brass, cream, ink, wood } from '../actors/weapons';
import { flute, piping } from '../actors/tailor';
import { lantern } from './ambient';

const walnut = 0x472529,
  honey = 0xb67342;
function bedroll(s: Sculpt, p: V, yaw: number, c: number) {
  s.group(T(...p, yaw), () => {
    s.box([0, 0.034, 0], [1.592, 0.066, 0.671], tint(c, 0.718), Mat.Cloth, 0.027);
    s.oval([-0.532, 0.096, 0], [0.223, 0.116, 0.289], cream, Mat.Cloth, 11, 6);
    s.rod([0.574, 0.208, -0.354], [0.574, 0.208, 0.354], 0.173, c, Mat.Cloth, 0.166, 13, true);
    for (const d of sides) {
      s.rod([0.574, 0.208, 0.18 * d], [0.574, 0.208, 0.221 * d], 0.18, walnut, Mat.Wood, 0.179, 12);
      s.box([0.557, 0.38, 0.201 * d], [0.084, 0.019, 0.053], brass, Mat.Brass, 0.004);
      s.group(T(0.574, 0.208, 0.356 * d, 0, PI / 2), () => {
        s.hoop(O, 0.11, 0.015, tint(c, 0.591), Mat.Cloth, 12, 4);
        s.hoop(O, 0.061, 0.013, tint(c, 0.643), Mat.Cloth, 11, 4);
      });
    }
  });
}
function travelingCase(s: Sculpt, p: V, c: number, yaw: number) {
  s.group(T(...p, yaw), () => {
    s.box([0, 0.183, 0], [0.61, 0.381, 0.412], c, Mat.Wood, 0.041);
    s.box([0, 0.368, 0], [0.627, 0.096, 0.421], tint(c, 1.128), Mat.Wood, 0.027);
    for (const d of sides) {
      const x = d * 0.219;
      s.box([x, 0.212, 0], [0.043, 0.426, 0.433], walnut, Mat.Wood, 0.014);
      for (const y of [0.052, 0.376]) bolt(s, [x, y, 0.219], 0.017, brass);
      s.box([x, 0.213, 0.221], [0.068, 0.057, 0.018], brass, Mat.Brass, 0.005);
    }
    s.box([0, 0.307, 0.214], [0.077, 0.127, 0.019], brass, Mat.Brass, 0.01);
    s.crystal([0, 0.306, 0.229], 0.019, 0.044, ink, Mat.Metal);
    flute(
      s,
      [
        [-0.081, 0.413, 0],
        [-0.059, 0.464, 0],
        [0.059, 0.464, 0],
        [0.081, 0.413, 0],
      ],
      0.018,
      walnut,
      Mat.Wood,
    );
  });
}
function post(s: Sculpt, x: number, z: number, h: number) {
  s.rod([x, -0.18, z], [x, h, z], 0.05, walnut, Mat.Wood, 0.044, 9);
  for (const y of [0, 0.084, h - 0.176, h - 0.101]) s.cylinder([x, y, z], 0.055, 0.046, brass, Mat.Brass, 10);
  s.oval([x, h, z], [0.064, 0.083, 0.064], brass, Mat.Brass, 12, 6);
}
function pennant(s: Sculpt, p: V, c: number, dir: number) {
  const flag = (u: number, v: number): V => {
    const q = 0.213 * u;
    const w = 0.326 * (1 - 0.683 * u);
    return sum(p, [
      dir * u * 0.924,
      -q - v * w + 0.069 * sin(4.434 * u) + 0.113 * u * sin(PI * v),
      0.118 * sin(TAU * u + v * 0.533),
    ]);
  };
  s.patch(16, 6, flag, (u, v) => tint(c, 0.873 + 0.193 * sin(TAU * u) + 0.121 * cos(PI * v)), Mat.Banner);
  for (const v of [0.096, 0.881])
    s.patch(16, 1, (u, k) => sum(flag(u, v + 0.043 * k), [0, 0, 0.006]), honey, Mat.Banner);
}
/** Layered canvas panels share the ridge curve, with pegged guy ropes and
 * tied-back flaps revealing the lit sleeping area beneath the fabric. */
export function pavilion(s: Sculpt, c: number, dir: number) {
  const g = blend(c, 0xffd792, 0.39);
  const ridge = (d: number, u: number, v: number): V => {
    const ripple = 0.032 * cos(PI * 6 * v) + 0.016 * sin(PI * 11 * v + 0.761 * u);
    const mid = sin(PI * u);
    return [
      d * (1.691 * u - 0.089 * mid + ripple * mid),
      2.521 * (1 - u) + 0.069 - 0.088 * mid - 0.157 * sin(PI * v) * (1 - u) + ripple * mid,
      -1.487 + v * 3.176,
    ];
  };
  const matting = 0x663028;
  s.box([0, 0.006, 0.264], [2.614, 0.04, 2.973], matting, Mat.Cloth, 0.017);
  for (const d of sides) {
    for (let i = 0; i < 4; i++) {
      const v = i / 4;
      s.patch(
        14,
        9,
        (u, t) => ridge(d, u, v + 0.25 * t),
        (u, t) => tint(c, 0.837 + 0.117 * cos(PI * 2 * t) - 0.213 * u + 0.121 * Number(i % 2)),
        Mat.Cloth,
      );
      piping(s, 14, (u) => ridge(d, u, v), 0.015, g, Mat.Cloth);
    }
    for (const q of [0.061, 0.891, 0.947])
      s.patch(3, 34, (u, v) => sum(ridge(d, q + 0.019 * u, v), [0, 0.01, 0]), g, Mat.Cloth);
    s.patch(12, 1, (u, v) => sum(ridge(d, u, 0.963 + 0.033 * v), [0, 0.012, 0]), honey, Mat.Cloth);
    const a = ridge(d, 0, 0),
      b = ridge(d, 1, 0);
    s.rod(a, b, 0.052, walnut, Mat.Wood, 0.067);
    s.tri(a, b, [0, 0, -1.487], tint(c, 0.476), Mat.Cloth);
    for (const z of [-1.4, 0.138, 1.66]) {
      s.rod([d * 1.41, 0.63, z], [d * 2.091, 0.1, z - 0.258], 0.012, 0xb88f62, Mat.Cloth);
      s.rod([d * 2.043, 0, z - 0.27], [d * 2.129, 0.24, z - 0.266], 0.038, wood, Mat.Wood);
    }
    // Arched tiebacks and a folded valance over the opening.
    const flap = (u: number, v: number): V => {
      const mid = sin(PI * v),
        wave = sin(PI * u * 7 + v * 0.916);
      const inner = 0.553 * (1 - v) + 0.538 * mid;
      const outer = 1.691 * (1 - v);
      const x = d * mix(inner, outer, u);
      const q = 0.086 * wave * (1 - 0.67 * mid) * sin(PI * v);
      return [
        x,
        2.47 * v + 0.041 + 0.128 * sin(PI * u) * mid,
        1.691 + q + 0.218 * (1 - u) * mid - 0.107 * sin(PI * v * 2),
      ];
    };
    s.patch(22, 16, flap, (u, v) => tint(c, 0.887 + 0.176 * sin(u * 7 * PI + v)), Mat.Cloth);
    for (const h of [0.014, 0.164])
      piping(s, 18, (t) => flap(h, t), h < 0.1 ? 0.022 : 0.009, honey, Mat.Cloth);
    s.patch(22, 3, (u, v) => sum(flap(u, 0.386 + v * 0.048), [0, 0, 0.012]), tint(honey, 0.9), Mat.Wood);
    const tie = sum(flap(0.031, 0.431), [0, 0, 0.013]);
    s.oval(tie, [0.063, 0.069, 0.061], brass, Mat.Brass, 11, 6);
    const tassel: V = sum(tie, [d * 0.026, -0.283, 0.021]);
    s.rod(tie, tassel, 0.023, honey, Mat.Cloth, 0.016);
    s.rod(tassel, sum(tassel, [0, -0.097, 0.011]), 0.021, brass, Mat.Brass, 0.051);
    s.rod([d * 1.69, 0.06, 1.683], [0, 2.553, 1.683], 0.047, wood, Mat.Wood, 0.061);
    for (let i = 0; i < 9; i++) {
      const q = (i + 0.5) / 9;
      const peg = ridge(d, q, 0.976);
      s.oval(peg, [0.018, 0.021, 0.023], brass, Mat.Brass, 7, 5);
    }
    const cover = (u: number, v: number): V => {
      const x = d * u;
      const h = 2.561 - 1.446 * u;
      return [
        x,
        h - v * (0.517 + 0.293 * u) * (1 - u) + 0.026 * v * sin(PI * u * 6),
        1.724 + v * 0.111 + 0.037 * sin(PI * u * 7),
      ];
    };
    s.patch(17, 5, cover, (u, v) => tint(c, 0.721 + 0.166 * cos(PI * u * 7) + v * 0.106), Mat.Cloth);
    piping(s, 26, (u) => cover(u, 0.98), 0.017, honey, Mat.Cloth);
  }
  post(s, 0, -1.328, 2.712);
  s.rod([0, 2.568, -1.638], [0, 2.568, 2.074], 0.068, walnut, Mat.Wood);
  lantern(s, [0, 2.051, 2.006], 0xffad59, 1.011);
  s.rod([0, 2.414, 2.006], [0, 3.126, 2.006], 0.032, walnut, Mat.Wood);
  bolt(s, [0, 3.138, 2.006], 0.062, brass);
  pennant(s, [0, 3.063, 2.009], tint(c, 1.089), dir);
  bedroll(s, [dir * 0.29, 0.029, 0.358], 0.053, c);
  travelingCase(s, [-dir * 0.393, 0.041, 1.287], 0x86412b, -dir * 0.127);
  travelingCase(s, [dir * 0.737, 0.007, 1.912], 0x653325, dir * 0.14);
  lantern(s, [-dir * 0.523, 0.692, 1.302], 0xffac49, 0.889);
}
export function lineOfLamps(s: Sculpt, a: V, b: V, dip: number, n: number) {
  function node(t: number): V {
    return sum(lerp(a, b, t), [0, -dip * 4 * t * (1 - t), 0]);
  }
  for (let i = 0; i < n; i++) {
    const x = node(i / n),
      y = node((i + 1) / n);
    s.rod(x, y, 0.012, 0x56372b, Mat.Cloth, 0.012, 5);
    const p = lerp(x, y, 0.5);
    if (i % 3 === 0) {
      s.rod(p, sum(p, [0, -0.129, 0]), 0.009, walnut, Mat.Wood);
      lantern(s, sum(p, [0, -0.285, 0]), 0xffac4c, 0.634);
    } else {
      const d = i % 3 === 1 ? 0x97322d : 0x155368;
      const m = lerp(x, y, 0.5),
        q = sum(m, [0, -0.318 - 0.032 * sin(i), 0]);
      const cut = (u: number, v: number): V =>
        sum(lerp(lerp(x, y, 0.08 + 0.84 * u), q, v), [0.018 * sin(PI * u) * v, 0, 0.027 * cos(PI * u) * v]);
      s.patch(6, 5, cut, d, Mat.Banner);
      s.patch(
        3,
        4,
        (u, v) => sum(cut(0.303 + 0.393 * u, 0.097 + 0.611 * v), [0, 0, -0.011]),
        honey,
        Mat.Banner,
      );
    }
  }
}
