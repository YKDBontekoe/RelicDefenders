import type { Module } from './castleWalls';
import { parts } from '../../../../packages/content/frontier/rules';
import { type Sculpt, Mat, T, O, TAU, sin, cos, sides } from '../core/sculpt';

const oak = 0xb57a42,
  iron = 0x46516a,
  timber = 0x6d432e,
  gold = 0xe6b767;

/** Full width loading gallery at the actual height of the roof collider. It carries
 * any batteries or extra floors set along the eaves as well as players on foot. */
export function gallery(s: Sculpt, k: Module, dye: number) {
  const { w, d, h } = parts[k];
  const mining = k === 'mine';
  const post = mining ? h - 0.17 : h * 0.321;
  const base = h - 0.17 - post;
  s.box([0, h - 0.084, 0], [w, 0.168, d], oak, Mat.DeckX, 0.037);
  for (const side of sides) {
    const x = (w / 2 - 0.138) * side;
    const z = (d / 2 - 0.138) * side;
    s.box([x, h - 0.234, 0], [0.294, 0.213, d], timber, Mat.Wood, 0.024);
    s.box([0, h - 0.234, z], [w, 0.213, 0.294], timber, Mat.Wood, 0.024);
    s.box([0, h - 0.165, z], [w, 0.129, 0.333], dye, Mat.Tile, 0.021);
    s.box([x, h - 0.165, 0], [0.333, 0.129, d], dye, Mat.Tile, 0.021);
    for (const direction of sides) {
      const u = (w / 2 - 0.184) * direction;
      s.box([u, base + post / 2, z], [0.247, post, 0.264], timber, Mat.Wood, 0.022);
      if (!s.detail) continue;
      const low = h - Math.min(post, 1.56);
      s.rod([u, low, z], [u * 0.64, h - 0.292, z], 0.131, oak, Mat.Wood, 0.132, 4);
      s.rod([u, low, z], [u, h - 0.292, z * 0.63], 0.131, oak, Mat.Wood, 0.132, 4);
      s.box([u, h - 0.336, z], [0.347, 0.183, 0.348], gold, Mat.Brass, 0.028);
      s.box([u, base + 0.159, z], [0.348, 0.234, 0.348], iron, Mat.Metal, 0.022);
    }
    if (s.detail)
      for (const along of [-0.25, 0, 0.25]) {
        s.box([x, h - 0.319, d * along], [0.303, 0.282, 0.294], oak, Mat.Wood);
        s.box([x, h - 0.291, d * along], [0.336, 0.086, 0.328], gold, Mat.Brass);
      }
  }
}
function blade(s: Sculpt) {
  s.rod([0, 0, -0.041], [0, 0, 0.051], 0.548, iron, Mat.Metal, 0.548, 16);
  s.rod([0, 0, 0.038], [0, 0, 0.073], 0.414, 0x8995ac, Mat.Metal, 0.414, 16);
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14;
    s.tri(
      [0.516 * sin(a - 0.19), 0.018 + 0.517 * cos(a - 0.19), 0.009],
      [0.728 * sin(a + 0.122), 0.723 * cos(a + 0.122), 0.008],
      [0.518 * sin(a + 0.189), 0.518 * cos(a + 0.189), 0.009],
      0xc1cfeb,
      Mat.Metal,
    );
  }
  s.rod(O, [0, 0, 0.108], 0.169, gold, Mat.Brass, 0.169, 8);
}
/** The saw sign and stacked log ends distinguish the lumber mill at a glance. */
export function millMark(s: Sculpt, w: number, d: number) {
  for (const side of sides) {
    s.group(T(0, 0, side * (d / 2 - 0.139), side > 0 ? 0 : Math.PI), () => {
      s.rod([0, 3.988, -0.22], [0, 3.988, 0.128], 0.817, timber, Mat.Wood, 0.817, 12);
      s.group(T(0, 3.988, 0.135), () => blade(s));
      for (let row = 0; row < 3; row++)
        for (let index = 0; index < 4 - row; index++) {
          const x = -(w * 0.33) + (index - (3 - row) * 0.5) * 0.406,
            y = 0.252 + 0.357 * row;
          s.rod([x, y, -0.235], [x, y, 0.183], 0.203, timber, Mat.Wood, 0.203, 9);
          s.rod([x, y, 0.185], [x, y, 0.208], 0.153, 0xd49959, Mat.Wood, 0.155, 9);
          if (s.detail) s.rod([x, y, 0.209], [x, y, 0.22], 0.056, oak, Mat.Wood, 0.061, 6);
        }
    });
  }
}
