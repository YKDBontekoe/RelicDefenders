import { ClassId } from '../../../../packages/content/ids';
import { HairId } from '../../../../packages/progression/catalog';
import type { Appearance } from '../../../../packages/progression/types';
import {
  type V,
  type Sculpt,
  Mat,
  PI,
  TAU,
  sin,
  cos,
  abs,
  sides,
  max,
  mix,
  tint,
  color,
  sum,
  T,
  O,
  lerp,
} from '../core/sculpt';
import { flute, curve } from './tailor';

interface Cut {
  hair: number;
  style: number;
  hood: boolean;
  goggles: boolean;
  long: boolean;
  hairpin: number;
}

/** Tapered cross sections follow a centreline. A dark root, broad
 * light-facing plane and split ends read as a single swept lock. */
export function lock(
  s: Sculpt,
  path: V[],
  width: number,
  c: number,
  axis: V = [0, 0, 1],
  round = 0.47,
  seed = 1,
) {
  const n = s.detail === 2 ? 14 : s.detail ? 10 : 6;
  flute(
    s,
    path,
    (t) => width * (0.01 + sin(PI * (0.088 + t * 0.912)) ** 0.748),
    (u, v) => {
      const a = TAU * u + 0.128 * sin(v * 4.7 + seed);
      const strand = 0.092 * sin(a * 5) + 0.048 * sin(a * 9 + seed) + 0.071 * cos(2 * a + v * 1.3);
      return tint(c, 0.632 + 0.394 * sin(PI * v) + strand + 0.064 * sin(a + 1.1));
    },
    Mat.Hair,
    round,
    axis,
    n,
    s.detail === 2 ? 4 : 2,
    0.062,
  );
}

/** One continuous volume from the temples to the nape. Bend the ridges
 * into the part, then turn the hairline back into the forehead. */
function crown(s: Sculpt, h: Cut) {
  const { hair, style, hood } = h;
  const tied = style === HairId.Bun || style === HairId.Tied || style === HairId.TwinTails;
  const spike = style === HairId.Spiked;
  const offset = style === HairId.Windswept ? -0.011 : style === HairId.SweptFringe ? -0.012 : 0.006;
  const top = hood ? 0.15 : spike ? 0.164 : tied ? 0.149 : 0.153;
  const cap = (u: number, v: number, pad = 0): V => {
    const a = TAU * u;
    const c = cos(a),
      b = sin(a);
    const front = max(0, c);
    const line =
      -0.626 +
      0.653 * max(0, 1 - abs(c)) +
      0.963 * front -
      0.355 * front * b * b +
      0.043 * sin(a * 5 + 0.41) -
      0.053 * front ** 28;
    const theta = mix(line, PI * 0.5, v);
    const wave = 0.201 * sin(a * 3 + v * 2);
    const fold = a * (tied ? 14 : 11) + wave + (tied ? 3.2 : -1.7) * v;
    const ripple = 0.0025 * cos(fold) + 0.0011 * sin(fold * 2.0 + 0.7);
    const radius = cos(theta);
    const dx = b * radius * (0.109 + ripple + pad);
    const dz = c * radius * (0.126 + ripple + pad - 0.017 * front ** 3 * (1 - v) ** 6);
    return [
      dx + (hood ? 0.48 : 1) * offset * sin((PI * v) / 2) ** 2,
      0.018 + (top - 0.018 + pad + radius * ripple) * sin(theta),
      -0.011 + dz - 0.007 * sin((PI * v) / 2) ** 2,
    ];
  };
  const n = s.detail === 2 ? 88 : s.detail ? 60 : 36;
  s.patch(
    n,
    s.detail ? 16 : 9,
    (u, v) => cap(u, v),
    (u, v) => {
      const a = TAU * u;
      const stroke = a * (tied ? 14 : 11) + (tied ? 3.2 : -1.7) * v;
      const glint = 0.121 * cos(stroke) + 0.052 * sin(stroke * 2.4);
      return tint(hair, 0.685 + 0.287 * v + glint + 0.066 * sin(a * 33 + v * 7));
    },
    Mat.Hair,
    true,
  );
  s.patch(
    n,
    3,
    (u, v) => {
      const p = cap(u, 0);
      const q: V = [p[0] * 0.667, p[1] + 0.004, p[2] * 0.63];
      return lerp(p, q, v);
    },
    (_u, v) => tint(hair, 0.693 - 0.29 * v),
    Mat.Hair,
    true,
  );
  if (!s.detail || h.long) return;
  for (const d of sides)
    for (let j = 0; j < 7; j++) {
      const u = d * (0.002 + j * 0.029);
      const k = j / 7;
      const path: V[] = [];
      for (let i = 0; i < 5; i++) {
        const v = i / 4;
        path.push(
          cap(
            u + d * 0.046 * (1 - v),
            0.394 - (0.419 + 0.019 * sin(2.6 * j)) * v,
            -0.003 + 0.006 * sin(PI * v),
          ),
        );
      }
      lock(s, path, 0.004 + 0.003 * k, tint(hair, 0.823 + 0.174 * sin(j * 2.1)), [d * k, 0, 1 - k], 0.373, j);
    }
}

/** Side part combed away from the face. The longer side passes across
 * the temple and curls back around the ear. */
function swept(s: Sculpt, h: Cut) {
  const c = h.hair;
  for (const d of sides) {
    const layers = s.detail ? 5 : 3;
    for (let i = 0; i < layers; i++) {
      const k = i / (layers - 1);
      const start = -0.03;
      const x = d === 1 ? 0.059 : 0.086;
      const path: V[] = [
        [start, 0.091 + 0.01 * k, 0.058 - 0.1 * k],
        [start + d * 0.014, 0.122 + 0.009 * k, 0.084 - 0.111 * k],
        [d * x * 0.53, 0.131 + 0.012 * k - 0.02 * (d < 0 ? 1 : 0), 0.072 - 0.108 * k],
        [d * 0.087, 0.102 + 0.032 * k, 0.043 - 0.11 * k],
        [d * 0.099, 0.063 + 0.048 * k, 0.008 - 0.132 * k],
        [d * (0.118 - 0.034 * k), 0.032 + 0.072 * k, -0.084 - 0.118 * k],
        [d * (0.103 - 0.036 * k), 0.012 + 0.087 * k, -0.133 - 0.049 * k],
      ];
      lock(
        s,
        path,
        0.026 + 0.007 * k,
        tint(c, 0.864 + 0.179 * sin(i * 2.43)),
        [d * 0.16, 0.7, 0.67],
        0.629,
        i,
      );
    }
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      const path: V[] = [
        [d * 0.072, 0.038 + 0.04 * k, 0.033 - 0.075 * k],
        [d * 0.099, 0.049 + 0.05 * k, -0.013 - 0.091 * k],
        [d * (0.096 - 0.019 * k), 0.015 + 0.066 * k, -0.094 - 0.072 * k],
        [d * (0.116 - 0.046 * k), -0.057 + 0.095 * k, -0.119 - 0.071 * k],
      ];
      lock(s, path, 0.022, tint(c, 0.893 + i * 0.061), [d, 0, 0], 0.533, 7 + i);
    }
  }
  const front: V[] = [
    [-0.043, 0.081, 0.063],
    [-0.023, 0.106, 0.093],
    [0.024, 0.092, 0.104],
    [0.062, 0.059, 0.076],
    [0.073, 0.033, 0.071],
  ];
  if (!h.goggles) {
    lock(s, front, 0.025, tint(c, 1.08), [0, 0, 1], 0.47, 17);
    lock(s, [front[0], [-0.018, 0.089, 0.099], [0.021, 0.069, 0.099], [0.037, 0.044, 0.088]], 0.008, c);
  }
}

function spikes(s: Sculpt, h: Cut) {
  for (let i = -4; i <= 4; i++) {
    const k = i / 4;
    const d = abs(k);
    const lift = 0.014 * cos(i * 2.7) + 0.006 * k;
    const y = 0.16 - 0.069 * d ** 1.6;
    const path: V[] = [
      [0.061 * k, 0.084 - 0.019 * d, 0.041 - 0.026 * d],
      [0.079 * k + 0.013, y - 0.046, 0.081 - 0.022 * d],
      [0.091 * k + 0.021, y - 0.012 + lift * 0.52, 0.066 - 0.014 * d],
      [0.101 * k + 0.007, y + 0.014 + lift, -0.003],
      [0.12 * k - 0.016, y + 0.006 + lift, -0.076],
      [0.132 * k - 0.026, y + 0.023 + 0.027 * sin(i * 4.2), -0.147 - 0.019 * cos(i)],
    ];
    lock(
      s,
      path,
      0.023 + 0.004 * cos(i * 1.76),
      tint(h.hair, 0.939 + 0.127 * sin(1.7 * i)),
      [k, 1 - d, 0.126],
      0.674,
      i,
    );
    if (!s.detail) continue;
    const start = curve(path, 0.332);
    const tip = sum(path[5], [k * 0.014, -0.019, -0.021]);
    lock(
      s,
      [start, sum(path[3], [k * 0.016, 0.012, 0]), sum(path[4], [k * 0.012, 0.012, 0]), tip],
      0.007,
      h.hair,
      [0, 1, 0],
    );
  }
  for (const d of sides)
    for (let i = 0; i < 4; i++) {
      const q = 0.023 * i;
      lock(
        s,
        [
          [d * 0.069, 0.061 - q * 0.67, 0.025 - q],
          [d * 0.097, 0.076 - q, -0.02 - q * 0.58],
          [d * (0.097 + 0.006 * sin(i * 3.1)), 0.084 - q, -0.08 - q * 0.35],
          [d * (0.096 - q * 0.39), 0.094 - q * 1.47, -0.177 + 0.012 * cos(i * 4) + q * 0.31],
        ],
        0.022,
        h.hair,
        [d, 0, 0],
        0.571,
        i,
      );
    }
}

/** Face-framing pieces follow a different path inside a hood or a
 * headband. Keep the centre of the face and both eye lines visible. */
function temples(s: Sculpt, h: Cut) {
  const c = h.hair;
  const bun = h.style === HairId.Bun;
  const hood = h.hood;
  const short = !h.long && !hood && !bun;
  for (const d of sides) {
    const count = short ? 2 : 3;
    for (let i = 0; i < count; i++) {
      const v = i / (count - 1);
      const t = 0.024 * v;
      const root: V = [d * (0.012 + 0.016 * v), hood ? 0.101 : 0.108, 0.048 - t * 3];
      const peak: V = [
        d * (0.048 + 0.014 * v),
        hood ? 0.11 : short ? 0.106 : 0.135,
        (short ? 0.061 : 0.078) - t * 3.1,
      ];
      const corner: V = [d * (0.079 + 0.013 * v), short ? 0.073 : 0.081, (short ? 0.058 : 0.074) - t * 1.83];
      const side: V = [d * (0.086 + 0.012 * v), 0.029, 0.051 - t * 0.76];
      const jaw: V = [d * (0.083 + 0.017 * v), -0.033, 0.062 - t];
      const path: V[] = [root, peak, corner, side, jaw];
      if (bun) {
        peak[2] -= 0.057;
        corner[2] -= 0.044;
        side[1] = 0.017;
        side[2] += 0.009;
        jaw[0] = d * (0.069 + 0.01 * v);
        jaw[2] += 0.029;
        path.push([d * (0.086 + 0.009 * v), -0.071, 0.077], [d * 0.063, -0.113 + 0.061 * v, 0.066]);
      } else if (hood) {
        peak[1] -= 0.012;
        jaw[2] = 0.083 - t;
        path.push(
          [d * (0.093 - 0.014 * v), -0.086, 0.088 - t],
          [d * 0.092, -0.136 + 0.06 * v, 0.104 - t * 2],
        );
      } else {
        side[0] = d * 0.093;
        jaw[1] += 0.024 + v * 0.028;
        jaw[2] -= 0.018;
      }
      const width = bun ? 0.008 : hood ? 0.011 : 0.013;
      lock(s, path, width * (1 - 0.33 * v), tint(c, 1.08 - 0.173 * v), [d * 0.57, 0.28, 0.763], 0.57, i + 2);
      if (s.detail > 1 && i === 0) {
        const edge = path.map((p, j) => sum(p, [d * width * 0.45, 0.004, 0.005 + 0.005 * sin(j * 1.61)]));
        lock(s, edge, width * 0.294, tint(c, 1.17), [d, 0, 1], 0.514, i + 5);
      }
    }
  }
}

// The front lock grows from an off-centre part and splits below the
// ear. One side falls forward and the other is tucked behind the ear.
function waves(s: Sculpt, h: Cut, fitted: boolean) {
  const n = s.detail ? 5 : 3;
  for (const d of sides) {
    const swept = d > 0;
    // Layer short, fine sweeps across the part before the long lengths.
    for (let i = 0; i < 3; i++) {
      const v = i / 3;
      const path: V[] = [
        [-0.022, 0.11, 0.044],
        [-0.021 + d * 0.017, 0.112 - 0.017 * v, 0.088 - 0.013 * v],
        [d * (swept ? 0.03 : 0.067), 0.108 - 0.023 * v, 0.087 - 0.009 * v],
        [d * 0.071, 0.084 - 0.025 * v, 0.084 - 0.023 * v],
        [d * 0.087, 0.058 - 0.023 * v, 0.056 - 0.011 * v],
      ];
      lock(s, path, 0.013 - v * 0.007, tint(h.hair, 0.877 + 0.117 * cos(i * 2.7)), [0, 0.25, 1], 0.48, i + 1);
    }
    for (let i = 0; i < n; i++) {
      const v = i / (n - 1);
      const k = sin(i * 4.12);
      const t = 0.024 * v;
      const path: V[] = [
        [-0.032, 0.101, 0.051 - 0.041 * v],
        [-0.022 + d * 0.016, 0.133 + 0.011 * v, 0.077 - 0.072 * v],
        [d * 0.042, 0.119 + 0.022 * v, 0.088 - 0.051 * v],
        [d * 0.081, 0.081 + 0.032 * v, 0.077 - 0.036 * v],
        [d * (0.092 + t), 0.032 + 0.021 * v, 0.049 - 0.039 * v],
      ];
      if (swept) {
        path.push(
          [0.104 + t, 0.022, -0.053 - 0.025 * v],
          [0.091 + t, -0.061, -0.082 - 0.03 * v],
          [0.132 + 0.021 * k, -0.145, -0.142 - 0.046 * v],
          [0.123 + 0.022 * k, -0.266 + 0.065 * v, -0.214 - 0.033 * v],
        );
      } else {
        path[2] = [-0.077, 0.118 + 0.021 * v, 0.07 - 0.061 * v];
        path[3] = [-0.094 - 0.023 * v, 0.069, 0.079 - 0.048 * v];
        path[4] = [-0.088 - 0.028 * v, 0.009, 0.084 - 0.04 * v];
        // Loose collars sit closer to the throat than a hero’s gorget.
        const length = h.style === HairId.Long ? 0.31 : 0.244;
        const inset = fitted ? 0.089 : 0;
        path.push(
          [-0.106 - t, -0.066, 0.091 - 0.019 * v],
          [-0.128 - 0.029 * v, -0.106, 0.153 - 0.025 * v - inset * 0.58],
          [-0.105 - 0.055 * v, -0.178, 0.19 - 0.021 * v - inset * 0.76],
          [-0.078 - 0.064 * v, -length + 0.042 + 0.026 * k, 0.218 - 0.012 * v - inset],
          [-0.098 - 0.033 * v, -length + 0.041 * k, 0.211 - inset],
        );
      }
      const c = tint(h.hair, 0.944 + 0.114 * k);
      lock(s, path, 0.024 - 0.008 * v, c, [d * 0.216, 0.42, 0.934], 0.596, i);
      if (s.detail > 1 && i < 3) {
        const edge = path.map((p, j) => sum(p, [0.009 * d * sin(j * 1.73), 0.005, 0.008 + 0.002 * k]));
        lock(s, edge, 0.005, tint(c, 1.116), [d * 0.4, 0.3, 1], 0.53, i + 13);
      }
    }
  }
  lock(
    s,
    [
      [0.047, 0.093, 0.039],
      [0.07, 0.069, 0.053],
      [0.091, 0.037, 0.069],
      [0.076, -0.02, 0.068],
      [0.082, -0.068, 0.073],
      [0.094, -0.086, 0.054],
    ],
    0.0084,
    h.hair,
  );
}

function curtain(s: Sculpt, h: Cut) {
  const c = h.hair;
  const length = h.style === HairId.Long ? 0.327 : 0.187;
  const n = s.detail ? 15 : 9;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const a = PI * (u - 0.5);
    const d = sin(a),
      z = cos(a);
    const k = sin(i * 2.519);
    const path: V[] = [
      [d * 0.052, 0.104, -0.046 * z],
      [d * 0.091, 0.118, -0.091 * z],
      [d * 0.107, 0.072, -0.031 - 0.111 * z],
      [d * 0.113, 0.003, -0.079 - 0.084 * z],
      [d * 0.108, -0.072, -0.11 - 0.053 * z],
      [d * 0.117, -0.148, -0.14 - 0.043 * z],
      [d * 0.154 + 0.018 * k, -length + 0.009 + 0.053 * d * d, -0.217 - 0.06 * z],
      [d * 0.148 - 0.014 * k, -length - 0.053 + 0.037 * k + 0.074 * d * d, -0.229 - 0.067 * z],
    ];
    lock(s, path, 0.031 + 0.009 * cos(i * 2.89), tint(c, 0.904 + 0.137 * k), [d, 0, -z], 0.573, i);
  }
}

function bundled(s: Sculpt, h: Cut) {
  const twin = h.style === HairId.TwinTails;
  const tied = h.style === HairId.Tied;
  for (const d of twin ? sides : [0]) {
    const x = d * 0.102,
      y = tied ? 0.055 : twin ? 0.083 : 0.115,
      z = twin ? -0.076 : -0.106;
    const r = tied ? 0.044 : twin ? 0.051 : 0.066;
    s.group(T(x, y, z, 0, 0.5), () => {
      // Spool the bun into a spiral. Hide the roots and tie under the band.
      s.oval(O, [r, r, r], tint(h.hair, 0.72), Mat.Hair, 16, 10);
      s.hoop([0, -r * 0.687, 0], r * 0.84, 0.008, h.hairpin, Mat.Gilt, 21, 5);
      for (let j = 0; j < 9; j++) {
        const points: V[] = [];
        for (let l = 0; l <= 7; l++) {
          const v = l / 7,
            phi = v * PI;
          const a = (j * TAU) / 9 + v * 2.72;
          const k = r * 1.073 * sin(phi);
          points.push([k * sin(a), -r * cos(phi), k * cos(a)]);
        }
        lock(
          s,
          points,
          r * 0.441,
          tint(h.hair, 0.895 + 0.103 * cos(j * 2.72)),
          [sin((j * TAU) / 9), 0, cos((j * TAU) / 9)],
          0.61,
          j,
        );
      }
    });
    if (!tied && !twin) continue;
    for (let j = -3; j <= 3; j++) {
      const k = j / 3;
      const a: V = [x, y, z];
      lock(
        s,
        [
          a,
          [x + 0.046 * k, y + 0.044, z - 0.065],
          [x + d * 0.049 + 0.043 * k, y - 0.007, z - 0.119],
          [x + d * 0.073 + 0.052 * k, -0.106, z - 0.109],
          [x + d * 0.09 + 0.031 * k, -0.203 + 0.036 * k, z - 0.136],
          [x + d * 0.079 + 0.059 * k, -0.267 + 0.041 * cos(k * 4.83), z - 0.143],
        ],
        0.024,
        tint(h.hair, 0.978 + 0.13 * cos(k * 11)),
        [0, 0, 1],
        0.713,
        j,
      );
    }
  }
}

function fringe(s: Sculpt, h: Cut) {
  if (h.goggles) return;
  if (h.hood && h.style !== HairId.Bangs && h.style !== HairId.SweptFringe) {
    // Preserve each part even with the rest of the hair pinned under a cowl.
    const flip = h.style === HairId.Bun ? -1 : 1;
    const length = h.style === HairId.Long ? 0.038 : h.style === HairId.Tied ? 0.032 : 0.021;
    const spread = h.style === HairId.Spiked ? 0.017 : 0.006;
    for (let i = 0; i < 5; i++) {
      const k = i / 4;
      const p: V[] = [
        [flip * (k - 0.5) * 0.073, 0.096, 0.043],
        [flip * (k - 0.42) * 0.091, 0.093, 0.078],
        [flip * (k - 0.53) * 0.116, 0.061 + 0.014 * k, 0.104 - 0.022 * k],
        [flip * (k - 0.61) * 0.123, 0.061 - length + spread * sin(i * 2.14), 0.094 - 0.013 * abs(k - 0.5)],
      ];
      lock(s, p, 0.014, tint(h.hair, 0.897 + 0.112 * cos(i * 2)), [0, 0, 1], 0.591, i);
    }
    return;
  }
  if (h.style === HairId.Bangs) {
    for (let j = -3; j <= 3; j++) {
      const k = j / 3;
      const end = abs(k) > 0.735 ? 0.017 : 0.041 + 0.011 * sin(j * 2.58);
      const path: V[] = [
        [k * 0.026, 0.099, 0.039],
        [k * 0.049, 0.097, 0.082 - 0.024 * k * k],
        [k * 0.071, 0.068, 0.098 - 0.024 * k * k],
        [k * 0.076 + 0.008, end, 0.093 - 0.041 * k * k],
      ];
      lock(s, path, 0.018, h.hair, [0, 0, 1], 0.39, j);
    }
  } else if (h.style === HairId.SweptFringe) {
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      const end = 0.036 - 0.046 * k;
      const path: V[] = [
        [-0.054, 0.091, 0.063],
        [-0.029, 0.097, 0.091 - k * 0.011],
        [0.021, 0.055 + 0.029 * k, 0.097],
        [0.061 + 0.017 * k, 0.046 + 0.021 * k, 0.083 - k * 0.011],
        [0.076 + 0.019 * k, end, 0.065 - 0.022 * k],
      ];
      lock(s, path, 0.015, tint(h.hair, 0.88 + 0.073 * i), [0, 0, 1], 0.62, 5 + i);
    }
  }
}

export function hairstyle(s: Sculpt, a: Appearance, id: number, fitted: boolean) {
  const style = a.hair;
  const hood = id === ClassId.Huntress || id === ClassId.Reaper;
  const h: Cut = {
    hair: color(a.hairColor),
    style,
    hood,
    goggles: id === ClassId.Engineer,
    long: style === HairId.Long || style === HairId.Bangs || style === HairId.SweptFringe,
    hairpin: color(a.trim),
  };
  crown(s, h);
  if (h.long && !hood) waves(s, h, fitted);
  else if (hood || style !== HairId.Spiked) temples(s, h);
  fringe(s, h);
  if (hood) return;
  if (h.long) curtain(s, h);
  if (style === HairId.Spiked) spikes(s, h);
  if (style === HairId.Windswept) swept(s, h);
  if (style === HairId.Tied || style === HairId.Bun || style === HairId.TwinTails) bundled(s, h);
}
