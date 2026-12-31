import type { Stage } from '../core/pipeline';
import {
  type V,
  type M,
  type Sculpt,
  T,
  Mat,
  PI,
  TAU,
  O,
  sin,
  cos,
  scale,
  random,
  lerp,
  segment,
  tint,
} from '../core/sculpt';
import type { Director } from '../core/camera';
import { brass, iron, cream } from '../actors/weapons';
const white = 0xffffff;
export function contact(
  stage: Stage,
  p: V,
  r: number,
  alpha = 0.64,
  depth = r,
  yaw = 0,
  pitch = 0,
  roll = 0,
) {
  stage.draw(
    'contact',
    (s) => s.ring(O, 1, 1, 0x0f1022, Mat.Shadow, 15),
    T(...p, yaw, pitch, roll, r, 1, depth),
    white,
    alpha,
    'translucent',
  );
}
/** Camera-facing smoke from a fire or collapse. */
export function cloud(stage: Stage, lens: Director, p: V, r: number, c: number, alpha: number) {
  const a = lens.right,
    b = lens.up,
    n = lens.forward;
  const m: M = [
    a[0] * r,
    n[0],
    b[0] * r,
    p[0],
    a[1] * r,
    n[1],
    b[1] * r,
    p[1],
    a[2] * r,
    n[2],
    b[2] * r,
    p[2],
  ];
  stage.draw('ambient/dust', (s) => s.ring(O, 1, 1, 0xffffff, Mat.Smoke, 12), m, c, alpha, 'translucent');
}

/** Camera-facing circular light scatter with a quadratic falloff. */
export function halo(stage: Stage, lens: Director, p: V, size: number, c: number, alpha = 0.38) {
  const r = scale(lens.right, size),
    d = scale(lens.up, size),
    n = lens.forward;
  const m: M = [r[0], n[0], d[0], p[0], r[1], n[1], d[1], p[1], r[2], n[2], d[2], p[2]];
  stage.draw('halo', (s) => s.ring(O, 1, 1, white, Mat.Halo, 16), m, c, alpha, 'add');
}
export function line(stage: Stage, a: V, b: V, width: number, c: number, alpha = 0.94) {
  stage.draw(
    'line',
    (s) =>
      s.lathe(
        O,
        [
          [0, 1],
          [1, 0.7],
        ],
        white,
        Mat.Mark,
        5,
        false,
        false,
      ),
    segment(a, b, width),
    c,
    alpha,
    'add',
  );
}
export function band(stage: Stage, p: V, r: number, c: number, alpha = 0.89, thick = false, stripe = false) {
  stage.draw(
    'band' + Number(thick) + Number(stripe),
    (s) => {
      s.ring(O, 1, thick ? 0.05 : 0.009, white, stripe ? Mat.Rune : Mat.Mark, 68);
    },
    T(...p, 0, 0, 0, r),
    c,
    alpha,
    'translucent',
  );
}
export function mote(
  stage: Stage,
  p: V,
  size: number,
  c: number,
  alpha = 1,
  stretch = 1,
  yaw = 0,
  pitch = 0,
) {
  stage.draw(
    'star',
    (s) => s.crystal(O, 0.61, 2, white, Mat.Mark, 4),
    T(...p, yaw, pitch, 0, size, size * stretch, size),
    c,
    alpha,
    'add',
  );
}
export function fire(stage: Stage, lens: Director, p: V, t: number, size = 1, low = false) {
  const x = p[0],
    y = p[1],
    z = p[2];
  for (let i = 0; i < 7; i++) {
    const q = (i + 1) * 1.718,
      r = i === 0 ? 0 : 0.18 * size;
    const h = (i === 0 ? 1.06 : 0.68) + 0.17 * sin(q + t * 4.52) + 0.114 * cos(q * 2.7 + t * 2.14);
    const a = T(
      x + sin(q) * r,
      y,
      z + cos(q) * r,
      q + t * 0.56,
      0.175 * cos(t * 5 + q),
      0.09 * sin(5 * t + q),
      size * 0.229,
      size * h,
      size * 0.229,
    );
    stage.draw(
      'fire',
      (s) =>
        s.lathe(
          O,
          [
            [0, 0.46],
            [0.173, 0.76],
            [0.392, 0.62, 0.56, 0.14],
            [0.686, 0.34, 0.34, -0.16],
            [1, 0.016, 0.016, 0.273],
          ],
          0xffce42,
          Mat.Fire,
          7,
          false,
          false,
          0xff3d1c,
        ),
      a,
    );
  }
  const heat = 0.88 + 0.094 * sin(t * 4.98) + 0.066 * cos(t * 8.34);
  halo(stage, lens, [x, y + 0.36 * size, z - 0.07], 1.28 * size, 0xff751f, 0.62 * heat);
  halo(stage, lens, [x, y + 0.21 * size, z - 0.147], 0.89 * size, 0xffca4e, 0.49 * heat);
  for (let i = 0; i < (low ? 7 : 29); i++) {
    const progress = (0.73205 * i + t * (0.193 + 0.013 * (i % 13))) % 1;
    const r = size * (0.142 + progress * 0.54);
    mote(
      stage,
      [
        x + sin(i * 4.33 + progress * 3.58) * r,
        y + (0.28 + progress * 1.86) * size,
        z + cos(i * 3.7 + t) * r,
      ],
      0.0135 * size,
      i % 3 === 0 ? 0xffdd94 : 0xff7b2c,
      1 - progress,
      1.58,
      i,
      0.47,
    );
  }
}
export function embers(
  stage: Stage,
  lens: Director,
  p: V,
  t: number,
  range: number,
  count: number,
  weather: string,
  sheltered = false,
) {
  if (!weather) return;
  const snow = weather === 'snow',
    rain = weather === 'rain' || weather === 'storm',
    wind = weather === 'wind';
  const warm = weather === 'embers' || weather === 'cinders' || weather === 'fireflies',
    petal = weather === 'petals';
  const c = snow
    ? 0xdbedff
    : rain
      ? 0x9ec9ec
      : wind
        ? 0xf9fff9
        : petal
          ? 0xffb2bd
          : warm
            ? 0xff9a26
            : weather === 'rift'
              ? 0xe47afc
              : 0x9ce2ff;
  const period = range * 2;
  const mod = (a: number, b: number) => a - b * Math.floor(a / b);
  for (let i = 0; i < count; i++) {
    const h = mod(i * 3.72 + (rain ? -14 : snow ? -1.27 : warm ? 0.778 : -0.52) * t, 14) - 1.5;
    const x =
      p[0] +
      mod(117.49 * i - p[0] + sin(1.34 * t + i) * 0.37 + t * (wind ? 4.8 : rain ? 1.1 : 0.43), period) -
      range;
    const z = p[2] + mod(i * 43.23 - p[2] + sin(t * 0.72 + i) * 0.69, period) - range;
    const y = h + (rain ? 0 : 0.094 * sin(t + i * 4.7));
    const shine = 0.64 + 0.29 * cos(t * 3.1 + i * 3.34);
    const size = rain ? 0.015 : snow ? 0.029 : petal ? 0.042 : 0.017;
    const depth =
      (x - lens.eye[0]) * lens.forward[0] +
      (z - lens.eye[2]) * lens.forward[2] +
      (y - lens.eye[1]) * lens.forward[1];
    if (depth < 1.672) continue;
    if (
      sheltered &&
      lens.layout.solids.some(
        (q) =>
          q.kind === 'roof' &&
          y < q.y + q.h &&
          Math.abs(x - q.x) < q.w * 0.5 &&
          Math.abs(z - q.z) < q.d * 0.5,
      )
    )
      continue;
    // Keep streaks near the shoulder short and faint, especially when
    // running into the wind. Their projected length grows as depth falls.
    const fade = Math.min(1, (depth - 1.672) * 0.18);
    if (rain) line(stage, [x, y, z], [x + 0.061, y - 0.526, z], 0.0058, c, 0.178 * fade);
    else if (wind) line(stage, [x, y, z], [x - 0.68, y + 0.052, z], 0.007, c, 0.119 * fade);
    else {
      mote(stage, [x, y, z], size, c, 0.78 * shine, petal ? 1.57 : 1, i * 1.4 + t, petal ? 1.15 : 0);
      if (warm && i % 4 === 0) halo(stage, lens, [x, y, z], 0.113, c, 0.57 * shine);
    }
  }
}
export function hearth(s: Sculpt) {
  const rand = random(149);
  s.cylinder([0, 0.01, 0], 0.523, 0.052, 0x261b22, Mat.Stone, 16);
  for (let i = 0; i < 13; i++) {
    const k = (TAU * i) / 13;
    s.group(T(0.491 * sin(k), 0.074, 0.491 * cos(k), k), () => {
      s.oval(
        O,
        [0.128, 0.074 + rand() * 0.041, 0.11],
        tint(0x696068, 0.84 + rand() * 0.37),
        Mat.Stone,
        7,
        5,
        false,
      );
    });
  }
  for (let i = 0; i < 44; i++) {
    const k = i * 2.399,
      r = 0.073 + 0.269 * rand();
    const c = i % 4 ? 0x3f2729 : 0xef5724;
    s.oval(
      [sin(k) * r, 0.052 + 0.041 * rand(), cos(k) * r],
      [0.064, 0.037, 0.046],
      c,
      i % 4 ? Mat.Stone : Mat.Light,
      7,
      4,
      false,
    );
  }
  for (let i = 0; i < 8; i++) {
    const k = (TAU * i) / 8;
    const a: V = [0.344 * sin(k), 0.102, 0.344 * cos(k)],
      b: V = [-0.077 * cos(k), 0.287 + rand() * 0.153, 0.118 * sin(k)];
    s.rod(a, b, 0.069, 0x492329, Mat.Wood, 0.052, 9);
    s.rod(a, lerp(a, b, -0.023), 0.054, 0xd78c57, Mat.Wood, 0.053, 9);
    s.rod(a, lerp(a, b, -0.026), 0.033, 0x834c36, Mat.Wood, 0.032, 8);
    const m = segment(a, b);
    s.group(m, () => {
      for (let j = 0; j < 8; j++) {
        const t = (j * TAU) / 8,
          spare = rand() > 0.708;
        const u = 0.056 + 0.217 * rand(),
          v = 0.495 + 0.411 * rand();
        const r = 0.069 - u * 0.016 - 0.004;
        s.rod(
          [sin(t) * r, u, cos(t) * r],
          [sin(t + 0.124) * 0.052, v, cos(t + 0.124) * 0.052],
          spare ? 0.0043 : 0.01,
          spare ? 0xfd6529 : 0x241720,
          spare ? Mat.Light : Mat.Wood,
          spare ? 0.002 : 0.009,
          6,
        );
      }
      for (let j = 0; j < 4; j++) {
        const t = (j * TAU) / 4,
          y = 0.381 + rand() * 0.331;
        s.rod(
          [sin(t) * 0.059, y, cos(t) * 0.059],
          [sin(t + 0.638) * 0.062, y + 0.026, cos(t + 0.638) * 0.062],
          0.005,
          0xf26926,
          Mat.Light,
          0.004,
          4,
        );
      }
    });
  }
}
/** A timber wheel carrying eight candles, suspended from four chains. */
export function chandelier(s: Sculpt, timber: number, drop: number) {
  s.hoop(O, 1.468, 0.084, timber, Mat.Wood, 24, 5);
  s.hoop(O, 1.545, 0.026, brass, Mat.Brass, 24, 4);
  s.cylinder(O, 0.186, 0.241, brass, Mat.Brass, 10);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    const x = 1.469 * sin(a),
      z = 1.469 * cos(a);
    if (i % 2 === 0) s.rod(O, [x, 0, z], 0.036, iron, Mat.Metal, 0.057, 5);
    if (i % 3 === 0) {
      s.rod([x, 0, z], [x * 0.47, drop, z * 0.47], 0.022, iron, Mat.Metal, 0.022, 4);
      continue;
    }
    s.cylinder([x, 0.088, z], 0.12, 0.094, brass, Mat.Brass, 7, 0.148);
    s.cylinder([x, 0.241, z], 0.064, 0.218, cream, Mat.Cloth, 7);
    s.lathe(
      [x, 0.332, z],
      [
        [0, 0.024],
        [0.083, 0.054],
        [0.193, 0.006, 0.006, 0.038],
      ],
      0xff992b,
      Mat.Hot,
      6,
    );
  }
}

export function lantern(s: Sculpt, p: V, c = 0xffb749, size = 1) {
  s.group(T(...p, 0, 0, 0, size), () => {
    s.lathe(
      O,
      [
        [-0.209, 0.033],
        [-0.145, 0.109],
        [-0.119, 0.094],
        [0.128, 0.126],
        [0.179, 0.158],
        [0.263, 0.043],
        [0.292, 0.017],
      ],
      iron,
      Mat.Metal,
      6,
    );
    s.lathe(
      O,
      [
        [-0.109, 0.099],
        [0.113, 0.134],
      ],
      tint(c, 0.73),
      Mat.Hot,
      6,
      false,
      true,
      c,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      s.rod(
        [sin(a) * 0.098, -0.112, cos(a) * 0.098],
        [sin(a) * 0.137, 0.138, cos(a) * 0.137],
        0.009,
        brass,
        Mat.Brass,
        0.01,
        5,
      );
    }
    for (const y of [-0.126, 0.149]) s.cylinder([0, y, 0], y < 0 ? 0.117 : 0.158, 0.021, brass, Mat.Brass, 6);
    s.group(T(0, 0.307, 0, 0, PI / 2), () => s.hoop(O, 0.038, 0.007, brass, Mat.Brass, 8, 4));
  });
}

/** Daybreak camp fire. Varying growth cycles keep the silhouette alive without
 * stretching a single billboard. The shorter tongues are occluded by the logs. */
export function bonfire(stage: Stage, lens: Director, p: V, t: number, low = false, size = 1) {
  const x = p[0],
    y = p[1],
    z = p[2];
  const pulse = 0.916 + 0.053 * cos(4.373 * t) + 0.031 * sin(8.643 * t);
  const peak = (i: number) => (i === 0 ? 0.73 : 0.486 + 0.141 * cos(3.1 * i));
  for (let i = 0; i < (low ? 7 : 13); i++) {
    const n = low ? 7 : 13;
    const a = (i * TAU) / n + t * 0.287;
    const radius = i === 0 ? 0 : size * (0.146 + 0.056 * cos(4.18 * i + 1.236 * t));
    const wave = 0.81 + 0.18 * sin(5.581 * t + i * 3.167) + 0.12 * sin(2.789 * t + i * 1.814);
    const h = peak(i) * wave * size;
    const s = (i === 0 ? 0.129 : 0.099 - 0.019 * cos(i)) * size;
    const m = T(
      x + sin(a) * radius,
      y + 0.103 * size,
      z + cos(a) * radius,
      a,
      0.021 + 0.177 * sin(2.741 * t + i),
      0.142 * cos(4.417 * t + i),
      s,
      h,
      s,
    );
    stage.draw(
      'bonfire/veil',
      (s) =>
        s.lathe(
          O,
          [
            [0, 0.451],
            [0.142, 0.912],
            [0.309, 0.815, 0.76, 0.124],
            [0.445, 0.669, 0.626, -0.127],
            [0.638, 0.367, 0.437, -0.194],
            [0.79, 0.179, 0.261, 0.049],
            [0.999, 0.004, 0.005, 0.328],
          ],
          0xffffff,
          Mat.Bonfire,
          9,
          true,
          false,
        ),
      m,
      0xffffff,
      0.547,
      'add',
    );
    if (i < 7)
      stage.draw(
        'bonfire/heart',
        (s) =>
          s.lathe(
            O,
            [
              [0, 0.436],
              [0.124, 0.643],
              [0.273, 0.537, 0.486, 0.057],
              [0.432, 0.348, 0.331, -0.136],
              [0.548, 0.168, 0.188, -0.142],
              [0.689, 0.006, 0.003, 0.138],
            ],
            0xffc333,
            Mat.Fire,
            7,
            true,
            false,
            0xff3d24,
          ),
        m,
      );
  }
  const heat = 0.81 + 0.146 * cos(t * 5.421) + 0.064 * sin(t * 8.179);
  halo(stage, lens, [x, y + 0.224 * size, z - 0.087], 1.103 * size, 0xff7936, 0.669 * pulse);
  halo(stage, lens, [x, y + 0.174 * size, z - 0.152], 0.557 * size, 0xffb03d, 0.596 * heat);
  halo(stage, lens, [x, y + 0.284 * size, z - 0.242], 0.349 * size, 0xffd675, 0.309 * heat);
  for (let i = 0; i < (low ? 14 : 44); i++) {
    const k = (i * 0.4179 + t * (0.336 + 0.026 * (i % 9))) % 1;
    const r = 0.103 + 0.287 * k;
    const b: V = [
      x + sin(i + 4.12 * k) * r + 0.081 * k,
      y + 0.242 + k * 1.351,
      z + cos(i * 3.141 + t * 0.523) * r,
    ];
    mote(stage, b, 0.0093 - 0.004 * k, i % 3 === 0 ? 0xffdb79 : 0xff7c1d, (1 - k) * pulse, 1.718, i, 0.236);
  }
  if (low) return;
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.278 + i * 0.16667) % 1;
    const cloudSize = (0.127 + 0.412 * k) * size;
    const d = scale(lens.up, cloudSize),
      r = scale(lens.right, cloudSize),
      n = lens.forward;
    const m: M = [
      r[0],
      n[0],
      d[0],
      x + 0.21 * k + 0.096 * sin(i * 1.832 + k * 4),
      r[1],
      n[1],
      d[1],
      y + 0.461 + k * 1.257,
      r[2],
      n[2],
      d[2],
      z + 0.021 * k,
    ];
    stage.draw(
      'bonfire/smoke',
      (s) => s.ring(O, 1, 1, 0x948594, Mat.Smoke, 16),
      m,
      0xffffff,
      0.159 * sin(k * PI),
      'translucent',
    );
  }
}
