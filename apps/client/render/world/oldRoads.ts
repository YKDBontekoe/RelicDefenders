import type { LandmarkPart } from '../../../../packages/content/frontier/locations';
import { type Sculpt, Mat, T, PI, sides, TAU, sin, cos, O, tint } from '../core/sculpt';
import type { Region } from './regions';
import { banner, boulder } from './landscape';
import { lantern } from './ambient';

const blood = 0x9b3632,
  wood = 0x684232,
  bone = 0xf3d7a4,
  iron = 0x383748;
function tent(s: Sculpt, r: Region) {
  s.box([0, -0.243, 0], [4.32, 0.81, 3.54], wood, Mat.DeckX, 0.06);
  for (const d of sides) {
    const x = d * 2.15;
    s.quad(
      [x, 0, -1.7],
      [x, 0, 1.7],
      [0, 2.77, 1.7],
      [0, 2.77, -1.7],
      blood,
      Mat.Cloth,
      [d * 0.71, 0.71, 0],
      r.trim,
    );
    for (const z of [-1.76, 1.76]) s.rod([x, -0.3, z], [0, 2.91, z], 0.086, wood, Mat.Wood);
    for (const z of [-1, 0, 1]) s.rod([x, 0.061, z], [0, 2.83, z], 0.023, bone, Mat.Canvas);
    s.tri([x, 0, -1.73], [x * 0.362, 0, -1.73], [0, 2.798, -1.73], 0xd19c63, Mat.Cloth, [0, 0, -1]);
  }
  s.tri([-2, 0, 1.7], [0, 2.77, 1.7], [2, 0, 1.7], blood, Mat.Cloth);
  s.rod([0, 2.86, -2], [0, 2.86, 2], 0.095, wood, Mat.Wood);
  lantern(s, [0, 2.36, -1.93]);
}
function column(s: Sculpt, r: Region, h: number) {
  s.box([0, -0.052, 0], [1.458, 1.535, 1.458], r.stone, Mat.Masonry, 0.09);
  s.cylinder([0, h / 2, 0], 0.628, h, r.trim, Mat.Stone, 8, 0.515);
  for (const y of [0.83, h - 0.17]) s.box([0, y, 0], [1.286, 0.34, 1.286], r.stone, Mat.Stone, 0.064);
  if (h > 6) {
    banner(s, [0, h - 0.25, -0.65], PI, r.cloth, 3.8, 1.33);
    s.crystal([0, h + 0.813, 0], 0.426, 1.773, r.light);
  } else if (h > 3) s.box([0.6, h + 0.25, 0], [2.5, 0.5, 1.22], r.stone, Mat.Masonry, 0.06);
  boulder(s, [0.81, 0.12, -0.58], 0.733, r.stone, 4);
}
function bastion(s: Sculpt, r: Region, h: number) {
  const stone = tint(r.stone, 0.81);
  s.lathe(
    O,
    [
      [-1.614, 2.745],
      [0.731, 2.5],
      [h - 0.88, 2.22],
      [h - 0.24, 2.617],
      [h, 2.62],
    ],
    stone,
    Mat.Masonry,
    10,
  );
  for (let i = 0; i < 10; i++) {
    const a = (TAU * i) / 10;
    s.group(T(2.14 * sin(a), h, 2.14 * cos(a), a), () => {
      if (i < 5 || i === 7) s.box([0, 0.447, 0], [0.815, 0.934, 0.764], r.stone, Mat.Masonry, 0.044);
      s.box([0, -1.962, 0.121], [0.297, 1.319, 0.227], iron, Mat.Flat);
      if (i === 5) banner(s, [0, 0.731, 0.622], 0, blood, h * 0.461, 1.49);
    });
  }
  s.hoop([0, h - 0.206, 0], 2.587, 0.159, r.trim, Mat.Stone, 10);
  s.hoop([0, 0.637, 0], 2.543, 0.178, r.trim, Mat.Stone, 10);
}
function stockade(s: Sculpt, p: LandmarkPart, r: Region) {
  const w = Math.max(p.w, p.d),
    h = p.h;
  s.box([0, h * 0.433 - 0.5, 0], [w, h * 0.87 + 1, 1.118], r.stone, Mat.Masonry, 0.12);
  const n = Math.floor(w);
  for (let i = 0; i < n; i++) {
    const x = ((i - (n - 1) * 0.5) * w) / n,
      y = 0.273 + 0.227 * cos(i * 8);
    s.box([x, h * 0.87, 0], [w / n - 0.031, y * 1.912 + 0.113, 1.16], r.trim, Mat.Masonry, 0.078);
    if (i % 2 === 0) boulder(s, [x, 0.14, -0.692], 0.562, r.stone, i + 8);
  }
  for (const d of sides)
    s.box([d * (w / 2 - 0.138), h * 0.46, 0], [0.31, h, 1.287], tint(r.stone, 0.764), Mat.Masonry, 0.06);
}
function standard(s: Sculpt, h: number) {
  s.cylinder([0, h * 0.46, 0], 0.178, h * 1.19, wood, Mat.Wood, 8, 0.1);
  s.rod([-1.154, h - 0.107, 0], [1.154, h - 0.107, 0], 0.09, wood, Mat.Wood);
  for (const d of sides) {
    s.rod([d * 0.764, h - 0.11, 0], [d * 1.126, h + 0.393, 0], 0.103, bone, Mat.Stone, 0.016);
    s.rod([d * 0.832, -0.411, 0.437], [d * 0.231, 1.67, 0], 0.111, wood, Mat.Wood);
  }
  banner(s, [0, h - 0.093, -0.126], PI, blood, h * 0.595, 1.69, bone);
  s.oval([0, h + 0.071, 0], [0.39, 0.318, 0.305], bone, Mat.Stone, 9, 7);
  for (const d of sides) s.oval([d * 0.155, h + 0.106, -0.246], [0.073, 0.089, 0.056], iron, Mat.Flat);
}

/** Broken masonry leaves gaps on both sides. Ground attacks can cross the same breaches as heroes. */
export function oldRoadPiece(s: Sculpt, p: LandmarkPart, r: Region) {
  switch (p.form) {
    case 'tent':
      return tent(s, r);
    case 'totem':
      return standard(s, p.h);
    case 'tower':
      return bastion(s, r, p.h);
    case 'wall':
      return stockade(s, p, r);
    case 'column':
      return column(s, r, p.h);
  }
}

export function altar(s: Sculpt, r: Region, boss: boolean, cleared = false) {
  s.cylinder([0, -0.29, 0], 2.08, 0.71, tint(r.stone, 0.8), Mat.Masonry, 12);
  const c = cleared ? 0x5d5064 : boss ? 0xf66b45 : 0xffd977;
  s.ring([0, 0.075, 0], 1.787, 0.086, c, Mat.Rune);
  s.ring([0, 0.078, 0], 1.539, 0.019, c, Mat.Rune);
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    s.group(T(sin(a) * 1.24, 0.084, cos(a) * 1.24, a), () => {
      s.tri([0, 0, -0.434], [-0.124, 0, 0.112], [0.124, 0, 0.112], c, Mat.Rune, [0, 1, 0]);
    });
  }
  if (!boss) {
    s.cylinder([0, 0.312, 0], 0.621, 0.531, r.stone, Mat.Masonry, 9, 0.527);
    s.cylinder([0, 0.682, 0], 0.644, 0.214, r.trim, Mat.Stone, 9);
    s.crystal([0, 1.401, 0], 0.295, 1.015, 0x71d5ed);
  }
}
