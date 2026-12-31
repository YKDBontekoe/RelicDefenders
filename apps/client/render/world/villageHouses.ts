import type { LandmarkPart } from '../../../../packages/content/frontier/locations';
import { type Sculpt, Mat, T, PI, sides, TAU, sin, cos, O, blend, tint } from '../core/sculpt';
import type { Region } from './regions';
import { banner, oak, tuft } from './landscape';
import { roof, timberDoor } from './castleWalls';
import { lantern } from './ambient';
import { furnace } from './machinery';
import { millChannel } from './millrace';
import { leaf, lily } from './gardens';

const wood = 0x663827,
  oakwood = 0xa2693c,
  gold = 0xf5c15d,
  ivory = 0xffe6b6;
function planter(s: Sculpt, x: number, y: number, z: number, c: number, snow: boolean) {
  s.box([x, y, z], [1.32, 0.229, 0.324], c, Mat.DeckX, 0.019);
  s.box([x, y + 0.1, z], [1.397, 0.073, 0.362], oakwood, Mat.Wood, 0.021);
  if (snow) s.box([x, y + 0.137, z], [1.325, 0.118, 0.346], 0xddefff, Mat.Snow, 0.05);
  for (let i = -2; i <= 2; i++) {
    const u = x + i * 0.243;
    const top: [number, number, number] = [u, y + 0.164, z];
    if (snow) {
      s.cylinder([u, y + 0.329, z], 0.148, 0.463 + 0.126 * cos(i * 2.67), 0x346953, Mat.Leaf, 5, 0.017);
      if (s.detail) s.oval([u, y + 0.319, z - 0.066], [0.058, 0.058, 0.058], 0xdb442e, Mat.Paint, 5, 4);
    } else {
      leaf(s, top, [u + 0.203, y + 0.146, z - 0.039], 0.217, 0.129, 0x5c912f);
      leaf(s, top, [u - 0.148, y + 0.051, z - 0.234], 0.114, 0.101, 0x417035);
      if (s.detail) lily(s, top, 0.154, i % 2 ? 0xf79372 : 0xffd741);
    }
  }
}
function windowBox(s: Sculpt, x: number, y: number, z: number, c: number, biome: number) {
  s.box([x, y, z], [1.11, 1.42, 0.176], wood, Mat.Wood, 0.068);
  s.box([x, y, z - 0.084], [0.913, 1.22, 0.095], 0xffc751, Mat.Light, 0.045);
  for (const d of sides) s.box([x + d * 0.624, y, z - 0.076], [0.232, 1.37, 0.104], oakwood, Mat.Wood, 0.021);
  s.box([x, y, z - 0.166], [0.087, 1.272, 0.074], wood, Mat.Wood);
  s.box([x, y + 0.124, z - 0.166], [0.956, 0.081, 0.074], wood, Mat.Wood);
  s.box([x, y - 0.702, z - 0.149], [1.461, 0.099, 0.352], oakwood, Mat.Wood, 0.023);
  planter(s, x, y - 0.533, z - 0.24, c, biome === 2);
  if (!s.detail) return;
  for (const d of sides)
    s.rod([x + d * 0.67, y + 0.379, z - 0.108], [x + d * 0.67, y + 0.756, z - 0.607], 0.039, wood, Mat.Wood);
  s.group(T(x, y + 0.842, z - 0.319, 0, -0.371), () => {
    s.box(O, [1.705, 0.079, 0.777], c, Mat.Tile, 0.023);
    s.box([0, 0, -0.388], [1.743, 0.121, 0.089], biome === 2 ? 0xe7f5ff : ivory, Mat.Wood, 0.019);
  });
}
export function chimney(hall: boolean): [number, number, number] {
  return [(hall ? 8.35 : 5.62) * 0.304, (hall ? 4.95 : 3.26) + 2.902, 1.461];
}
function facade(s: Sculpt, r: Region, c: number, hall: boolean, biome: number) {
  const w = hall ? 8.35 : 5.62,
    d = hall ? 7.36 : 5.62,
    h = hall ? 4.95 : 3.26;
  const plaster = blend(ivory, r.trim, 0.214);
  s.box([0, h * 0.5, 0], [w, h, d], plaster, Mat.Masonry, 0.053);
  s.box([0, 0.164, 0], [w + 0.19, 0.652, d + 0.21], r.stone, Mat.Masonry, 0.038);
  s.group(T(0, h, 0), () => roof(s, w + 0.93, d + 1.36, hall ? 2.54 : 2.08, c));
  for (const side of sides) {
    const x = (w / 2 - 0.064) * side;
    s.box([x, h / 2, 0], [0.318, h, 0.227], wood, Mat.Wood);
    for (const z of [-d / 2, d / 2]) s.box([x, h / 2, z], [0.307, h, 0.296], wood, Mat.Wood);
    for (const y of [0.48, h - 0.102]) s.box([x, y, 0], [0.317, 0.276, d + 0.268], wood, Mat.Wood);
    s.group(T((side * w) / 2, 0, 0, (-side * PI) / 2), () => {
      for (const d of sides) windowBox(s, d * 1.41, 1.76, 0, c, biome);
    });
    s.group(T(0, 0, side * (d / 2 + 0.011), side > 0 ? PI : 0), () => {
      for (const y of [0.476, h - 0.133]) s.box([0, y, 0], [w + 0.116, 0.244, 0.25], wood, Mat.Wood);
      for (const dir of sides) {
        s.box([dir * 1.165, h * 0.5, 0], [0.18, h, 0.293], wood, Mat.Wood);
        windowBox(s, dir * (hall ? 2.58 : 1.961), 1.658, 0, c, biome);
        if (hall) {
          s.rod([dir * 1.2, 3.053, -0.073], [dir * 3.958, 4.783, -0.073], 0.1, wood, Mat.Wood);
          s.rod([dir * 1.2, 4.783, -0.073], [dir * 3.958, 3.053, -0.073], 0.1, wood, Mat.Wood);
        }
      }
      s.group(T(0, 0, -0.139, PI), () => timberDoor(s, 1.92, 2.52));
      s.box([0, 2.716, -0.38], [2.641, 0.166, 0.976], oakwood, Mat.Wood, 0.052);
      lantern(s, [-1.097, 2.29, -0.55]);
      if (hall) {
        s.box([0, 2.923, 0], [w + 0.115, 0.232, 0.262], wood, Mat.Wood);
        banner(s, [0, 4.695, -0.206], PI, c, 1.675, 1.13, gold);
      }
      s.oval([0, h + 0.685, -0.695], [0.443, 0.445, 0.07], 0xffb955, Mat.Light);
      s.group(T(0, h + 0.685, -0.792, 0, PI / 2), () => s.hoop(O, 0.463, 0.074, gold, Mat.Brass));
    });
  }
  const [x, y, z] = chimney(hall);
  s.box([x, h + 1.319, z], [0.723, 2.923, 0.775], r.stone, Mat.Masonry, 0.066);
  s.box([x, y - 0.159, z], [0.885, 0.319, 0.913], r.trim, Mat.Stone, 0.036);
  s.box([x, y, z], [0.593, 0.016, 0.589], 0x2a2630, Mat.Stone);
  if (biome === 2) {
    for (const dir of sides) {
      const eave = (dir * (w + 0.93)) / 2;
      s.box([eave, 0.036 + h, 0], [0.354, 0.147, d + 1.446], 0xeefaff, Mat.Snow, 0.071);
      if (s.detail)
        for (let j = -5; j <= 5; j++)
          s.cylinder(
            [eave, h - 0.154, d * j * 0.1],
            0.009,
            0.563 + 0.207 * sin(j * 7),
            0xa5ccf7,
            Mat.Crystal,
            5,
            0.077,
          );
    }
  }
}
export const stallFloor = 0.2055;
function stable(s: Sculpt, c: number) {
  s.box([0, stallFloor - 0.1255, 0], [4.62, 0.251, 6.53], oakwood, Mat.DeckX, 0.054);
  for (const side of sides) {
    for (const z of [-2.978, 0, 2.978])
      s.box([side * 2.087, 1.34, z], [0.233, 2.73, 0.247], wood, Mat.Wood, 0.042);
    for (const y of [0.52, 1.12, 2.595]) s.box([2.11 * side, y, 0], [0.144, 0.184, 6.255], oakwood, Mat.Wood);
  }
  s.group(T(0, 2.697, 0), () => roof(s, 5.08, 6.954, 1.213, c));
  for (const d of sides) {
    s.box([0, 0.814, 3.014 * d], [4.27, 0.14, 0.132], wood, Mat.Wood);
    lantern(s, [1.923, 2.016, 3.209 * d]);
    s.rod([1.923, 2.303, 3.209 * d], [1.923, 3.008, 3.209 * d], 0.028, gold, Mat.Brass);
    s.group(T(d * 2.171, 1.107, 1.53, (d * PI) / 2), () => {
      s.box([0, -0.33, 0.02], [1.259, 1.177, 0.112], c, Mat.Cloth, 0.032);
      for (const side of sides) s.box([side * 0.494, -0.33, 0.092], [0.088, 1.147, 0.026], ivory, Mat.Cloth);
      s.rod([-0.792, 0.179, 0.062], [0.792, 0.179, 0.062], 0.043, wood, Mat.Wood);
      s.group(T(0, -0.298, 0.108, 0, 0, PI / 4), () => s.box(O, [0.384, 0.384, 0.051], gold, Mat.Brass));
    });
  }
  for (let i = 0; i < 5; i++) {
    const x = 0.393 * sin(i * 1.746);
    s.cylinder([x, i * 0.344 + 0.329, 1.93], 0.984 - i * 0.082, 0.37, 0xf1ba58, Mat.Leaf, 10);
  }
}
function garden(s: Sculpt, c: number) {
  s.box([0, 0.064, 0], [5.16, 0.393, 3.627], wood, Mat.DeckX, 0.073);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.955;
    s.box([x, 0.282, 0], [0.829, 0.246, 3.402], 0x835032, Mat.Ground, 0.047);
    for (let j = 0; j < 7; j++) {
      const z = (j - 3) * 0.463;
      tuft(s, [x, 0.4, z], 0x70a143, 0.51 + j * 0.027, 7 * i + j);
      s.oval([x, 0.661, z], [0.171, 0.184, 0.146], (i + j) % 3 ? 0xffab2e : c, Mat.Leaf, 7, 5);
    }
  }
}
function board(s: Sculpt, c: number) {
  for (const d of sides) s.box([d * 0.945, 1.14, 0], [0.14, 2.28, 0.177], wood, Mat.Wood);
  s.box([0, 1.477, 0], [2.289, 1.329, 0.156], oakwood, Mat.DeckX, 0.05);
  for (let i = 0; i < 3; i++) {
    s.group(T((i - 1) * 0.651, 1.478, -0.093, 0, 0, 0.135 * cos(i * 3)), () => {
      s.box(O, [0.542, 0.876, 0.041], ivory, Mat.Flat, 0.016);
      s.oval([0, 0.257, -0.041], [0.103, 0.103, 0.03], i === 1 ? 0xbe3b25 : c, Mat.Silk);
      for (let j = 0; j < 4; j++)
        s.box(
          [0, 0.076 - j * 0.119, -0.031],
          [0.372 - 0.04 * ((i + j) % 2), 0.031, 0.013],
          0x93654d,
          Mat.Wood,
        );
    });
  }
  s.box([0, 2.257, 0], [2.58, 0.193, 0.631], c, Mat.Tile, 0.038);
  planter(s, 0, 0.117, 0, c, false);
  lantern(s, [-1.113, 1.916, -0.223]);
}
function roundhouse(s: Sculpt, r: Region, c: number, lighthouse: boolean) {
  const base = lighthouse ? r.stone : 0xe6bc87;
  s.lathe(
    O,
    [
      [-0.22, 3.18],
      [0.78, 3],
      [6.396, 2.107],
      [6.584, 2.584],
      [8.334, 2.536],
      [8.648, 2.98],
    ],
    base,
    Mat.Masonry,
    14,
  );
  for (const [y, b] of [
    [0.643, 3.062],
    [3.261, 2.641],
    [6.618, 2.76],
    [8.503, 2.941],
  ])
    s.cylinder([0, y, 0], b, 0.258, wood, Mat.Wood, 14);
  s.cylinder([0, 9.951, 0], 3.44, 2.968, c, Mat.Tile, 14, 0.14);
  s.rod([0, 11.31, 0], [0, 12.79, 0], 0.08, gold, Mat.Brass);
  banner(s, [0, 12.601, 0], PI, c, 1.11, 0.714, gold);
  for (let i = 0; i < 10; i++) {
    const a = (TAU * i) / 10;
    s.group(T(sin(a) * 2.547, 0, cos(a) * 2.547, a), () => {
      s.box(
        [0, 7.545, 0],
        [lighthouse ? 1.374 : 0.595, 1.297, 0.113],
        lighthouse ? 0x89e9ff : 0xffbf55,
        Mat.Light,
        0.04,
      );
      s.box([0.754, 7.527, 0], [0.13, 1.754, 0.159], wood, Mat.Wood);
    });
  }
  s.group(T(0, 0, -2.952, PI), () => timberDoor(s, 1.743, 2.471));
}
/** The silhouette at the west end of the square identifies the village from the approach road. */
export function houseModel(s: Sculpt, p: LandmarkPart, r: Region, c: number, biome: number) {
  s.box(
    [0, -0.777, 0],
    [p.yaw ? p.d : p.w, 1.677, p.yaw ? p.w : p.d],
    tint(r.stone, 0.863),
    Mat.Masonry,
    0.038,
  );
  switch (p.form) {
    case 'cottage':
    case 'hall':
      return facade(s, r, c, p.form === 'hall', biome);
    case 'garden':
      return garden(s, c);
    case 'stable':
      return stable(s, c);
    case 'board':
      return board(s, c);
    case 'windmill':
    case 'lighthouse':
      return roundhouse(s, r, c, p.form === 'lighthouse');
    case 'kiln':
      return s.group(T(0, 0, 0, 0, 0, 0, 1.218), () => furnace(s, r, !!s.detail));
    case 'bower':
      s.cylinder([0, 1.2, 0], 3.091, 2.408, wood, Mat.Wood, 11, 2.57);
      s.cylinder([0, 2.441, 0], 3.572, 0.23, oakwood, Mat.Wood, 12);
      for (const side of sides) lantern(s, [side * 2.304, 2.094, -2.291], 0x9bfdab, 1.93);
      return s.group(T(0, 1, 0), () => oak(s, 15.56, 0x71bc74, 57, !s.detail));
    case 'spire':
      s.lathe(
        O,
        [
          [0, 3.09],
          [1.134, 3.056],
          [7.3, 1.86],
          [8.6, 2.952],
          [9, 2.953],
        ],
        r.stone,
        Mat.Masonry,
        10,
      );
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        s.group(T(2.48 * sin(a), 0, 2.48 * cos(a), a), () => banner(s, [0, 7.64, 0], 0, c, 3.8, 1.29));
      }
      return;
    case 'watermill':
      facade(s, r, c, false, biome);
      millChannel(s);
      break;
  }
}
