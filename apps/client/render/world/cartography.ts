import { type Sculpt, type V, Mat, T, O, PI, TAU, sin, cos, sides } from '../core/sculpt';
import { finds } from '../../../../packages/content/frontier/finds';
import { findColour } from './trailside';

const oak = 0xb36a37,
  walnut = 0x613221,
  gold = 0xf5c376,
  brass = 0xcb853b,
  paper = 0xffe6aa,
  sea = 0x2a97ad;

function instrument(s: Sculpt) {
  s.cylinder([0, 0.034, 0], 0.187, 0.068, walnut, Mat.Wood, 12, 0.162);
  s.cylinder([0, 0.083, 0], 0.144, 0.048, gold, Mat.Brass, 12, 0.085);
  s.rod([0, 0.094, 0], [0, 0.256, 0], 0.05, brass, Mat.Gilt);
  s.group(T(0, 0.438, 0, 0, 0.108, -0.315), () => {
    s.rod([0, -0.337, 0], [0, 0.334, 0], 0.012, brass, Mat.Brass);
    for (const d of sides) s.oval([0, 0.31 * d, 0], [0.03, 0.038, 0.03], gold, Mat.Gilt, 7, 5);
    s.hoop(O, 0.255, 0.016, brass, Mat.Brass, 20);
    for (const pitch of [PI / 2, -0.594])
      s.group(T(0, 0, 0, 0, pitch), () => s.hoop(O, 0.289, 0.016, gold, Mat.Gilt, 22));
    s.oval(O, [0.163, 0.165, 0.161], 0x246ca7, Mat.Crystal, 12, 8);
    s.hoop(O, 0.17, 0.011, gold, Mat.Gilt);
    for (const d of sides) s.hoop([0, 0.086 * d, 0], 0.144, 0.009, gold, Mat.Brass);
    s.crystal([0, 0.215, 0], 0.043, 0.114, 0xa7fbff, Mat.Light);
  });
}

function paperWorld(s: Sculpt, dye: number) {
  s.box([0, 0.014, 0], [1.874, 0.028, 1.222], paper, Mat.Canvas);
  for (const d of sides) {
    const x = d * 0.948;
    s.rod([x, 0.07, -0.63], [x, 0.07, 0.63], 0.069, paper, Mat.Canvas);
    for (const z of sides) s.rod([x, 0.07, z * 0.626], [x, 0.07, z * 0.673], 0.049, oak, Mat.Wood);
  }
  const river = (i: number): V => [-0.19 + 0.129 * sin(i * 0.713) + 0.033 * i, 0.037, i * 0.058];
  for (let i = -9; i <= 9; i++) s.rod(river(i - 1), river(i), 0.019, sea, Mat.Paint, 0.021, 5);
  s.oval([-0.39, 0.039, -0.452], [0.211, 0.009, 0.114], sea, Mat.Paint, 10, 4);
  for (let i = 0; i < 5; i++) {
    const h = 0.202 + 0.14 * sin(i * 0.754),
      x = 0.084 + i * 0.151,
      z = 0.343 + 0.106 * cos(i * 1.41);
    s.cylinder([x, h / 2 + 0.028, z], 0.136, h, 0x697883, Mat.Stone, 5, 0.008);
    s.cylinder([x, h * 0.852 + 0.032, z], 0.054, h * 0.335, 0xfffcf4, Mat.Snow, 5, 0.004);
  }
  for (let i = 0; i < 11; i++) {
    const x = -0.617 + 0.11 * cos(i * 2.35) + 0.051 * sin(i * 0.72),
      z = -0.095 + 0.206 * sin(i * 2.35);
    s.cylinder([x, 0.103, z], 0.058, 0.152 + i * 0.005, i % 2 ? 0x205d45 : 0x589853, Mat.Leaf, 5, 0.003);
  }
  // Rose with a red north tip, opposite the armillary.
  s.group(T(0.591, 0.044, -0.321), () => {
    s.hoop(O, 0.166, 0.008, brass, Mat.Brass, 16, 4);
    for (let i = 0; i < 8; i++)
      s.group(T(0, 0, 0, (i * TAU) / 8), () => {
        s.rod(
          [0, 0.001, 0],
          [0, 0.001, i % 2 === 0 ? 0.194 : 0.109],
          0.032,
          i === 0 ? 0xc44023 : walnut,
          Mat.Paint,
          0.001,
          4,
        );
      });
    s.cylinder([0, 0.024, 0], 0.045, 0.033, gold, Mat.Gilt, 8);
  });
  // Four turrets surround the keep and stand above the blue river.
  s.group(T(0.29, 0.031, -0.018, 0.244), () => {
    s.box([0, 0.104, 0], [0.32, 0.206, 0.28], 0xdeb578, Mat.Masonry, 0.009);
    for (const x of sides)
      for (const z of sides) {
        s.cylinder([x * 0.148, 0.141, z * 0.119], 0.059, 0.282, 0xffecb9, Mat.Masonry, 7);
        s.cylinder([x * 0.148, 0.33, z * 0.119], 0.084, 0.108, dye, Mat.Tile, 7, 0.003);
      }
    s.cylinder([0, 0.286, 0], 0.107, 0.354, 0xffeac1, Mat.Stone, 8);
    s.cylinder([0, 0.53, 0], 0.139, 0.143, dye, Mat.Tile, 8, 0.002);
    s.rod([0, 0.53, 0], [0, 0.721, 0], 0.009, brass, Mat.Brass);
    s.tri([0, 0.72, 0], [0.191, 0.674, -0.042], [0, 0.626, 0], dye, Mat.Banner);
  });
}

export function mapTable(s: Sculpt, dye: number) {
  for (const dx of sides) {
    s.box([dx * 0.961, 0.14, 0], [0.212, 0.139, 1.327], oak, Mat.DeckZ, 0.021);
    for (const dz of sides) {
      const x = dx * 0.961,
        z = dz * 0.585;
      s.lathe(
        [x, 0, z],
        [
          [0, 0.123],
          [0.098, 0.131],
          [0.214, 0.073],
          [0.674, 0.112],
          [0.737, 0.142],
          [0.91, 0.094],
        ],
        walnut,
        Mat.Wood,
        8,
      );
      for (const y of [0.242, 0.674]) s.cylinder([x, y, z], 0.116, 0.061, gold, Mat.Brass, 8);
    }
    s.box([0, 0.838, dx * 0.624], [1.951, 0.211, 0.106], dye, Mat.Paint, 0.014);
    for (const [i] of finds.entries()) {
      const x = (i - 2.5) * 0.298,
        z = dx * 0.689;
      s.rod([x, 0.842, z - 0.021], [x, 0.842, z + 0.021], 0.081, gold, Mat.Gilt, 0.081, 8);
      s.rod([x, 0.842, z - 0.039], [x, 0.842, z + 0.039], 0.05, findColour(i), Mat.Crystal, 0.049, 6);
    }
  }
  s.box([0, 0.303, 0], [1.928, 0.118, 0.139], oak, Mat.DeckX, 0.017);
  s.box([0, 0.964, 0], [2.339, 0.116, 1.572], walnut, Mat.DeckX, 0.019);
  s.box([0, 1.026, 0], [2.36, 0.032, 1.59], gold, Mat.Brass, 0.01);
  s.box([0, 1.068, 0], [2.307, 0.056, 1.552], oak, Mat.DeckX, 0.011);
  s.group(T(0, 1.096, 0), () => paperWorld(s, dye));
  s.group(T(-0.798, 1.126, 0.396, 0, 0, 0, 0.916), () => instrument(s));
}
