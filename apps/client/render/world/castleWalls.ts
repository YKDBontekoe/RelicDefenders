import { opening } from '../../../../packages/content/frontier/passages';
import { crownRelief, moonRelief } from './castlePrizes';
import { gateLeaves } from './castleHinges';
import { drawbridge } from './castleBridge';
import { parts, towerCap } from '../../../../packages/content/frontier/rules';
import { type Sculpt, type V, Mat, T, PI, sides, TAU, sin, cos, tint } from '../core/sculpt';
import { banner } from './landscape';
import { lantern } from './ambient';

export type Module = keyof typeof parts;
const stone = 0x9ca4b1,
  slate = 0x667488,
  blocks = 0x8491a8,
  ivory = 0xded5bf;
const beams = 0x714029,
  oak = 0xb06d3e,
  brass = 0xe6b66c,
  iron = 0x3f4356;
export const liveries = [0x235c98, 0x327164, 0x982e43, 0x653d8f];

function courses(s: Sculpt, w: number, h: number, d: number, trim: number) {
  const seam = Math.min(0.13, h * 0.17);
  s.box([0, h * 0.5, 0], [w, h, d], blocks, Mat.Masonry, 0.038);
  if (!s.detail) return;
  s.box([0, seam, -0.001], [w, seam * 2, d + 0.078], slate, Mat.Stone, 0.035);
  s.box([0, h - seam * 0.55, 0], [w, seam * 1.1, d + 0.11], ivory, Mat.Stone, 0.04);
  for (const side of sides) {
    for (let i = 0; i < Math.floor(h / 0.53); i++) {
      const end = i % 2 ? 0.34 : 0.53;
      s.box(
        [(side * (w - end)) / 2, 0.265 + 0.53 * i, 0],
        [end, 0.516, d + 0.038],
        i % 2 ? stone : ivory,
        Mat.Stone,
        0.017,
      );
    }
    if (h > 1.5)
      s.box([side * (w / 2 - 0.22), h * 0.32, 0], [0.153, 0.106, d + 0.113], trim, Mat.Brass, 0.02);
  }
}
function crenels(s: Sculpt, w: number, d: number, h: number, trim: number) {
  const n = Math.max(2, Math.round(w));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w;
    s.box([x, h - 0.26, 0], [(w / n) * 0.62, 0.52, d], stone, Mat.Stone, 0.041);
    if (s.detail) s.box([x, h - 0.045, 0], [(w / n) * 0.68, 0.09, d + 0.052], trim, Mat.Stone, 0.015);
  }
}
/** Two lengths of weathered timber meet at midspan. Recess them from both
 * faces so the openings remain visible without a drop under a boot or gun. */
function wallWalk(s: Sculpt, w: number, h: number, d: number, battered = false) {
  for (const sign of sides) {
    const color = sign < 0 ? 0x645e57 : 0x6a6259;
    s.box([sign * w * 0.25, h - 0.06, 0], [w / 2, 0.12, d - 0.2], color, Mat.DeckX);
    if (battered)
      s.rod([sign * w * 0.29, h * 0.51, 0], [sign * w * 0.075, h - 0.1, 0], 0.09, beams, Mat.Wood, 0.09, 4);
  }
}
function chipped(s: Sculpt, w: number, h: number, d: number) {
  const n = Math.max(2, Math.round(w * 1.6));
  const base = h * 0.52;
  courses(s, w, base, d, slate);
  wallWalk(s, w, h, d, true);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) * w) / n - w * 0.5;
    const high = Math.min(1, 0.272 + Math.abs(x / w) * 1.44 + 0.07 * sin(i * 14));
    const span = (h - base - 0.12) * high;
    s.group(T(x, base, 0, 0, 0, 0.052 * sin(i * 14)), () => {
      s.box([0, span / 2, 0], [w / n - 0.023, span, d], i % 2 ? stone : blocks, Mat.Masonry, 0.031);
      s.box([0, span, 0], [w / n - 0.024, 0.124, d + 0.037], slate, Mat.Stone, 0.02);
    });
  }
  for (let i = 0; i < 5; i++) {
    const x = w * 0.351 * cos(i * 2.7),
      z = d / 2 + 0.198 + 0.127 * sin(i);
    s.group(T(x, 0.096, z, i * 0.779, 0.11 * i, 0.212 * i), () =>
      s.box([0, 0, 0], [0.386, 0.276, 0.296], stone, Mat.Stone, 0.042),
    );
  }
}
function curtain(s: Sculpt, k: Module, dye: number, trim: number, broken: boolean, covered: boolean) {
  const { w, d, h } = parts[k];
  if (broken && h > 1.18) return chipped(s, w, h, d);
  const teeth = k === 'battlement' || k === 'crown' || (!covered && (k === 'wall' || k === 'reinforced'));
  const base = h - (teeth ? 0.5 : 0);
  courses(s, w, base, d, trim);
  if (teeth) {
    crenels(s, w, d, h - 0.01, k === 'crown' ? brass : ivory);
    wallWalk(s, w, h, d);
  }
  if (k === 'crown') crownRelief(s, dye);
  if (k === 'reinforced' || k === 'walk')
    for (const side of sides) {
      s.box([side * w * 0.3, h * 0.48, 0], [0.18, h * 0.96, d + 0.26], iron, Mat.Metal, 0.048);
      for (const y of [0.34, h - 0.74]) s.box([side * w * 0.3, y, 0], [0.27, 0.19, d + 0.3], trim, Mat.Brass);
    }
  if (h > 2 && s.detail)
    for (const dir of sides) {
      s.group(T(0, 0, 0, dir > 0 ? 0 : PI), () => {
        s.box([0, base - 0.41, d / 2 + 0.08], [1.04, 0.13, 0.16], trim, Mat.Brass, 0.032);
        banner(s, [0, base - 0.432, d / 2 + 0.12], 0, dye, 1.52, 0.888, trim);
      });
    }
}
function crosswalk(s: Sculpt, k: Module) {
  const { w, d, h } = parts[k];
  s.box([0, h / 2, 0], [w, h, d], oak, Mat.DeckX, 0.042);
  for (const side of sides) {
    const x = side * (w / 2 - 0.117);
    s.box([x, h * 0.28, 0], [0.24, h * 0.9, d], beams, Mat.Wood, 0.023);
    if (k === 'floor') continue;
    s.box([x, h - 0.024, 0], [0.134, 0.058, d], iron, Mat.Metal);
    if (s.detail)
      for (let i = 0; i < d; i++)
        s.cylinder([x, h + 0.019, i - d / 2 + 0.43], 0.037, 0.035, brass, Mat.Brass, 6);
  }
}
function steps(s: Sculpt, k: Module) {
  const { w, d, h } = parts[k];
  if (k === 'stairs') {
    const n = s.detail ? 18 : 9;
    for (let i = 0; i < n; i++)
      s.box(
        [0, (h * (i + 1)) / n / 2, d * ((i + 0.5) / n - 0.5)],
        [w, (h * (i + 1)) / n, d / n],
        i % 2 ? stone : blocks,
        Mat.Stone,
        0.014,
      );
  } else {
    const a = Math.atan(h / d);
    // Keep the cut faces vertical at both landings, with the top on the grade.
    s.loft(
      [0, 1].map((i): V[] => {
        const y = i * h,
          z = (i - 0.5) * d;
        return [
          [-w / 2, y - 0.18, z],
          [w / 2, y - 0.18, z],
          [w / 2, y, z],
          [-w / 2, y, z],
        ];
      }),
      oak,
      Mat.DeckX,
    );
    s.group(T(0, h / 2 - 0.101, 0, 0, -a), () => {
      if (s.detail)
        for (let i = -5; i <= 5; i++) s.box([0, 0.102, i * 0.57], [w, 0.066, 0.102], beams, Mat.Wood, 0.018);
    });
  }
  for (const side of sides)
    s.rod(
      [side * (w / 2 - 0.1), 0, -d / 2],
      [side * (w / 2 - 0.1), h, d / 2],
      0.125,
      slate,
      Mat.Stone,
      0.125,
      6,
    );
}
export function roof(s: Sculpt, w: number, d: number, h: number, color: number) {
  for (const side of sides) {
    const x = (w / 2) * side;
    s.quad([x, 0, d / 2], [x, 0, -d / 2], [0, h, -d / 2], [0, h, d / 2], color, Mat.Tile, [
      side * 0.73,
      0.73,
      0,
    ]);
    s.tri([-w / 2, 0, (d / 2) * side], [w / 2, 0, (d / 2) * side], [0, h, (d / 2) * side], beams, Mat.Wood, [
      0,
      0,
      side,
    ]);
    if (s.detail)
      for (let i = 0; i < 4; i++)
        s.rod(
          [x * (1 - i / 4), (h * i) / 4, -d / 2],
          [x * (1 - i / 4), (h * i) / 4, d / 2],
          0.057,
          tint(color, 1.19),
          Mat.Stone,
        );
    for (const dir of sides) s.rod([x, 0, (d / 2) * dir], [0, h, (d / 2) * dir], 0.086, ivory, Mat.Wood);
  }
  s.rod([0, h, -d / 2], [0, h, d / 2], 0.096, brass, Mat.Brass);
}
function passage(s: Sculpt, k: Module, dye: number, trim: number, open: boolean) {
  const { w, d, h } = parts[k];
  const { pillar, span, lintel: pass } = opening(w, h);
  for (const side of sides) {
    s.group(T((side * (w - pillar)) / 2, 0, 0), () => courses(s, pillar, h, d, trim));
    if (k === 'gatehouse')
      s.group(T((side * (w - pillar)) / 2, 0, 0), () => {
        for (const dir of sides) {
          s.group(T(0, 0, (dir * (d - 0.41)) / 2), () => crenels(s, pillar, 0.41, h + 0.5, ivory));
          if (s.detail) banner(s, [0, h - 0.48, dir * (d / 2 + 0.169)], dir > 0 ? 0 : PI, dye, 2.1, 1, trim);
        }
      });
    if (s.detail)
      for (const dir of sides) {
        const x = side * (w / 2 - pillar * 0.5),
          z = dir * (d / 2 + 0.16);
        lantern(s, [x, pass - 0.35, z], k === 'moon' ? 0x71e6ff : 0xffc767, 1.13);
        s.rod(
          [side * (w / 2 - pillar), pass - 0.26, z * 0.76],
          [side * 0.88, pass, z * 0.76],
          0.18,
          ivory,
          Mat.Stone,
          0.132,
        );
      }
  }
  s.box([0, (h + pass) / 2, 0], [w - 2 * pillar, h - pass, d], blocks, Mat.Masonry, 0.028);
  s.box([0, h - 0.09, 0], [w, 0.18, d + 0.13], ivory, Mat.Stone, 0.037);
  if (k === 'moon') moonRelief(s, dye);
  if (k === 'gatehouse') gateLeaves(s);
  if (k === 'gate' && !open) timberDoor(s, span, pass);
  if (s.detail)
    for (const side of sides) {
      s.crystal(
        [0, pass + (k === 'moon' ? 0.36 : 0.28), side * (d / 2 + (k === 'moon' ? 0.092 : 0))],
        k === 'moon' ? 0.103 : 0.212,
        k === 'moon' ? 0.344 : 0.513,
        k === 'moon' ? 0x9adfff : trim,
        k === 'moon' ? Mat.Crystal : Mat.Brass,
      );
    }
}
export function timberDoor(s: Sculpt, w: number, h: number) {
  s.box([0, h / 2, 0], [w, h, 0.179], oak, Mat.Wood, 0.028);
  for (const dir of sides) {
    s.box([dir * 0.061, h / 2, 0], [0.091, h, 0.217], iron, Mat.Metal);
    s.box([0, h / 2 + dir * h * 0.317, 0], [w, 0.144, 0.232], iron, Mat.Metal);
    if (s.detail)
      for (const y of [0.18, 0.82]) s.box([dir * w * 0.28, h * y, 0], [0.074, 0.081, 0.25], brass, Mat.Brass);
  }
}
/** Edge snapping centers the end of a wall on the square tower footprint.
 * Bond each face to the tapered shaft, even in the coarse placement mesh. */
function towerPiers(s: Sculpt, w: number, h: number, trim: number) {
  const width = towerCap.pierWidth;
  const depth = w * 0.22;
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    const r = (w - depth) / 2;
    s.group(T(r * sin(a), 0, r * cos(a), a), () => {
      s.box([0, h / 2, 0], [width, h, depth], blocks, Mat.Masonry, 0.048);
      if (!s.detail) return;
      s.box([0, 0.226, -0.02], [width + 0.22, 0.452, depth], slate, Mat.Stone, 0.04);
      for (let y = parts.wall.h; y < h + 0.01; y += parts.wall.h) {
        s.box([0, y - 0.49, -0.018], [width + 0.166, 0.196, depth], ivory, Mat.Stone, 0.032);
        s.box([0, y - 0.62, -0.038], [width + 0.092, 0.076, depth], trim, Mat.Stone, 0.012);
      }
    });
  }
}
function watch(s: Sculpt, k: Module, dye: number, trim: number, broken: boolean) {
  const { w, h } = parts[k];
  const r = w * towerCap.radiusRatio;
  s.lathe(
    [0, 0, 0],
    [
      [-0.16, r],
      [0.66, r],
      [0.96, r * 0.83],
      [h - 0.96, r * 0.79],
      [h - 0.46, r],
      [h, r],
    ],
    stone,
    Mat.Masonry,
    towerCap.sides,
  );
  for (const y of [0.31, h / 2, h - 0.48, h - 0.094])
    s.cylinder([0, y, 0], y === h / 2 ? r * 0.85 : r + 0.044, 0.148, slate, Mat.Stone, 12);
  towerPiers(s, w, h, trim);
  const crown = Math.min(r, w / 2 - 0.19);
  for (let i = 0; i < 12; i++) {
    if (broken && (i % 4 === 0 || i === 5 || i === 6)) continue;
    const a = (i / 12) * TAU;
    s.group(T(crown * sin(a), h, crown * cos(a), a), () => {
      s.box([0, -0.036, 0], [0.61, 0.78, 0.304], ivory, Mat.Stone, 0.027);
      if (!s.detail) return;
      s.box([0, 0.289, 0], [0.661, 0.123, 0.368], trim, Mat.Brass, 0.021);
      if (i % 3 !== 0) s.box([0, -2.262, r * 0.81 - crown], [0.138, 1.021, 0.204], 0xffb956, Mat.Light);
    });
    if (s.detail && i % 3 === 0) {
      const facing = a + PI / 4;
      banner(s, [r * sin(facing), h - 0.484, r * cos(facing)], facing, dye, 2.2, 0.741, trim);
    }
  }
}
function podium(s: Sculpt, k: Module, trim: number) {
  const { w, h, d } = parts[k];
  courses(s, w, h, d, trim);
  if (s.detail)
    s.box(
      [0, h - 0.041, 0],
      [w, 0.084, d],
      k === 'deck' ? oak : ivory,
      k === 'deck' ? Mat.DeckX : Mat.Masonry,
      0.018,
    );
}
export function masonry(
  s: Sculpt,
  k: Module,
  dye: number,
  level: number,
  open: boolean,
  broken = false,
  covered = false,
) {
  const { w, h, d } = parts[k],
    trim = level > 2 ? brass : ivory;
  switch (k) {
    case 'gate':
    case 'arch':
    case 'moon':
    case 'gatehouse':
    case 'corridor':
      return passage(s, k, dye, trim, open);
    case 'stairs':
    case 'ramp':
      return steps(s, k);
    case 'drawbridge':
      return drawbridge(s, dye);
    case 'floor':
    case 'bridge':
    case 'balcony':
      return crosswalk(s, k);
    case 'pillar':
      s.lathe(
        [0, 0, 0],
        [
          [0, 0.35],
          [0.31, 0.35],
          [0.4, 0.25],
          [h - 0.4, 0.25],
          [h - 0.23, 0.35],
          [h, 0.35],
        ],
        stone,
        Mat.Stone,
        8,
      );
      return;
    case 'watch':
    case 'bastion':
      return watch(s, k, dye, trim, broken);
    case 'roof':
      s.box([0, 0.09, 0], [w, 0.18, d], blocks, Mat.Masonry, 0.012);
      return s.group(T(0, 0.18, 0, PI / 2), () => roof(s, d, w, h - 0.18, dye));
    case 'platform':
    case 'deck':
    case 'foundation':
      return podium(s, k, trim);
    case 'barricade':
      for (let i = 0; i < 8; i++)
        s.rod([-1.31 + i * 0.375, 0, -0.31], [-1.31 + i * 0.375, 1.2, 0.31], 0.17, beams, Mat.Wood, 0.027);
      s.box([0, 0.47, 0], [w, 0.164, 0.22], iron, Mat.Metal);
      return;
    default:
      curtain(s, k, dye, trim, broken, covered);
  }
}
