import { lancets, wovenRug, oakChair } from './castleHall';
import { gallery, millMark } from './castleYards';
import { equipmentStand } from './castleRack';
import { monument } from './castlePrizes';
import { mapTable } from './cartography';
import { heirloom } from './heirlooms';
import { parts } from '../../../../packages/content/frontier/rules';
import { type Sculpt, Mat, T, PI, sides, TAU, sin, cos, O } from '../core/sculpt';
import { banner, boulder, tuft } from './landscape';
import { chest } from './shrines';
import { lantern } from './ambient';
import { type Module, roof, timberDoor } from './castleWalls';

const timber = 0x87512c,
  oak = 0xb57a42,
  brass = 0xecc775,
  iron = 0x364058,
  plaster = 0xdbb982;
function house(s: Sculpt, k: Module, dye: number) {
  const { w, d, h } = parts[k];
  const lift = h * 0.68;
  s.box([0, lift / 2, 0], [w - 0.44, lift, d - 0.41], plaster, Mat.Masonry, 0.07);
  s.box([0, 0.32, 0], [w - 0.26, 0.74, d - 0.26], 0x736571, Mat.Masonry);
  gallery(s, k, dye);
  s.group(T(0, lift, 0), () => roof(s, w, d, h - lift - 0.251, dye));
  for (const side of sides) {
    const z = side * (d / 2 - 0.13);
    for (const dir of sides) s.box([dir * (w / 2 - 0.194), lift / 2, z], [0.2, lift, 0.2], timber, Mat.Wood);
    s.box([0, lift - 0.12, z], [w, 0.22, 0.22], timber, Mat.Wood);
    for (const x of [-w * 0.31, w * 0.31]) {
      s.box([x, lift * 0.58, z], [1.11, 1.35, 0.14], timber, Mat.Wood);
      s.box([x, lift * 0.58, z], [0.935, 1.16, 0.169], 0xffcc75, Mat.Light);
      s.box([x, lift * 0.58, z], [0.083, 1.28, 0.209], timber, Mat.Wood);
    }
    s.group(T(0, 0, z, side > 0 ? 0 : PI), () => timberDoor(s, 1.72, 2.38));
    if (s.detail)
      for (let i = -1; i <= 1; i++)
        s.box(
          [side * (w / 2 - 0.116), lift * 0.46, d * i * 0.291],
          [0.188, lift * 0.85, 0.2],
          timber,
          Mat.Wood,
        );
  }
  if (k === 'lumber') millMark(s, w, d);
  if (k === 'workshop') {
    for (const x of [1.71, 2.89])
      s.cylinder([x, h * 0.793, 1.59], 0.43, h * 0.391, iron, Mat.Masonry, 8, 0.33);
    lantern(s, [1.38, 2, d / 2]);
  }
}

function farm(s: Sculpt, dye: number) {
  s.box([0, 0.039, 0], [7.94, 0.162, 7.94], 0x865131, Mat.Ground, 0.038);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 1.25;
    s.box([x, 0.13, 0], [0.82, 0.099, 7.42], 0xa0693d, Mat.Ground);
    const count = s.detail ? 14 : 7;
    for (let j = 0; j < count; j++) {
      const z = 7.21 * ((j + 0.5) / count - 0.5);
      const c = (i + j) % 3 ? 0xe1b145 : 0xf9cf68;
      if (s.detail) tuft(s, [x, 0.14, z], 0x7e952d, 0.54, 10 * i + j);
      s.rod([x, 0.17, z], [x + cos(i + j) * 0.079, 0.9, z], 0.058, c, Mat.Leaf, 0.111, 4);
    }
  }
  s.rod([0, 0, 0], [0, 3.2, 0], 0.078, timber, Mat.Wood);
  s.rod([-1, 2.34, 0], [1, 2.34, 0], 0.074, timber, Mat.Wood);
  banner(s, [0, 2.34, 0], 0, dye, 1.07, 0.89);
  s.oval([0, 2.66, 0], [0.31, 0.356, 0.31], plaster, Mat.Cloth, 9, 6);
  s.cylinder([0, 2.975, 0], 0.516, 0.154, timber, Mat.Wood, 9, 0.16);
}
function mine(s: Sculpt, dye: number) {
  gallery(s, 'mine', dye);
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14;
    const h = i === 0 ? 2.92 : 1.324;
    boulder(s, [sin(a) * 2.46, h, cos(a) * 2.32], 1.38, 0x646072, i + 20);
  }
  s.box([0, 1.5, 2.75], [2.114, 3, 0.113], 0x15141d, Mat.Flat);
  for (const d of sides) {
    s.box([d * 1.038, 1.45, 3.035], [0.28, 2.9, 0.29], timber, Mat.Wood);
    s.box([d * 0.676, 0.11, 2.231], [0.08, 0.22, 3.501], iron, Mat.Metal);
    s.crystal([d * 2.293, 0.644, 2.832], 0.351, 1.78, 0x65e1ec);
  }
  s.box([0, 2.86, 3.035], [3.1, 0.34, 0.36], oak, Mat.Wood);
  lantern(s, [0.84, 2.26, 3.164]);
}
function bench(s: Sculpt, w: number, h: number, d: number) {
  s.box([0, h - 0.085, 0], [w, 0.17, d], oak, Mat.DeckX, 0.029);
  for (const x of sides)
    for (const z of sides)
      s.box([(w / 2 - 0.1) * x, h / 2, (d / 2 - 0.1) * z], [0.13, h, 0.13], timber, Mat.Wood);
}
function prize(s: Sculpt, k: Module, dye: number) {
  if (k === 'cartography') return mapTable(s, dye);
  if (heirloom(s, k, dye)) return;
  const { h, w } = parts[k];
  if (k !== 'banner' && k !== 'trophy') return monument(s, k, dye);
  if (k === 'banner') {
    s.cylinder([0, h / 2, 0], 0.061, h, timber, Mat.Wood);
    s.rod([-w / 2, h - 0.22, 0], [w / 2, h - 0.22, 0], 0.049, brass, Mat.Brass);
    banner(s, [0, h - 0.22, 0.064], 0, dye, h * 0.71, w * 0.709);
    s.crystal([0, h - 0.097, 0], 0.097, 0.193, brass, Mat.Brass);
    return;
  }
  s.cylinder([0, 0.225, 0], w / 2, 0.45, iron, Mat.Stone, 8, w * 0.37);
  s.cylinder([0, 0.51, 0], w * 0.392, 0.12, brass, Mat.Brass, 8);
  if (k === 'trophy') {
    s.cylinder([0, 0.599, 0], w * 0.378, 0.069, dye, Mat.Tile, 8);
    s.box([0, 0.28, 0.672], [0.498, 0.205, 0.057], brass, Mat.Gilt, 0.028);
    for (const dir of sides) {
      s.rod([dir * 0.163, 0.292, 0.709], [dir * 0.059, 0.292, 0.709], 0.014, iron, Mat.Metal);
    }
    s.crystal([0, 0.287, 0.713], 0.042, 0.097, dye, Mat.Crystal);
  }
}
function room(s: Sculpt, k: Module, dye: number, open: boolean) {
  const { w, h, d } = parts[k];
  switch (k) {
    case 'table':
      bench(s, w, h, d);
      break;
    case 'chair':
      bench(s, w, 0.54, d);
      oakChair(s, dye);
      break;
    case 'bed':
      bench(s, w, 0.47, d);
      s.box([0, 0.604, 0], [w - 0.11, 0.262, d - 0.164], dye, Mat.Cloth, 0.072);
      s.oval([0, 0.724, -0.76], [0.681, 0.146, 0.333], plaster, Mat.Cloth);
      for (const x of sides)
        for (const z of sides) s.cylinder([x * 0.825, 1, z * 1.124], 0.06, 1.61, timber, Mat.Wood);
      s.box([0, 1.74, 0], [w, 0.12, d], dye, Mat.Cloth, 0.06);
      break;
    case 'door':
      if (!open) timberDoor(s, w, h);
      else for (const dir of sides) s.box([dir * 0.96, h / 2, 0], [0.074, h, 0.23], oak, Mat.Wood);
      break;
    case 'rug':
      wovenRug(s, dye);
      break;
    case 'chest':
      chest(s);
      break;
    case 'window':
      lancets(s, dye);
      break;
    case 'partition':
    case 'divider':
      s.box([0, h / 2, 0], [w, h, d * 0.81], plaster, Mat.Masonry);
      for (const x of [-0.48, 0, 0.48]) s.box([w * x, h / 2, 0], [0.104, h, d], timber, Mat.Wood);
      for (const y of [0.058, h - 0.058, h * 0.35]) s.box([0, y, 0], [w, 0.116, d], timber, Mat.Wood);
      break;
    case 'light':
      s.cylinder([0, 0.846, 0], 0.063, 1.692, iron, Mat.Metal);
      lantern(s, [0, 1.742, 0]);
      break;
    case 'urn':
      s.lathe(
        O,
        [
          [0, 0.24],
          [0.09, 0.196],
          [0.464, 0.391],
          [0.792, 0.29],
          [0.98, 0.144],
          [1.1, 0.192],
        ],
        dye,
        Mat.Tile,
        14,
      );
      break;
    default:
      prize(s, k, dye);
  }
}
export function furnishings(s: Sculpt, k: Module, dye: number, open: boolean) {
  switch (k) {
    case 'lumber':
    case 'store':
    case 'workshop':
      return house(s, k, dye);
    case 'farm':
      return farm(s, dye);
    case 'mine':
      return mine(s, dye);
    case 'forge':
      bench(s, 2.86, 0.923, 1.55);
      s.cylinder([0.63, 1.18, 0], 0.55, 0.47, iron, Mat.Metal, 8);
      s.cylinder([0.63, 1.41, 0], 0.46, 0.064, 0xff9635, Mat.Hot);
      s.box([-0.68, 1.184, 0], [0.778, 0.502, 0.421], iron, Mat.Metal, 0.089);
      return;
    case 'rack':
      return equipmentStand(s, dye);
    case 'yard':
      s.box([0, 0, 0], [6, 0.24, 6], timber, Mat.DeckX);
      for (const x of [-1.85, 1.85]) {
        s.cylinder([x, 1, 0], 0.126, 2, oak, Mat.Wood, 6);
        s.group(T(x, 1.46, 0.16, 0, PI / 2), () => {
          s.cylinder(O, 0.643, 0.169, dye, Mat.Wood, 14);
          s.ring([0, 0.089, 0], 0.563, 0.064, brass, Mat.Brass);
          s.cylinder([0, 0.092, 0], 0.226, 0.071, brass, Mat.Brass, 12);
        });
      }
      return;
    case 'market':
      bench(s, 3.66, 0.97, 1.55);
      for (const x of sides)
        for (const z of sides) s.cylinder([x * 1.68, 1.407, z * 1.616], 0.077, 2.814, timber, Mat.Wood);
      for (let i = 0; i < 8; i++)
        s.box([-1.75 + 0.5 * i, 2.856, 0], [0.5, 0.124, 3.9], i % 2 ? dye : plaster, Mat.Cloth);
      s.group(T(0, 0.97, 0), () => chest(s));
      return;
    default:
      return room(s, k, dye, open);
  }
}
