import { blinkAt } from '../core/blink';
import type { Solid } from '../../../../packages/content/layout';
import type { Stage } from '../core/pipeline';
import {
  type V,
  type Sculpt,
  T,
  O,
  Mat,
  TAU,
  PI,
  sin,
  cos,
  multiply,
  sides,
  tint,
  random,
  min,
  lerp,
} from '../core/sculpt';
import { boulder } from './landscape';
import { brass, wood, iron } from '../actors/weapons';

/** Wind-bent trunks, offset crowns and individual, split fronds. Each
 * tree sits on a rock in the sea beyond the traversable headland. */
function palm(s: Sculpt, h: number, seed: number) {
  const rng = random(seed);
  const bend = 0.098 + rng() * 0.22;
  const trunk = (u: number): V => [h * bend * sin(u * 1.13), h * u, h * u * u * 0.108];
  const bark = 0x87513b;
  for (let i = 0; i < 9; i++) {
    const u = i / 9;
    s.rod(
      trunk(u),
      trunk((i + 1) / 9),
      h * (0.037 - u * 0.015),
      tint(bark, 0.83 + rng() * 0.47),
      Mat.Wood,
      h * (0.031 - u * 0.014),
      6,
    );
  }
  const crown = trunk(1);
  for (let i = 0; i < 13; i++) {
    const a = TAU * (i * 0.38196 + 0.153 * rng());
    const reach = h * (0.26 + 0.194 * rng()),
      lift = (0.61 + i * 0.059) * reach;
    const c = i < 5 ? 0x166657 : i % 2 ? 0x439a56 : 0x91b948;
    s.group(T(...crown, a), () => {
      const leaf = (u: number, x: number): V => [
        x,
        lift * u - 1.18 * reach * u * u - Math.abs(x) * 0.46,
        u * reach,
      ];
      const width = (t: number) => 0.167 * reach * sin(t * Math.PI) ** 0.64;
      s.rod(O, leaf(0.52, 0), 0.032, tint(c, 1.21), Mat.Leaf, 0.012, 5);
      for (const d of sides)
        for (let j = 0; j < 7; j++) {
          const u = j / 7,
            v = (j + 1) / 7;
          const p = leaf(u, 0),
            q = leaf(v, 0);
          const shade = tint(c, 0.79 + 0.33 * rng());
          const order = d === 1;
          const tip = leaf(min(1, v + 0.082), d * width(v));
          const edge = leaf(min(1, u + 0.123), d * width(u));
          if (order) s.quad(p, q, tip, edge, shade, Mat.Leaf);
          else s.quad(q, p, edge, tip, shade, Mat.Leaf);
        }
    });
  }
  for (const d of sides)
    s.oval(
      [crown[0] + 0.127 * d, h - 0.134, crown[2] + 0.071],
      [0.137, 0.17, 0.141],
      0xb8833d,
      Mat.Wood,
      6,
      4,
    );
}

export function shoals(s: Sculpt) {
  const keys = [
    [-1.57, 23.5, 6.27, 0.37],
    [1.73, 29.3, 9.82, 1.78],
    [23.84, 1.2, 6.4, 1.57],
    [-24.75, 2.7, 7.88, 2.35],
    [-26.2, -6.84, 4.87, 2.712],
    [26.19, -17.5, 7.63, 0.38],
    [-25.05, -22.38, 4.63, 1.61],
    [29.21, 21.6, 6.74, 2.17],
    [-30.47, 20.44, 6.87, 3.98],
    [13.56, 38.24, 9.37, 0.19],
    [-13.94, 37.5, 8.53, 1.68],
    [-10.93, -31.64, 5.63, 1.38],
    [11.32, -29.4, 4.88, 2.36],
  ];
  for (const [i, [x, z, h, yaw]] of keys.entries()) {
    s.group(T(x, -0.286, z, yaw), () => {
      const radius = i < 2 ? 1.314 : 1.817;
      boulder(s, [0, -0.918, 0], radius, 0x765844, i + 712);
      s.lathe(
        O,
        [
          [-1.42, radius * 0.758],
          [-0.31, radius * 0.855],
          [0, radius * 0.684],
        ],
        0x94735e,
        Mat.Stone,
        9,
        false,
        true,
        0xb6b46d,
      );
      s.cylinder(O, radius * 0.64, 0.082, 0x89ae54, Mat.Floor, 9);
      palm(s, h, i * 61 + 36);
      if (i % 3 === 0) s.group(T(-0.49, 0.04, 0.342, 2.977), () => palm(s, h * 0.608, i + 79));
      for (const d of sides)
        boulder(s, [d * radius * 0.642, -1.295, 0.518], radius * 0.557, 0xb89062, i + d + 61);
      s.ring([0, -1.293, 0], radius * 1.02, 0.085, 0x8be2e4, Mat.Channel, 19);
    });
  }
}

function gull(s: Sculpt) {
  const cream = 0xf5ebdc,
    ink = 0x303955;
  s.oval(O, [0.103, 0.091, 0.298], 0xf0dbbd, Mat.Feather, 9, 6, true, cream);
  s.rod([0, 0.039, 0.171], [0, 0.081, 0.334], 0.078, cream, Mat.Feather, 0.062, 7);
  s.oval([0, 0.091, 0.31], [0.076, 0.071, 0.097], cream, Mat.Feather, 8, 5);
  s.rod([0, 0.078, 0.369], [0, 0.064, 0.481], 0.032, 0xe7a534, Mat.Scale, 0.006, 5);
  for (const [i, d] of sides.entries()) {
    s.bind(3, () => s.oval([d * 0.058, 0.11, 0.356], [0.014, 0.017, 0.016], ink, Mat.Cornea, 6, 4));
    for (let k = 0; k < 3; k++) {
      const x = d * k * 0.047;
      s.tri(
        [x, 0.036, -0.149],
        [x + d * 0.065, 0.021, -0.454 + k * 0.017],
        [x - d * 0.016, 0.029, -0.466 + k * 0.011],
        cream,
        Mat.Feather,
      );
    }
    s.bind(1 + i, () =>
      s.patch(
        10,
        4,
        (u, v) => {
          const lift = sin(u * PI);
          const z = 0.137 + 0.151 * lift - u * u * 0.283;
          const chord = (0.203 + 0.168 * lift) * (1 - u ** 4);
          const notch = v === 1 ? cos(10 * PI * u) * 0.024 : 0;
          return [
            d * (0.041 + 1.026 * u),
            0.049 + 0.154 * lift - 0.059 * u + 0.043 * sin(v * PI),
            z - v * chord + notch,
          ];
        },
        (u, v) => (u > 0.71 ? ink : v > 0.74 ? 0xa9bbc6 : cream),
        Mat.Feather,
      ),
    );
  }
}

/** Wings hinge independently. A flock glides around the windmill well
 * above the playable walk, banking into the turn between wing beats. */
export function gulls(stage: Stage, t: number, low: boolean) {
  for (let i = 0; i < (low ? 3 : 7); i++) {
    const side = i % 2 ? 1 : -1;
    const a = t * 0.188 + 0.92 - i * 0.052;
    const r = 31 + side * (i + 0.57) * 0.795;
    const fly = T(
      sin(a) * r,
      11.86 + 1.57 * sin(a * 2.7 + i * 0.297) + i * 0.278,
      cos(a) * r,
      a + TAU / 4,
      -0.083 * cos(a * 2.7),
      0.313 * sin(t * 0.37 + i * 0.087),
      0.76 + i * 0.017,
    );
    const cycle = t * 9.137 + i * 1.358;
    const flap = Math.max(0, sin(t * 0.934 - i * 0.91));
    const beat = flap * (0.579 * sin(cycle) + 0.097 * sin(2 * cycle + 0.12));
    const fold = 0.113 + 0.126 * flap * cos(cycle - 0.579);
    const wing = (d: number) => multiply(fly, T(0, 0, 0, d * fold, 0, beat * d));
    const blink = t === 0 ? 0 : blinkAt(i, t);
    const eye = multiply(fly, T(0, 0.1 * blink, 0, 0, 0, 0, 1, 1 - 0.909 * blink, 1));
    stage.draw('coastal gull', gull, fly, 0xffffff, 1, 'backdrop', [fly, wing(-1), wing(1), eye], 0);
  }
}

/** The mill lookout is a landing for the two rotating gangways. The
 * centre is kept level for the eight spawn positions and construction. */
export function chartDeck(s: Sculpt, q: Solid) {
  const { w, d, h } = q;
  const n = 32;
  s.box([0, 0.182, 0], [w - 0.19, 0.314, d - 0.23], 0x492f2b, Mat.Wood, 0.131);
  for (let i = 0; i < n; i++) {
    const x = w * ((i + 0.5) / n - 0.5);
    s.box(
      [x, h - 0.12, 0],
      [w / n - 0.008, 0.24, d],
      tint(0xa5663b, 0.987 + 0.117 * cos(i * 27)),
      Mat.DeckZ,
      0.014,
    );
  }
  const y = h + 0.016;
  for (const sign of sides) {
    s.box([0, h - 0.112, sign * (d / 2 - 0.046)], [w + 0.021, 0.254, 0.233], wood, Mat.Wood, 0.035);
    s.box([0, y, sign * (d / 2 - 0.224)], [w, 0.022, 0.061], brass, Mat.Brass);
    for (let i = 0; i < 9; i++) {
      const x = (w * (i - 4)) / 8.37;
      s.box([x, 0.132, 0], [0.162, 0.183, d + 0.311], wood, Mat.Wood);
      s.box([x, 0.182, sign * (d / 2 + 0.102)], [0.192, 0.297, 0.169], iron, Mat.Metal);
      s.cylinder([x, h + 0.029, sign * (d / 2 - 0.046)], 0.071, 0.063, brass, Mat.Brass, 7);
    }
  }
  s.ring([0, y, 0], 2.377, 2.377, 0x285161, Mat.Stone, 48);
  for (const radius of [1.791, 2.137, 2.381])
    s.ring([0, y + 0.002, 0], radius, 0.044, 0xf2bc68, Mat.Brass, 56);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const p = (angle: number, r: number): V => [sin(angle) * r, y + 0.006, cos(angle) * r];
    const radius = i % 4 ? 1.639 : i % 8 ? 0.915 : 0.428;
    const delta = i % 4 ? 0.014 : 0.101;
    const tip = p(a, 2.116);
    const foot = p(a, radius - 0.112);
    for (const d of sides)
      s.tri(foot, p(a + d * delta, radius), tip, d === 1 ? 0xf9d58b : i % 8 ? 0x82c9c4 : 0xd98648, Mat.Brass);
  }
  for (const side of sides) {
    const a: V = [side * 2.576, y + 0.003, 0],
      b: V = [side * 5.976, y + 0.003, 0];
    for (const d of sides) {
      const mid = lerp(a, b, 0.769);
      mid[2] = d * 0.317;
      s.tri(a, b, mid, d === 1 ? 0xffdb8b : 0x254751, Mat.Brass);
    }
  }
}
