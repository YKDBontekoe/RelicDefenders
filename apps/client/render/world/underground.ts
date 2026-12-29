import type { Layout } from '../../../../packages/content/layout';
import type { Region } from './regions';
import type { Environment, Stage } from '../core/pipeline';
import { arch, lancet } from './gatehouse';
import { lantern } from './ambient';
import { gearFrame, wheel } from './machinery';
import { brass, cog, iron, ink, wood } from '../actors/weapons';
import {
  type V,
  type Sculpt,
  Mat,
  O,
  T,
  TAU,
  PI,
  sin,
  cos,
  sides,
  blend,
  tint,
  random,
} from '../core/sculpt';

const copper = 0xb86737;
const azure = 0x44c9e7;
const amethyst = 0xbc68f6;

function porthole(s: Sculpt, x: number, y: number, r: number, c: number) {
  s.group(T(x, y, 0.04, 0, PI / 2, 0, r), () => {
    s.cylinder(O, 1, 0.158, ink, Mat.Metal, 20);
    s.cylinder([0, 0.097, 0], 0.849, 0.035, c, Mat.Window, 20);
    s.hoop([0, 0.091, 0], 0.892, 0.089, copper, Mat.Brass, 20, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      s.rod([0, 0.127, 0], [0.829 * cos(a), 0.127, 0.829 * sin(a)], 0.023, iron, Mat.Metal, 0.041, 5);
      if (s.detail) s.cylinder([0.877 * cos(a), 0.167, 0.877 * sin(a)], 0.051, 0.063, brass, Mat.Brass, 6);
    }
    s.cylinder([0, 0.143, 0], 0.17, 0.067, brass, Mat.Brass, 10);
  });
}

function pipe(s: Sculpt, a: V, b: V, r: number, c: number) {
  s.rod(a, b, r, c, Mat.Metal, r, 12, true);
  const at = (t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const n = Math.max(2, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 4));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    s.rod(at(t - 0.037 / n), at(t + 0.037 / n), r * 1.178, iron, Mat.Metal, r * 1.178, 12);
    s.rod(at(t - 0.013 / n), at(t + 0.013 / n), r * 1.201, brass, Mat.Brass, r * 1.201, 12);
  }
}

export function cistern(s: Sculpt, scene: Layout, r: Region, cut: boolean) {
  for (const q of scene.solids)
    if (q.indoor === 'wheel') {
      const { x, z, w, d } = q;
      s.box([x, 0.491, z], [w, 0.978, d], r.stone, Mat.Masonry, 0.11);
      s.box([x, 1.012, z], [w, 0.19, d], copper, Mat.Brass, 0.049);
      if (cut) {
        s.box([x, 1.091, z], [w * 0.936, 0.095, d * 0.932], r.roof, Mat.Metal);
        cog(s, [x, 1.29, z], 1.586, brass, 14, 0.291);
        s.cylinder([x, 1.484, z], 0.391, 0.171, azure, Mat.Window);
        for (const dir of sides) {
          const axle = z + dir * 2.153;
          s.rod([x - 1.74, 1.183, axle], [x + 1.74, 1.183, axle], 0.218, copper, Mat.Brass, 0.218, 8);
        }
        continue;
      }
      for (const dir of sides) {
        const offset = x + dir * 1.341;
        for (const orient of sides) {
          s.rod([offset, 1.095, 2.447 * orient], [offset, 4.217, 0.12 * orient], 0.271, iron, Mat.Metal);
          s.box([offset, 1.149, orient * 2.347], [0.935, 0.633, 0.758], brass, Mat.Metal, 0.094);
        }
        s.rod([offset, 4.122, 0], [offset, 7.032, 0], 0.271, copper, Mat.Metal, 0.236);
        s.box([offset, 4.101, 0], [0.547, 0.951, 0.983], r.roof, Mat.Metal, 0.109);
      }
      s.rod([x - w / 2, 4.143, 0], [x + w / 2, 4.143, 0], 0.263, brass, Mat.Brass, 0.264, 12);
      s.box([x, 7.312, 0], [3.824, 0.394, 1.416], iron, Mat.Metal, 0.107);
      s.box([x, 7.489, 0], [3.786, 0.099, 1.366], copper, Mat.Brass);
      pipe(s, [x, 7.481, 0], [x, 10.96, 0], 0.469, copper);
    }
  if (cut) return;
  for (const sign of sides) {
    s.group(T(0, 0, sign * 14.971, sign > 0 ? PI : 0), () => {
      porthole(s, 0, 7.294, 1.612, azure);
      for (const d of sides) {
        // Water flows beneath the two crossing bridges and through
        // grated sluices at either end of each trench.
        s.group(T(d * 7, 0, 0), () => {
          s.box([0, 2.411, 0.031], [4.023, 4.822, 0.092], ink, Mat.Metal);
          s.box([0, 1.426, 0.089], [3.94, 2.792, 0.052], 0x20718f, Mat.Window);
          for (let k = -4; k <= 4; k++)
            s.box([k * 0.443, 2.377, 0.171], [0.147, 4.744, 0.192], iron, Mat.Metal);
          for (const y of [0.746, 2.43, 4.666]) s.box([0, y, 0.176], [4.23, 0.206, 0.184], copper, Mat.Brass);
          for (const side of sides)
            pipe(s, [side * 2.476, 0, 0.163], [side * 2.476, 10, 0.163], 0.262, copper);
          porthole(s, 0, 6.764, 1.292, 0xffa245);
        });
        for (let j = 0; j < 2; j++) {
          const x = (12.61 + j * 3.646) * d;
          porthole(s, x, 5.451, 1.333, j ? 0xff9836 : 0x55dff7);
          s.box([x, 2.467, 0.067], [2.938, 2.21, 0.194], r.roof, Mat.Metal, 0.047);
          for (let k = -2; k <= 2; k++)
            s.box([x + k * 0.511, 2.481, 0.192], [0.223, 1.72, 0.077], 0xff832e, Mat.Window);
        }
      }
    });
    s.group(T(sign * 18.915, 0, 0, (-sign * PI) / 2), () => {
      for (let j = -2; j <= 2; j++) {
        porthole(s, j * 5.76, 6.828, 1.398, j % 2 ? 0x5bddf3 : 0xff9f42);
        s.box([j * 5.76 + 2.886, 4.75, 0], [0.394, 9.5, 0.218], r.trim, Mat.Metal, 0.039);
      }
    });
    for (const z of [-11.6, 0, 11.6]) {
      pipe(s, [sign * 11.713, 7.89, z], [sign * 18.95, 7.89, z], 0.374, copper);
      s.rod([sign * 11.713, 7.89, z], [sign * 11.713, 10.94, z], 0.252, iron, Mat.Metal);
    }
  }
  for (const z of [-11.6, 0, 11.6]) {
    s.box([0, 9.746, z], [37.894, 0.717, 0.615], r.roof, Mat.Metal, 0.091);
    s.box([0, 9.453, z], [37.856, 0.131, 0.703], brass, Mat.Brass);
    for (const d of sides) {
      const x = d * 5.524;
      s.rod([x, 9.478, z], [x, 6.186, z], 0.036, iron, Mat.Metal);
      lantern(s, [x, 5.554, z], 0xffad48, 2.259);
    }
  }
  for (const x of [-2.748, 2.748]) pipe(s, [x, 10.422, -15], [x, 10.422, 15], 0.391, copper);
}

function cascade(s: Sculpt) {
  // Water rides the buckets from the outlet to the wheel's shoulder,
  // then drops straight down into the brass-edged catch basin.
  const path = (u: number, v: number): V => {
    const a = Math.min(1, v / 0.594) * PI * 0.5;
    const r = 2.791 + 0.069 * sin(17.68 * u + 3.849 * v) + 0.023 * sin(37.8 * u - 5.138 * v);
    return [
      -sin(a) * r,
      cos(a) * r - Math.max(0, v - 0.594) * 7.28,
      (u - 0.5) * (0.593 + 0.384 * v + 0.074 * cos(9.61 * v)),
    ];
  };
  s.patch(
    s.detail ? 16 : 6,
    s.detail ? 30 : 14,
    path,
    (u, v) => blend(0x144e7b, 0x71d9ea, 0.278 + 0.191 * sin(18.91 * u) + v * 0.369),
    Mat.Cascade,
  );
  for (const d of sides) {
    const edge = (t: number) => path(d === 1 ? 1 : 0, t);
    s.line(
      Array.from({ length: 18 }, (_, j) => edge(j / 17)),
      0.03,
      0x69c6d6,
      Mat.Cascade,
      4,
    );
    s.box([-1.121, -2.962, d * 0.824], [3.538, 0.139, 0.105], copper, Mat.Brass);
    s.box([-0.383, 2.911, d * 0.389], [1.12, 0.173, 0.147], copper, Mat.Brass);
  }
  s.box([-1.335, -3.001, 0], [3.085, 0.067, 1.561], 0x2698b1, Mat.Water);
  for (let i = 0; i < 13; i++) {
    const t = i * 4.141;
    s.oval(
      [-2.554 + 0.15 * cos(t * 4.873), -2.937 + 0.116 * cos(t), sin(t) * 0.539],
      [0.229, 0.156, 0.198],
      0x65bad5,
      Mat.Cascade,
      6,
      3,
      false,
      0xc3eeec,
    );
  }
}

export function flywheels(stage: Stage, scene: Layout, r: Region, e: Environment, state: number) {
  for (const q of scene.solids)
    if (q.indoor === 'wheel') {
      const yaw = (-Math.sign(q.x) * PI) / 2;
      const turn = e.time * 0.421;
      stage.draw(
        'indoor/flywheel',
        (s) => wheel(s, wood, r.metal, s.detail === 1),
        T(q.x, 4.143, 0, yaw, 0, turn, 0.912),
        0xffffff,
        1,
        'opaque',
        undefined,
        e.low ? 0 : 1,
      );
      stage.draw(
        'indoor/gear',
        (s) => {
          cog(s, O, 1.152, brass, 16, 0.194);
          s.cylinder([0, 0.164, 0], 0.359, 0.12, ink, Mat.Metal, 12);
          s.cylinder([0, 0.247, 0], 0.241, 0.077, azure, Mat.Window, 8);
          for (let k = 0; k < 8; k++)
            s.cylinder(
              [0.788 * cos((k * PI) / 4), 0.117, 0.788 * sin((k * PI) / 4)],
              0.068,
              0.064,
              iron,
              Mat.Metal,
              6,
            );
        },
        gearFrame([q.x + sin(yaw) * 1.824, 4.143, 0], yaw, turn),
      );
      stage.draw(
        'indoor/cascade',
        cascade,
        T(q.x, 4.143, q.z, yaw),
        0xffffff,
        1,
        'backdrop',
        undefined,
        e.low ? 0 : 1,
      );
      if (!e.low)
        for (let i = 0; i < 12; i++) {
          const u = (i * 0.382 + e.time * (1.106 + 0.346 * (i % 3))) % 1;
          const h = 4 * u * (1 - u),
            w = sin(i * 4.18) * u;
          stage.draw(
            'indoor/spray',
            (s) => s.oval(O, [0.041, 0.062, 0.047], 0x96edff, Mat.Cascade, 5, 3),
            T(
              q.x + w * 0.73,
              1.192 + h * (0.337 + 0.28 * cos(i)),
              q.z + sin(yaw) * (2.637 - 0.473 * u),
              0,
              0,
              0,
              0.68 + 0.371 * sin(i * 1.191),
            ),
          );
        }
      stage.light([q.x + sin(yaw) * 4.37, 3.8, 0], 0xff8034, 7.182, 2.178);
    }
  for (const d of sides) {
    stage.light([0, 5.421, d * 7.85], r.light, 9.446, 1.533);
    if (state & 1)
      stage.draw(
        'indoor/charged',
        (s) => {
          for (let k = 0; k < 8; k++) {
            const z = 2.118 * k - 7.743;
            const x = 0.46 * sin(k * 7.1);
            s.rod([x, 0.015, z], [0.46 * sin((k + 1) * 7.1), 0.024, z + 2.118], 0.041, azure, Mat.Light);
          }
        },
        T(d * 7, 0.238, -0.5, 0, 0, 0, 1 + 0.196 * sin(e.time * 4.441), 1, 1),
      );
  }
}

function prism(s: Sculpt, w: number, h: number, seed: number) {
  const rng = random(seed * 74 + 977);
  s.lathe(
    O,
    [
      [0, w],
      [0.281, w],
      [0.501, w * 0.921],
      [0.694, w * 0.834],
    ],
    0x444065,
    Mat.Stone,
    8,
  );
  const sides = s.detail ? 8 : 5;
  s.hoop([0, 0.308, 0], w * 0.989, 0.061, brass, Mat.Brass, sides, 4);
  s.hoop([0, 0.632, 0], w * 0.887, 0.091, brass, Mat.Brass, sides, 4);
  s.hoop([0, 0.479, 0], w * 0.939, 0.018, 0x68cff0, Mat.Light, sides, 3);
  for (let i = 0; i < sides; i++) {
    const a = (TAU * i) / sides;
    s.group(T(0, 0, 0, a), () => {
      s.rod([0, 0.218, w * 0.971], [0, 0.891, w * 0.772], 0.104, brass, Mat.Brass, 0.164, 4);
      s.crystal([0, 0.556, w * 0.959], 0.088, 0.301, azure, Mat.Crystal, 4);
    });
  }
  const radius = w * 0.542;
  s.crystal([0, h * 0.498, 0], radius, h, 0x9660d8, Mat.Crystal, 6);
  // A line of cut runes follows the six upper facets, above the shards.
  if (s.detail && h > 2) {
    for (let i = 0; i < 6; i++) {
      const a = (TAU * (i + 0.5)) / 6;
      const p = (t: number, x: number): V => {
        const d = cos(PI / 6) * radius * (0.86 + (0.14 * (t - 0.288)) / 0.4) + 0.019;
        return [sin(a) * d + cos(a) * x * radius, t * h, cos(a) * d - sin(a) * x * radius];
      };
      for (const sign of [-1, 1]) {
        s.line([p(0.675, sign * 0.488), p(0.608, sign * 0.288), p(0.649, 0)], 0.021, 0xffc692, Mat.Brass, 4);
        s.line([p(0.628, 0), p(0.553, sign * 0.196), p(0.436, 0)], 0.017, 0xc3acfc, Mat.Light, 4);
      }
      s.crystal(p(0.551, 0), 0.079 * radius, 0.084 * h, azure, Mat.Crystal, 4);
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    const size = h * (0.253 + 0.429 * rng());
    const c = i % 4 ? blend(amethyst, 0x4d39a1, rng()) : azure;
    s.group(T(sin(a) * w * 0.571, 0.326, cos(a) * w * 0.571, a, 0.107 + 0.097 * rng()), () => {
      s.crystal([0, size / 2, 0], w * (0.133 + 0.109 * rng()), size, c, Mat.Crystal, 5);
    });
  }
}

function vaultSeal(s: Sculpt, r: Region) {
  for (const k of [1, 0.872])
    s.group(T(0, 0, k === 1 ? 0.032 : 0.084, 0, 0, PI / 4, 2.237 * k), () => {
      s.box(O, [1.887, 1.887, 0.088], k === 1 ? r.metal : r.roof, k === 1 ? Mat.Brass : Mat.Metal);
    });
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    s.group(T(0, 0, 0.192, 0, 0, a), () => {
      const c = i % 3 ? amethyst : 0x7cefff;
      s.tri([-0.251, 0.847, 0], [0.251, 0.847, 0], [0, i % 3 ? 1.417 : 2.101, 0], c, Mat.Window);
      s.box([0, 1.678, 0], [0.061, 0.337, 0.126], r.metal, Mat.Brass);
    });
  }
}

/** A fanlight fills the blind arch above each lintel. Its rays follow the
 * elliptical stonework, with a turquoise star over the crossing routes. */
function fanlight(s: Sculpt, r: Region, central: boolean) {
  const at = (a: number, k: number, z: number): V => [2.875 * k * cos(a), 2.185 * k * sin(a), z];
  const colors = central ? [0x317cc5, 0x68cad9, 0x3458b9] : [0x6034a3, 0xae68ce, 0x4c359f];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (PI * i) / count,
      b = (PI * (i + 1)) / count;
    const c = colors[i % colors.length];
    s.tri([0, 0, 0.036], at(a, 0.59, 0.036), at(b, 0.59, 0.036), c, Mat.Window);
    s.quad(
      at(a, 0.59, 0.036),
      at(a, 1, 0.036),
      at(b, 1, 0.036),
      at(b, 0.59, 0.036),
      colors[(i + 2) % colors.length],
      Mat.Window,
    );
    s.rod(at(a, 0.19, 0.094), at(a, 1, 0.094), 0.031, iron, Mat.Metal, 0.047, 5);
    s.rod(at(a, 0.59, 0.094), at(b, 0.59, 0.094), 0.039, r.metal, Mat.Brass, 0.039, 5);
    if (i % 2 === 0) {
      const m = (a + b) * 0.5;
      s.quad(
        at(m, 0.627, 0.079),
        at(m - 0.069, 0.77, 0.079),
        at(m, 0.969, 0.079),
        at(m + 0.069, 0.77, 0.079),
        0xffcf92,
        Mat.Window,
      );
    }
  }
  s.box([0, 0.007, 0.084], [6.523, 0.194, 0.287], r.roof, Mat.Stone);
  s.box([0, 0.11, 0.134], [6.559, 0.054, 0.21], r.metal, Mat.Brass);
  s.group(T(0, 0.281, 0.196, 0, Math.PI / 2), () => {
    s.cylinder(O, 0.59, 0.16, r.metal, Mat.Brass, 10);
    s.cylinder([0, 0.103, 0], 0.462, 0.138, r.roof, Mat.Metal, 10);
    s.crystal([0, 0.248, 0], 0.295, 0.529, central ? azure : amethyst, Mat.Crystal);
  });
}

// Repeat the cut of the reliquary stones in the coloured glass.
function tracery(s: Sculpt, x: number, y: number, w: number, h: number, color: number) {
  lancet(s, x, y, 0.023, w, h, color, 0.597);
  if (!s.detail) return;
  const p = (t: number, d = 0): V => [x + w * d, y + h * t, 0.124];
  const a = p(0.805),
    b = p(0.616, 0.279),
    c = p(0.327),
    d = p(0.616, -0.279);
  s.quad(a, d, c, b, ink, Mat.Metal);
  s.group(T(0, 0, 0.016), () =>
    s.quad(p(0.753), p(0.616, -0.212), p(0.391), p(0.616, 0.212), blend(color, 0xd4e5ff, 0.39), Mat.Window),
  );
}

export function crypt(s: Sculpt, scene: Layout, r: Region, cut: boolean) {
  for (const q of scene.solids)
    if (q.indoor === 'prism')
      s.group(T(q.x, 0, q.z), () => prism(s, q.w * 0.49, cut ? 1.81 : q.h, q.z + q.x));
  if (cut) return;
  const wall = scene.solids.find((q) => q.indoor === 'arch')!;
  for (const sign of sides) {
    s.group(T(0, 0, wall.z + sign * (wall.d / 2 + 0.057), sign < 0 ? PI : 0), () => {
      for (const x of [-10.241, 0, 10.241]) {
        // Ribs frame each passage from the outside so the underside
        // remains clear for a ceiling defense across the whole arch.
        s.group(T(x, 5.439, 0.106), () => arch(s, 3.152, 2.533, 0.548, 0.279, r.trim));
        s.group(T(x, 5.55, 0.109), () => {
          arch(s, 2.829, 2.171, 0.118, 0.251, r.metal);
          fanlight(s, r, x === 0);
        });
        if (x) for (const d of sides) lancet(s, x + d * 1.39, 8.925, 0.003, 2.064, 4.434, amethyst, 0.545);
      }
      for (const d of sides) {
        const x = d * 5.1;
        s.box([x, 7.35, 0], [2.441, 14.666, 0.381], r.roof, Mat.Stone, 0.087);
        s.box([x, 2.183, 0.203], [1.894, 4.118, 0.042], 0x403576, Mat.Metal);
        for (const y of [0.266, 0.623]) s.box([x, y, 0.258], [2.381, 0.123, 0.192], r.trim, Mat.Stone);
        for (const side of sides) {
          s.rod([x, 0.92, 0.289], [x + side * 0.488, 1.841, 0.29], 0.049, r.metal, Mat.Brass);
          s.rod([x, 2.973, 0.289], [x + side * 0.488, 1.841, 0.29], 0.049, r.metal, Mat.Brass);
        }
        s.crystal([x, 1.868, 0.342], 0.19, 0.836, amethyst, Mat.Crystal);
        for (const sign of sides)
          s.box([x + sign * 1.127, 7.37, 0.222], [0.097, 14.75, 0.144], r.metal, Mat.Brass);
        s.group(T(x, 5.376, 0.269, 0, 0, PI / 4), () => {
          s.box(O, [1.934, 1.934, 0.316], r.metal, Mat.Brass, 0.075);
          s.box([0, 0, 0.217], [1.662, 1.662, 0.198], r.roof, Mat.Metal);
          s.box([0, 0, 0.336], [1.211, 1.211, 0.084], 0x7accde, Mat.Window);
        });
        s.rod([x, 4.323, 0.168], [x, 4.323, 0.559], 0.07, r.metal, Mat.Brass);
        s.rod([x, 4.433, 0.525], [x, 4.01, 0.525], 0.042, iron, Mat.Metal);
        lantern(s, [x, 3.673, 0.525], 0x74f4ff, 2.451);
      }
      s.group(T(0, 10.748, 0.024), () => vaultSeal(s, r));
    });
    s.group(T(0, 0, sign * 20.924, sign > 0 ? PI : 0), () => {
      for (let j = -3; j <= 3; j++) {
        const y = Math.abs(j) === 2 ? 6.183 : 2.183;
        tracery(s, j * 4.594, y, 2.773, 12.729 - y, j % 3 ? 0x7256ce : 0x3eafcc);
      }
    });
    s.group(T(sign * 15.94, 0, 0, (-sign * PI) / 2), () => {
      for (let j = -3; j <= 3; j++) {
        const x = j * 5.722;
        if (!j) continue;
        const y = Math.abs(x * sign - 5.5) < 2 ? 6.317 : 1.482;
        s.box([x - 2.793, 7.257, 0], [0.718, 14.525, 0.383], r.roof, Mat.Masonry);
        for (const side of sides)
          tracery(s, x + side * 1.144, y, 1.797, 12.351 - y, j % 2 ? 0x75439e : 0x28468f);
      }
    });
    for (const z of [-14.746, -8.495, 5.85, 13.227]) {
      s.box([0, 14.523, z], [31.923, 0.754, 0.877], r.roof, Mat.Stone);
      for (let i = 0; i < 6; i++) {
        const h = 1.264 + 1.66 * cos(i * 0.571 + z) ** 2;
        s.crystal(
          [sign * (1.298 + i * 2.241), 14.499 - h / 2, z],
          0.29,
          h,
          tint(amethyst, 0.718),
          Mat.Crystal,
          5,
        );
      }
    }
  }
}

export function geode(stage: Stage, e: Environment) {
  for (const sign of sides) {
    const y = 10.724 + 0.183 * sin(e.time * 1.841);
    stage.draw(
      'indoor/keystone',
      (s) => s.crystal(O, 0.676, 2.491, 0x6dcfee, Mat.Crystal, 6),
      T(0, y, -1.7 + sign * 2.817, e.time * 0.364),
    );
    stage.light([sign * 4.791, 3.828, -5.693], 0x73bcff, 7.421, 1.767);
    stage.light([sign * 5.143, 4.241, 10.311], 0xb661ff, 8.93, 2.567);
  }
  stage.light([0, 6.407, -2.163], 0xaa64f6, 9.242, 1.659);
}
