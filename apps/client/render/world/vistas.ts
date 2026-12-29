import { RegionId } from '../../../../packages/content/ids';
import type { Stage } from '../core/pipeline';
import type { Region } from './regions';
import { type V, type Sculpt, Mat, T, O, PI, TAU, random, min, sin, cos, tint, sides } from '../core/sculpt';
import { rockSpire, pine, oak } from './landscape';
import { shoals } from './coast';
import { lantern } from './ambient';
import { brass, wood, iron } from '../actors/weapons';

/** One continuous vault from the shaft walls up to the crown. Folded
 * strata, hanging seams and beams frame the playable hoist below. */
function cavern(s: Sculpt, b: number) {
  const rng = random(0xd193c);
  const n = 77;
  const folds = Array.from({ length: n }, () => rng());
  const rings: V[][] = [];
  for (const [scale, y] of [
    [1.87, -20],
    [1.77, 3],
    [1.69, 11],
    [1.48, 14],
    [1.23, 21],
    [0.91, 23],
    [0.58, 29],
    [0.19, 33],
    [0.016, 37],
  ]) {
    const row: V[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      const r = scale * b * (0.981 + 0.086 * folds[i] + 0.024 * cos(a * 9));
      row.push([r * sin(a), y + 3.38 * (rng() - 0.5) + 1.2 * sin(a * 7), r * cos(a)]);
    }
    rings.push(row);
  }
  s.loft(rings, 0x443350, Mat.Distant, false, true, 0x262243);
  s.box([0, -11, 0], [4 * b, 1, 4 * b], 0x143761, Mat.Channel);
  for (let i = 0; i < 46; i++) {
    const a = (TAU * (i + rng() * 0.52)) / 46;
    // Keep the spurs behind the lifts, including at the four corners.
    const r = (b + 17 + 7.92 * rng()) / Math.max(Math.abs(sin(a)), Math.abs(cos(a)));
    const height = 26 + 13 * rng();
    const x = r * sin(a),
      z = r * cos(a);
    const color = tint(0x77536a, 0.65 + 0.5 * rng());
    rockSpire(s, [x, -13, z], 3.7 + 3.33 * rng(), height, color, false, 432 + i);
    if (i % 3 !== 0)
      s.group(T(x, 23, z, a, PI), () => rockSpire(s, O, 4.36, 9 + rng() * 11, color, false, 127 + i));
    s.group(T(x, 0, z, a), () => {
      const z = -2.51;
      const base = 2.18 + 2.52 * rng();
      s.lathe(
        [0, base, z],
        [
          [-17, 4.382],
          [-5, 4.274],
          [0.54, 2.964],
          [0.614, 2.373],
        ],
        0x49394d,
        Mat.Distant,
        8,
      );
      for (let j = 0; j < 3; j++) {
        const h = 2 + 5.733 * rng();
        s.group(T(-1.6 + 1.6 * j, base + h * 0.245, z, 0, 0.29, (rng() - 0.5) * 0.71), () => {
          s.crystal(O, 0.32 + h * 0.081, h, j % 3 ? 0xff804a : 0x5acff1, Mat.Crystal, 5);
          s.crystal([0, h * 0.031, -0.066], h * 0.064, h * 1.013, j % 3 ? 0xf58735 : 0x41c5fa, Mat.Window, 5);
        });
      }
    });
  }
  for (let i = 0; i < 83; i++) {
    const a = TAU * rng(),
      r = b * (0.38 + 0.96 * rng());
    const y = 33 - (8 * r) / b;
    const h = 4 + min(y - 13, 12) * rng();
    s.lathe(
      [r * sin(a), y, r * cos(a)],
      [
        [0, 2.77],
        [-3, 1.725],
        [-h * 0.74, 0.883],
        [-h, 0.03],
      ],
      0x684657,
      Mat.Distant,
      6,
      false,
      true,
      0x2e263c,
    );
  }
  for (let i = 0; i < 48; i++) {
    const a = (TAU * (i + rng())) / 48;
    const radial = (b + 14 + 8.071 * rng()) / Math.max(Math.abs(sin(a)), Math.abs(cos(a)));
    const height = 7 + rng() * 14;
    const x = radial * sin(a),
      z = radial * cos(a);
    s.group(T(x, 23 + rng() * 4, z, a, PI), () => {
      rockSpire(s, O, 2 + rng() * 3, height, 0x413654, false, i + 539);
      if (i % 4 === 0) s.crystal([0, height * 0.68, 0], 0.581, height * 0.872, 0x81d0e7, Mat.Crystal);
    });
  }
  for (let j = 0; j < 4; j++) {
    const z = (j - 1.6) * 12.4,
      y = 17.2 + 0.65 * cos(j * 2.7);
    for (const dir of sides) s.box([0, y, z + dir * 0.84], [b * 2.92, 0.337, 0.324], wood, Mat.Wood);
    for (let i = -6; i <= 6; i++) {
      const x = i * 6.66;
      s.box([x, y + 0.16, z], [0.36, 0.471, 2.537], iron, Mat.Metal);
      if ((j + i) % 2) continue;
      s.rod([x, y + 0.19, z], [x, y + 8.419, z], 0.081, iron, Mat.Metal);
      s.rod([x, y, z], [x, y - 2.161, z], 0.065, iron, Mat.Metal);
      lantern(s, [x, y - 2.294, z], j % 2 ? 0xff9f42 : 0xffba57, 2.61);
    }
  }
}

function sailboat(s: Sculpt, cloth: number) {
  const hull = 0x613a28;
  s.lathe(
    O,
    [
      [-0.223, 2.1, 0.591],
      [0.496, 3.664, 0.982],
      [0.716, 3.977, 1.01],
    ],
    hull,
    Mat.Wood,
    10,
    false,
    true,
    0xa77245,
  );
  s.rod([-0.384, 0.431, 0], [-0.384, 6.566, 0], 0.094, wood, Mat.Wood, 0.041);
  s.rod([-0.408, 1.11, 0], [3.345, 1.11, 0], 0.054, wood, Mat.Wood, 0.039);
  s.tri([-0.245, 1.243, 0], [3.27, 1.243, 0], [-0.245, 6.322, 0], cloth, Mat.Cloth);
  s.tri([-0.54, 1.334, 0], [-0.54, 5.691, 0], [-3.473, 1.334, 0], 0xf3dbba, Mat.Cloth);
  s.tri([-0.385, 6.533, 0], [-2.139, 6.783, 0], [-0.385, 5.951, 0], cloth, Mat.Cloth);
}
function reefs(s: Sculpt, r: Region, b: number) {
  shoals(s);
  const rng = random(0xf0175);
  s.box([0, -1.81, 0], [380, 0.42, 380], 0x138699, Mat.Channel);
  for (let i = 0; i < 15; i++) {
    const a = ((i + 0.23) * TAU) / 15;
    const dist = (i % 2 ? b * 1.631 : b * 2.241) + rng() * 8;
    const h = 5.81 + 15.35 * rng(),
      size = 5 + rng() * 6;
    s.group(T(sin(a) * dist, -4, cos(a) * dist, a), () => {
      const width = 0.659 + rng();
      s.group(T(0, 0, 0, 0, 0, 0, width, 1, 1), () => {
        const n = 19;
        const folds = Array.from({ length: n }, () => rng());
        const layers = [
          [0.01, 1.3],
          [0.316, 1.07],
          [0.473, 1.016],
          [0.631, 0.72],
          [0.736, 0.78],
          [0.91, 0.714],
          [1, 0.68],
        ];
        const rings = layers.map(([y, w]) =>
          folds.map((v, j): V => {
            const k = (j * TAU) / n;
            const radius = w * size * (0.737 + 0.461 * v + 0.142 * rng());
            return [sin(k) * radius, h * (y + 0.057 * rng()), cos(k) * radius];
          }),
        );
        s.loft(rings.slice(0, 6), 0x25546d, Mat.Distant, false, true, 0x987e68);
        s.loft(rings.slice(5), 0x42633d, Mat.Distant, false, true, 0x90bc4e);
        for (let j = 0; j < 9; j++) {
          const side = j % 2 ? 1 : -1;
          const x = side * size * (0.56 + 0.72 * rng());
          const z = (rng() - 0.5) * size * 1.74;
          rockSpire(
            s,
            [x, -0.027, z],
            size * (0.162 + 0.425 * rng()),
            h * (0.367 + 0.7 * rng()),
            j % 3 === 0 ? 0x508061 : 0x56667c,
            false,
            71 * i + j,
          );
        }
      });
      for (const d of sides)
        s.group(T(0.281 * d * size * width, h * 0.928, d * 1.584), () =>
          oak(s, 3.98 + rng() * 4.841, i % 2 ? r.tree : r.leaves, i, true),
        );
      if (i % 3 === 0) {
        // The fall breaks over two projecting shelves and meets the surf.
        const dz = size * 0.72;
        for (let k = 0; k < 8; k++) {
          const x = (k - 3.5) * 0.292,
            y = h + 0.411 * rng();
          const c = k % 3 ? 0x7ad1dd : 0xe9f9ff;
          s.quad(
            [x, y, -dz * 0.656],
            [x + 0.341, y, -dz * 0.656],
            [x + 0.342, y * 0.822, -dz * 1.218],
            [x, y * 0.822, -dz * 1.218],
            c,
            Mat.Channel,
          );
          s.quad(
            [x, y * 0.822, -dz * 1.218],
            [x + 0.342, y * 0.822, -dz * 1.218],
            [x * 1.647 + 0.528, 2, -size * 1.39],
            [x * 1.647, 2, -size * 1.39],
            c,
            Mat.Channel,
          );
        }
      }
    });
    if (i % 2)
      s.group(
        T(sin(a + 0.184) * (b + 14), -1.39, cos(a + 0.184) * (b + 14), a + 0.726, 0, 0, 0.916 + rng() * 0.47),
        () => sailboat(s, i % 3 ? 0xea754a : 0xebad41),
      );
  }
}

function pass(s: Sculpt, b: number) {
  const rng = random(699);
  s.box([0, -84, 0], [431, 0.75, 431], 0x7694b4, Mat.Distant);
  // Most crests are far below the player. Leave wide gaps between the
  // groups with sufficient height to break the skyline of the pass.
  for (let j = 0; j < 56; j++) {
    const a = (TAU * (j + 0.246)) / 56;
    const radius = b + 29 + rng() * 52;
    const summit = sin(3 * a + 0.38) * 16 + cos(7 * a) * 11 - 4;
    const h = 74 + summit + rng() * 9;
    const x = radius * sin(a),
      z = radius * cos(a);
    rockSpire(s, [x, -78, z], 19 + 13 * rng(), h, 0x537eab, true, j + 27);
    rockSpire(s, [x * 0.91, -72, z * 0.91], 13 + 8 * rng(), h * 0.781, 0x7193ab, true, j + 41);
  }
  for (let j = 0; j < 28; j++) {
    const a = (TAU * (j + 0.376)) / 28;
    const radius = b + 13 + rng() * 20;
    const h = 26 + rng() * 28;
    rockSpire(s, [radius * sin(a), -62, radius * cos(a)], 8 + 9 * rng(), h, 0x607a93, true, j + 925);
  }
  for (const d of sides) {
    for (let j = 0; j < 4; j++) {
      const z = 16.23 + j * 4.11,
        x = d * (b + 9 - j * 1.639);
      rockSpire(s, [x, -31, z], 5.818, 35 + rng() * 13, 0x739cbd, true, j);
      // A snowy spur catches each fir. The taller peak bends away from
      // the trunk, so its summit alone cannot serve as the planting bed.
      s.group(T(x - 1.74 * d, -6.8 + 1.54 * sin(j * 2.7), z - 3.3), () => {
        s.lathe(
          O,
          [
            [-54, 6.51, 7.08],
            [-17, 4.14, 3.8, 0.47],
            [-5, 3.16, 2.78, -0.51],
            [-0.44, 2.18, 1.66],
            [0.12, 1.68, 1.31],
          ],
          0x496585,
          Mat.Distant,
          7,
          false,
          true,
          0xd3eafd,
        );
        pine(s, 5.72, 0x195256, true, j, true);
      });
    }
  }
}

function caldera(s: Sculpt, b: number) {
  const rng = random(38);
  s.box([0, -5.447, 0], [280, 0.51, 280], 0xff6922, Mat.Lava);
  for (let j = 0; j < 35; j++) {
    const a = (TAU * (j + 0.231)) / 35;
    const radius = (b + 21.7 + rng() * 18) / Math.max(Math.abs(sin(a)), Math.abs(cos(a)));
    const p: V = [radius * sin(a), -7, radius * cos(a)];
    const h = p[2] > b && p[0] < -16 && p[0] > -76 ? 14 : 26;
    rockSpire(s, p, 8 + rng() * 8, 14 + rng() * h, 0x403046, false, j + 51);
  }
  const h = 44;
  s.group(T(-42, -7, b + 34), () => {
    s.lathe(
      O,
      [
        [0, 32],
        [19, 17.4],
        [h - 3, 10.83],
        [h, 8.51],
      ],
      0x302434,
      Mat.Distant,
      19,
      false,
      true,
      0x783332,
    );
    s.cylinder([0, h, 0], 8.876, 1.237, 0xff9834, Mat.Hot, 19);
    for (let i = 0; i < 19; i++) {
      const a = (i * TAU) / 19;
      s.group(T(0, 0, 0, a), () => {
        const x = (rng() - 0.5) * 5.743;
        const w = 0.193 + rng() * 1.471;
        const lava: V[] = [
          [0, h, 8.561],
          [0, h - 3, 10.899],
          [x, 25, 15.87],
          [-x, 18.91, 17.648],
          [x * 2, 0, 32.184],
        ];
        for (let j = 1; j < lava.length; j++) {
          if (j > 1 && i % 4 === 0) break;
          const [a, y, z] = lava[j - 1],
            [b, v, r] = lava[j];
          const s1 = w * (0.94 - j * 0.147);
          s.quad([a - w, y, z], [a + s1, y, z], [b + s1, v, r], [b - w, v, r], 0xff4723, Mat.Hot);
          s.quad(
            [a - w * 0.19, y, z + 0.13],
            [a + s1 * 0.439, y, z + 0.13],
            [b + s1 * 0.442, v, r + 0.13],
            [b - w * 0.19, v, r + 0.13],
            0xffb640,
            Mat.Window,
          );
        }
        // Dark solidified ribs break up the luminous lip and lower slopes.
        const reach = 0.7 + 6.812 * rng();
        s.lathe(
          [1.511, 0, 0],
          [
            [0, 5.64, 4, 0, 27],
            [24, 3.682, 2.117, x, 14.08],
            [h - 3, 1.47, 1.52, 0, 10.38],
            [h + 0.681 * reach, 0, 0, 0, 7.777],
          ],
          0x251d31,
          Mat.Distant,
          8,
          false,
          true,
          0x522334,
        );
        s.lathe(
          [0, h, 4.421],
          [
            [-0.28, 2.271],
            [1.813, 1.525],
            [reach, 0.041, 0.041, x, 1.862],
          ],
          0xffb847,
          Mat.Fire,
          6,
          false,
          true,
          0xc33614,
        );
      });
    }
  });
}

function eclipse(s: Sculpt, r: Region, b: number, rift: boolean) {
  const rng = random(0x72511);
  const radius = b + 76;
  for (let j = 0; j < 409; j++) {
    const a = TAU * rng(),
      h = (rng() - 0.318) * 1.83;
    const x = radius * sin(a) * cos(h),
      z = radius * cos(a) * cos(h);
    const y = radius * sin(h);
    const size = 0.087 + rng() * 0.18;
    s.group(T(x, y, z, a), () =>
      s.quad([-size, 0, 0], [0, size, 0], [size, 0, 0], [0, -size, 0], j % 3 ? r.light : 0xffdea6, Mat.Light),
    );
  }
  const cx = rift ? 4 : -67;
  const cy = rift ? 41 : 36;
  s.group(T(cx, cy, b + 46, -0.24, 0.18, rift ? -0.417 : 0.353, rift ? 1.132 : 1.22), () => {
    s.oval(O, [14, 14, 14], rift ? 0x502e8e : 0x9ca8ff, Mat.Sky, 48, 32, true, rift ? 0x151433 : 0x6373ae);
    s.group(T(0, 0, 0, 0, PI / 2), () => {
      s.hoop(O, 14.098, 0.626, r.light, Mat.Window, 72, 5);
      s.hoop(O, 15.733, 0.112, rift ? 0xee72ff : 0x80e4ff, Mat.Light, 72, 5);
    });
    for (const u of [18.13, 18.86, 21.32, 22.439])
      s.hoop(
        O,
        u,
        u < 19 ? 0.262 : u < 22 ? 0.677 : 0.114,
        u < 22 ? r.metal : r.light,
        u < 22 ? Mat.Brass : Mat.Window,
        62,
        6,
      );
    s.ring(O, 20.781, 1.303, rift ? 0xc585ff : 0xf9cb72, Mat.Distant, 64);
  });
  for (let i = 0; i < 22; i++) {
    const a = ((i + 0.234) * TAU) / 22,
      dist = b + 23 + rng() * 19;
    const h = -21 + rng() * 12;
    s.group(T(dist * sin(a), h, dist * cos(a), a, -0.32, rng() * 0.491), () => {
      if (rift) rockSpire(s, O, 4 + rng() * 5, 11 + rng() * 17, 0x4e3b72, false, i);
      else {
        const height = 11 + rng() * 26;
        s.cylinder([0, height * 0.5, 0], 2.352, height, r.stone, Mat.Stone, 9, 1.844);
        s.cylinder([0, height, 0], 2.314, 0.664, brass, Mat.Brass, 9);
        s.crystal([0, height + 2.271, 0], 0.718, 3.761, r.light, Mat.Crystal);
      }
    });
  }
}

export const hasVista = (map: number) =>
  (
    [
      RegionId.LanternQuarry,
      RegionId.FrostveilPass,
      RegionId.AshenFoundry,
      RegionId.GalehookIsles,
      RegionId.HollowObservatory,
      RegionId.RiftNexus,
    ] as number[]
  ).includes(map);
export function vistas(stage: Stage, r: Region, map: number, b: number) {
  stage.draw(
    'vista/' + map,
    (s) => {
      switch (map) {
        case RegionId.LanternQuarry:
          return cavern(s, b);
        case RegionId.FrostveilPass:
          return pass(s, b);
        case RegionId.AshenFoundry:
          return caldera(s, b);
        case RegionId.GalehookIsles:
          return reefs(s, r, b);
        case RegionId.HollowObservatory:
        case RegionId.RiftNexus:
          return eclipse(s, r, b, map === RegionId.RiftNexus);
      }
    },
    undefined,
    0xffffff,
    1,
    'backdrop',
    undefined,
    1,
  );
}
