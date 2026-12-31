import { type V, type Sculpt, Mat, T, O, TAU, sin, cos, multiply, sides, tint } from '../core/sculpt';
import { type Verge, prop, rooted, visible } from './waysideGround';
import { leaf, lily } from './gardens';

const teak = 0x8c4f34,
  oak = 0x673b2b,
  rope = 0xd4a365,
  amber = 0xe9952c,
  flax = 0xf7cb6b;
function skep(s: Sculpt) {
  for (const d of sides)
    for (const e of sides) s.box([0.337 * d, 0.087, 0.33 * e], [0.112, 0.876, 0.112], teak, Mat.Wood, 0.016);
  s.box([0, 0.549, 0], [1.127, 0.106, 1.116], oak, Mat.DeckX, 0.023);
  s.lathe(
    O,
    [
      [0.587, 0.451],
      [0.886, 0.459],
      [1.312, 0.338],
      [1.501, 0.211],
      [1.571, 0.084],
    ],
    amber,
    Mat.Leaf,
    12,
  );
  for (let i = 0; i < 8; i++) {
    const r = 0.481 - 0.0072 * i * i;
    s.cylinder([0, 0.68 + i * 0.119, 0], r, 0.092, tint(flax, 1 - i * 0.023), Mat.Leaf, 12, r - 0.011 * i);
  }
  s.oval([0, 0.787, 0.481], [0.116, 0.091, 0.029], 0x40252d, Mat.Wood, 8, 4);
  s.box([0, 0.683, 0.53], [0.338, 0.047, 0.224], teak, Mat.Wood, 0.015);
  s.cylinder([0, 1.509, 0], 0.224, 0.117, 0x327b68, Mat.Paint, 10, 0.149);
  s.hoop([0, 1.586, 0], 0.11, 0.029, rope, Mat.Wood, 8, 4);
}
function bumblebee(s: Sculpt) {
  s.oval(O, [0.035, 0.035, 0.065], 0xffb52b, Mat.Fur, 6, 4);
  s.oval([0, 0, 0.029], [0.038, 0.036, 0.019], 0x562331, Mat.Fur, 6, 3);
  for (const d of sides) s.oval([d * 0.046, 0.036, -0.006], [0.046, 0.012, 0.033], 0xeffbfa, Mat.Paint, 5, 3);
}
export function apiary(v: Verge) {
  const stops = [
    [-2.176, 0.148, 0.3, 1.08],
    [-1.569, -1.384, -0.166, 0.89],
    [1.493, 0.481, -0.486, 0.962],
    [2.198, -0.958, -0.138, 1.159],
  ];
  for (const [x, z, yaw, scale] of stops) {
    const m = rooted(v, x, z, yaw, scale);
    prop(v, 'skep', skep, m, 0.821, 1.681);
    if (v.range > 23 || !visible(v, m, 0.821, 1.681)) continue;
    for (let i = 0; i < (v.e.low ? 1 : 4); i++) {
      const a = i * 2.114 + x * 4.631 + 1.949 * v.time;
      const r = 0.67 + 0.478 * cos(0.71 * a);
      const b = T(
        0.563 * sin(1.612 * a),
        1.152 + 0.385 * cos(2.411 * a),
        0.693 + r * 0.57,
        a,
        0.37 * sin(7 * a),
        0.47 * cos(6 * a),
      );
      v.stage.draw('wayside/bee', bumblebee, multiply(m, b));
    }
  }
}

function frame(s: Sculpt, cloth: boolean) {
  for (const d of sides) {
    const x = 1.927 * d;
    s.rod([x, -0.649, 0], [x, 2.978, 0], 0.127, oak, Mat.Wood, 0.089, 7);
    s.rod([x, 1.884, 0], [x - 0.694 * d, 2.667, 0], 0.068, teak, Mat.Wood, 0.063, 5);
    for (const y of [0.271, 2.648, 2.762]) s.cylinder([x, y, 0], 0.147, 0.071, rope, Mat.Wood, 7);
    s.cylinder([x, 2.976, 0], 0.178, 0.299, cloth ? 0x632655 : 0x237981, Mat.Canvas, 7, 0.011);
  }
  s.rod([-2.36, 2.708, 0], [2.36, 2.708, 0], 0.091, teak, Mat.Wood);
}

function herbFrame(s: Sculpt) {
  frame(s, true);
  for (const d of sides) {
    const x = d * 1.927;
    s.rod([x, 1.962, 0], [x, 2.781, 0.857], 0.051, teak, Mat.Wood);
    s.rod([x, 2.804, -0.754], [x, 2.804, 0.948], 0.062, teak, Mat.Wood);
  }
  for (let i = 0; i < 9; i++) {
    const x = i * 0.49 - 2.207;
    const c = i % 2 ? 0x438456 : 0x98b344;
    s.patch(
      1,
      6,
      (u, w) => [x + 0.493 * u, 2.814 + 0.32 * sin(w * Math.PI), -0.786 + w * 1.773],
      c,
      Mat.Canvas,
    );
    s.tri([x, 2.822, 0.984], [x + 0.493, 2.822, 0.984], [x + 0.246, 2.538, 0.992], c, Mat.Canvas);
  }
}
function bouquet(s: Sculpt, colour: number) {
  s.rod(O, [0, -0.224, 0], 0.014, rope, Mat.Wood, 0.014, 4);
  for (let i = 0; i < 7; i++) {
    const a = (TAU * i) / 7;
    const tip: V = [0.131 * sin(a), -0.657 + 0.117 * sin(2 * a), 0.131 * cos(a)];
    s.rod([0, -0.126, 0], tip, 0.017, 0x437245, Mat.Leaf, 0.013, 4);
    s.oval(tip, [0.079, 0.141, 0.078], i % 3 ? colour : tint(colour, 1.32), Mat.Leaf, 6, 4);
  }
  s.cylinder([0, -0.232, 0], 0.068, 0.064, rope, Mat.Wood, 7);
}
function herbPot(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.284, 0.23],
      [0.082, 0.235],
      [0.427, 0.361],
      [0.541, 0.356],
    ],
    0xb0533e,
    Mat.Paint,
    10,
  );
  s.cylinder([0, 0.488, 0], 0.379, 0.084, flax, Mat.Paint, 10);
  s.cylinder([0, 0.556, 0], 0.316, 0.047, 0x62382a, Mat.Leaf, 10);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.37;
    const tip: V = [0.423 * sin(a), 0.842 + 0.161 * sin(4.713 * a), 0.393 * cos(a)];
    leaf(s, [0, 0.553, 0], tip, 0.235, 0.093, i % 2 ? 0x437741 : 0x7abe53);
    if (i % 2) lily(s, tip, 0.129, 0xfb988c, 6);
  }
}
export function herbarist(v: Verge) {
  const rack = rooted(v, 0, -1.276);
  prop(v, 'bower', herbFrame, rack, 2.46, 3.257);
  if (visible(v, rack, 2.46, 3.257)) {
    for (let i = -3; i <= 3; i++) {
      const col = [0x9861c8, 0xda4863, 0xe68c2f, 0x60b0ab][Math.abs(i)];
      const root = multiply(
        rack,
        T(
          i * 0.491,
          2.687,
          0.034,
          0,
          0.139 * sin(i + v.time * 1.644),
          0.077 * sin(i * 0.671 + v.time * 1.537),
          1 + 0.13 * cos(i * 2.041),
        ),
      );
      v.stage.draw(
        'wayside/bunch/' + col,
        (s) => bouquet(s, col),
        root,
        0xffffff,
        1,
        'opaque',
        undefined,
        Number(v.range < 23),
      );
    }
  }
  for (const [x, z, k] of [
    [1.716, 0.029, 1.202],
    [1.297, 0.857, 0.754],
    [2.293, 0.742, 1.144],
    [-2.29, -0.419, 1.128],
    [-1.632, 0.295, 0.953],
  ])
    prop(v, 'pot', herbPot, rooted(v, x, z, k, k), 0.593, 1.21);
}

function dryingRack(s: Sculpt) {
  frame(s, false);
  for (const h of [2.302, 1.227]) {
    s.rod([-1.917, h, 0], [1.917, h, 0], 0.029, rope, Mat.Wood, 0.029, 6);
    for (let i = -3; i <= 3; i++)
      s.oval([0.48 * i + 0.204, h, 0], [0.087, 0.076, 0.08], i % 2 ? 0xc85529 : 0xeadaac, Mat.Paint, 7, 4);
  }
  if (!s.detail) return;
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.204;
    s.rod([x, 2.286, -0.034], [x - 0.143, 0.372, -0.214], 0.012, 0x88aa97, Mat.Cloth, 0.012, 4);
  }
  for (let i = 0; i < 10; i++) {
    const y = 0.386 + i * 0.192,
      z = -0.216 + i * 0.018;
    s.rod([-1.779, y, z], [1.642, y, z], 0.012, 0x98c6b1, Mat.Cloth, 0.012, 4);
  }
}
function catchOfDay(s: Sculpt, silver: boolean) {
  const colour = silver ? 0xb7e6ea : 0xea7451;
  s.rod(O, [0, -0.237, 0.043], 0.015, rope, Mat.Wood, 0.015, 4);
  s.tri([-0.156, -0.108, 0.06], [0.156, -0.108, 0.06], [0, -0.297, 0.072], colour, Mat.Scale);
  s.oval([0, -0.483, 0.066], [0.142, 0.268, 0.078], colour, Mat.Scale, 8, 5);
  s.tri(
    [0, -0.431, 0.079],
    [-0.194, -0.356, 0.087],
    [0, -0.593, 0.089],
    silver ? 0x3e7997 : 0xad3629,
    Mat.Feather,
  );
  s.oval([0.043, -0.602, 0.132], [0.024, 0.023, 0.019], 0x242234, Mat.Paint, 6, 4);
}

function creel(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.29, 0.257],
      [0.06, 0.271],
      [0.31, 0.453],
      [0.66, 0.379],
      [0.841, 0.267],
    ],
    teak,
    Mat.Wood,
    12,
  );
  s.cylinder([0, 0.844, 0], 0.209, 0.011, 0x362638, Mat.Wood);
  for (let i = 0; i <= 6; i++)
    s.hoop([0, 0.18 + i * 0.105, 0], 0.342 + 0.102 * cos(i * 0.638 - 1.145), 0.032, rope, Mat.Wood, 10, 4);
}
export function fishery(v: Verge) {
  const rack = rooted(v, 0, -1.057);
  prop(v, 'nets', dryingRack, rack, 2.43, 3.241);
  if (visible(v, rack, 2.43, 3.241)) {
    for (const y of [2.302, 1.227])
      for (let i = -3; i <= 3; i++) {
        const silver = (i + Number(y > 2)) % 2 === 0;
        const swing = 0.111 * sin(v.time * 2.76 + i * 0.693 + y);
        const m = multiply(
          rack,
          T(0.48 * i, y, 0.02, swing * 0.8, -0.211, swing, 1 + 0.126 * sin(i * 1.98 + y)),
        );
        v.stage.draw(
          'wayside/fish/' + Number(silver),
          (s) => catchOfDay(s, silver),
          m,
          0xffffff,
          1,
          'opaque',
          undefined,
          Number(v.range < 19),
        );
      }
  }
  for (const [x, z, k] of [
    [1.318, 0.383, 1.087],
    [2.314, 0.069, 1.256],
    [-1.843, 0.976, 0.829],
  ])
    prop(v, 'creel', creel, rooted(v, x, z, 0, k), 0.71, 1.14);
}
