import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import { type V, type Sculpt, T, Mat, O, TAU, PI, sin, cos, abs, random, sides, tint } from '../core/sculpt';
import { oak, banner, tuft, boulder } from './landscape';
import { arc, brass, wood } from '../actors/weapons';
import { halo, hearth, lantern, contact, embers, mote } from './ambient';
import { fir, valley } from './valley';
import { pavilion, lineOfLamps } from './pavilion';
import { bonfire } from './ambient';

/** Inlaid, slightly worn paving laid in staggered concentric courses. */
export function rosette(s: Sculpt, r: number, n: number, c: number, trim = brass, count = 4, plaza = false) {
  const rand = random(18);
  s.lathe(
    O,
    [
      [-0.33, r * 0.956],
      [-0.17, r * 0.981],
      [-0.154, r],
      [-0.053, r],
      [-0.017, r * 0.978],
    ],
    tint(c, 0.73),
    Mat.Stone,
    n,
    true,
    true,
    c,
  );
  s.hoop([0, -0.116, 0], 0.997 * r, 0.017, trim, Mat.Brass, n, 5);
  // This large plaza travels from underfoot to the horizon. Keep its top
  // continuous and resolve the narrow radial joints at fragment scale.
  if (plaza) s.ring([0, -0.004, 0], 0.966 * r, 0.966 * r, c, Mat.Medallion, n * 2);
  else
    for (let i = 0; i < count; i++) {
      const m = Math.max(6, Math.ceil((n * (i + 1)) / count));
      const size = (r * 0.966) / count;
      const start = ((i % 2 ? 0.5 : 0) * TAU) / m;
      for (let k = 0; k < m; k++) {
        const a = start + (k * TAU) / m,
          b = start + ((k + 1) * TAU) / m;
        const tone = tint(c, 0.913 + 0.186 * rand());
        s.ring(
          [0, -0.003 - 0.003 * rand(), 0],
          size * (i + 1),
          size - (i ? 0.008 : 0),
          tone,
          Mat.Stone,
          4,
          a + 0.003,
          b - 0.003,
        );
      }
    }
  if (!plaza) for (const i of [0.694, 0.904, 0.932]) s.ring(O, r * i, 0.009, trim, Mat.Brass, n * 2);
  const marks = plaza ? 32 : n;
  for (let k = 0; k < marks; k++) {
    const a = (k * TAU) / marks;
    s.group(T(0, 0.0001, 0, a), () => {
      const q = 0.798 * r,
        w = (plaza ? 0.021 : 0.03) * r;
      if (k % 2 === 0) {
        for (const dir of sides) {
          s.quad(
            [0, 0, q + (plaza ? 0.064 : 0.08) * r],
            [dir * w, 0, q],
            [0, 0, q - (plaza ? 0.064 : 0.07) * r],
            [dir * w * 0.42, 0, q],
            trim,
            Mat.Brass,
          );
        }
      } else {
        s.quad(
          [-w * 0.85, 0, q],
          [0, 0, q + 0.029 * r],
          [w * 0.85, 0, q],
          [0, 0, q - 0.029 * r],
          tint(trim, 0.9),
          Mat.Brass,
        );
      }
    });
  }
}
function encampment(s: Sculpt) {
  const rand = random(15);
  const ground = 0x5d5242;
  s.lathe(
    O,
    [
      [-1.25, 8.85],
      [-0.173, 7.37],
      [-0.123, 6.6],
    ],
    ground,
    Mat.Stone,
    37,
  );
  rosette(s, 2.984, 48, 0x716260, 0xa57543, 6);
  for (let i = 0; i < 94; i++) {
    const a = (i * TAU) / 94,
      r = 3.032 + rand() * 0.515;
    boulder(s, [sin(a) * r, -0.139, cos(a) * r], 0.057 + 0.167 * rand(), 0x75635c, i);
  }
  for (const side of sides) {
    const c = side < 0 ? 0x90301e : 0x24576a;
    const g = side < 0 ? 0x96331e : 0x1e475b;
    s.group(T(side * 5.176, -0.13, 3.846, PI + 0.621 * side, 0, 0, 1.126), () => pavilion(s, c, side));
    s.group(T(side * 3.74, -0.146, -1.659, PI + 0.364 * side), () => {
      const height = 3.421;
      s.rod(O, [0, height, 0], 0.066, wood, Mat.Wood, 0.044);
      for (const y of [0.191, 2.924, 3.205]) s.cylinder([0, y, 0], 0.073, 0.113, brass, Mat.Brass);
      s.crystal([0, height, 0], 0.054, 0.302, brass, Mat.Brass);
      banner(s, [0, 2.928, 0.078], 0, g, 1.788, 0.868);
      s.rod([0, 1.432, 0.027], [0.466 * side, 1.498, 0.266], 0.038, wood, Mat.Wood);
      lantern(s, [0.463 * side, 1.117, 0.261], 0xffb255, 1.225);
    });
    const a: V = [side * 5.033, 5.721, -1.128],
      b: V = [side * 3.227, 3.271, 7.138];
    s.rod([b[0], -0.39, b[2]], b, 0.068, wood, Mat.Wood, 0.046);
    lineOfLamps(s, a, b, 0.869, 12);
    for (let i = 0; i < 6; i++) {
      const x = side * (4.481 + rand() * 3.14),
        z = 5.776 + rand() * 3.84;
      s.group(T(x, -1, z, rand() * TAU), () => fir(s, 4.77 + rand() * 3.65, 0x254652, i + 8 * side, i % 2));
    }
    s.group(T(side * 6.37, -0.428, -0.15, -side * 1.849), () =>
      oak(s, 6.32, side < 0 ? 0xbb542c : 0x95633d, 21),
    );
    for (let i = 0; i < 9; i++) {
      const a = side * (0.383 + i * 0.192),
        r = 2.843 + rand() * 1.63;
      boulder(
        s,
        [r * sin(a), -0.212, r * cos(a)],
        0.304 + rand() * 0.387,
        tint(0x756360, 0.686 + rand() * 0.38),
        i * 42,
      );
    }
  }
  for (let i = 0; i < 216; i++) {
    const a = TAU * rand(),
      r = 3.031 + rand() * 1.84;
    tuft(s, [r * sin(a), -0.163, r * cos(a)], rand() > 0.51 ? 0x597341 : 0x9b713a, 0.149 + rand() * 0.437, i);
  }
  for (let i = 0; i < 83; i++) {
    const a = TAU * rand(),
      r = 1.779 + rand() * 1.081;
    const x = r * sin(a),
      z = r * cos(a);
    const c = i % 4 ? 0xcd5d29 : 0xde9f41;
    s.tri([x - 0.056, 0.0037, z], [x + 0.065, 0.0033, z + 0.035], [x, 0.028, z - 0.047], c, Mat.Cloth);
  }
}
export function campScene(stage: Stage, e: Environment, lens: Director, title = false) {
  const t = e.time;
  const center = title
    ? -Math.min(1.287, Math.max(0.824, (0.603 * lens.width) / lens.height - 0.139))
    : lens.solo
      ? 0.643
      : lens.campSlots.length === 4
        ? -0.084
        : 0;
  // Give the front pair room to rest their weapons, including the point
  // of the Vanguard's long sword. Keep the larger solo and title fires.
  const party = !title && !lens.solo;
  const size = party ? 0.807 : 1;
  const depth = title ? -1.473 : party ? -1.711 : -1.416;
  stage.draw('campground', encampment);
  stage.draw('fire-circle', hearth, T(center, 0, depth, 0, 0, 0, size));
  valley(stage, lens, e);
  bonfire(stage, lens, [center, 0.081 * size, depth], t, e.low, size);
  contact(stage, [center, 0.002, depth], 0.785 * size, 0.843);
  stage.light(
    [center + 0.026 * sin(3.12 * t), 0.491 + 0.057 * cos(t * 4.59), depth],
    0xff9137,
    4.4,
    1.837 + 0.143 * cos(t * 4.76) + 0.077 * sin(t * 8.016),
  );
  stage.light([-1.12, 2.514, -1.963], 0xffe6c6, 4.653, 0.931);
  stage.light([1.13, 2.38, 0.99], 0x64beff, 4.6, 2.1);
  for (const side of sides) {
    const p: V = [side * 3.862, 2.18, 2.014];
    stage.light(p, 0xff9842, 3.974, 1.469);
    halo(stage, lens, p, 0.921, 0xff9033, 0.628);
    const q: V = [side * 4.68, 0.707, 2.319];
    stage.light(q, 0xff9a4f, 2.089, 1.797);
    halo(stage, lens, q, 0.814, 0xffbf5c, 0.614);
  }
  embers(stage, lens, [0, 0, 0.517], t, 5.175, e.low ? 35 : 124, 'fireflies');
}
function rotunda(s: Sculpt) {
  rosette(s, 1.16, 40, 0x485065, 0xb59161);
  s.ring([0, 0.0005, 0], 1.111, 0.007, 0x339aa9, Mat.Light, 88);
  s.lathe(
    [0, -1.735, 0],
    [
      [0, 2],
      [0.196, 1.624],
      [1.37, 1.072],
      [1.572, 1.156],
    ],
    0x26263b,
    Mat.Stone,
    40,
  );
  s.cylinder([0, -1.387, 0], 17, 0.7, 0x23233e, Mat.Floor, 32);
  for (let i = 0; i < 10; i++) {
    const yaw = (TAU * i) / 10 + 0.314;
    const p: V = [sin(yaw) * 6.52, -1.243, cos(yaw) * 6.52];
    s.group(T(...p, yaw), () => {
      s.lathe(
        O,
        [
          [-0.714, 0.663],
          [0.892, 0.648],
          [1.071, 0.573],
          [1.199, 0.46],
          [6.79, 0.315],
          [6.945, 0.61],
          [7.473, 0.656],
        ],
        0x30324d,
        Mat.Stone,
        10,
      );
      for (const y of [0.935, 1.116, 1.228, 6.676, 6.761])
        s.cylinder([0, y, 0], y < 1.01 ? 0.624 : y > 6 ? 0.373 : 0.536, 0.037, 0x765234, Mat.Brass, 10);
      if (i === 0 || i === 9 || i === 4 || i === 5) {
        s.rod([0, 5.649, -0.6], [0, 5.649, 0.096], 0.034, brass, Mat.Brass);
        banner(s, [0, 5.656, -0.576], PI, 0x173d5d, 3.785, 1.333, 0xaf8844);
        s.rod([0, 2.584, -0.749], [0, 2.584, -0.419], 0.029, wood, Mat.Wood);
        lantern(s, [0, 2.16, -0.735], 0x78cdff, 1.36);
      }
    });
  }
}
export function turntable(stage: Stage, e: Environment, lens: Director) {
  const t = e.time;
  stage.draw('turntable', rotunda);
  stage.draw(
    'turntable-vista',
    (s) => {
      const rand = random(75);
      for (let i = 0; i < 62; i++) {
        const yaw = rand() * TAU,
          d = 9 + rand() * 16,
          h = 1 + rand() * 10;
        s.lathe(
          [sin(yaw) * d, -2, cos(yaw) * d],
          [
            [0, 0.723],
            [h * 0.859, 0.437],
            [h, 0.048],
          ],
          0x1c2546,
          Mat.Distant,
          8,
        );
      }
    },
    undefined,
    0xffffff,
    1,
    'backdrop',
  );
  for (const d of sides) {
    const p: V = [d * 1.788, 0.942, 5.45];
    halo(stage, lens, p, 0.936, 0x429cf9, 0.698);
    stage.light(p, 0x368aff, 2.866, 1.93);
  }
  stage.light([-1, 2.167, -1.711], 0xffe6bf, 4, 1.53);
  stage.light([1.13, 2.385, 0.99], 0x64beff, 4.6, 2.02);
  stage.light([-1.571, 1.834, 1.775], 0xff894c, 3.769, 1.526);
  stage.light([0.579, 0.682, -1.48], 0xb0ccff, 3.23, 0.287);
  for (let i = 0, n = e.low ? 16 : 56; i < n; i++) {
    const a = i * 1.113 + t * 0.104;
    const r = 1.804 + 0.459 * sin(i * 1.6 + t * 0.66);
    const p: V = [r * sin(a), ((1.71 * i + t * 0.108) % 3.67) - 0.154, 1.013 + r * cos(a)];
    const c = i % 3 ? 0xffb657 : arc,
      pulse = 0.485 + 0.357 * cos(t * 0.964 + i * 0.322);
    if (abs(p[0]) < 0.58 && p[2] < 0.28) continue;
    mote(stage, p, 0.0092, c, pulse, 1.517, a, 0.082);
    if (i % 3 === 0) halo(stage, lens, p, 0.074, c, pulse * 0.45);
  }
  contact(stage, [0, 0.003, 0], 0.781, 0.56, 0.487);
}
