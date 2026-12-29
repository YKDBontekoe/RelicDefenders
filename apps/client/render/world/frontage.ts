import { inField } from '../../../../packages/content/footprint';
import {
  approachHeight,
  beneath,
  floorAt,
  waterAt,
  type Layout,
  type Solid,
} from '../../../../packages/content/layout';
import { type V, type Sculpt, Mat, O, T, PI, sin, cos, sides, tint, max, min } from '../core/sculpt';
import { brass, iron, ink, wood } from '../actors/weapons';

/** Probe the street side of a bay in local wall coordinates. A window
 * may overlook a drop, but a doorstep needs a flat dry apron. Skip party
 * walls entirely, including the sides of the Keep's ascending arcade. */
export function street(scene: Layout, q: Solid, side: number, x: number) {
  const a = (PI * side) / 2;
  const offset = (side % 2 ? q.w : q.d) * 0.5;
  let high = -Infinity,
    low = Infinity,
    wet = false;
  for (const [u, v] of [
    [x, 0.065],
    [x - 0.62, 0.44],
    [x + 0.62, 0.44],
    [x, 0.91],
  ]) {
    const X = q.x + sin(a) * (offset + v) + cos(a) * u;
    const Z = q.z + cos(a) * (offset + v) - sin(a) * u;
    if (!inField(scene, X, Z)) return;
    let y = approachHeight(scene, X, Z);
    for (const other of scene.solids) {
      if (other === q || other.approach || other.y > q.y + 2.42 || !beneath(other, X, Z)) continue;
      y = max(y, floorAt(other, X, Z));
    }
    if (y >= q.y + q.h - 0.65) return;
    const relative = y - q.y;
    high = max(high, relative);
    low = min(low, relative);
    if (y < 0.24 && waterAt(scene, X, Z)) wet = true;
  }
  return { sill: max(0, high), door: !wet && low >= -0.04 && high - low < 0.09 };
}

const frame = 0x42262a;
const chalk = 0xffdb9c;
const cloth = [0x9a3440, 0x276974, 0x355283, 0x7d3855, 0xa54b29];

/** Shallow, iron-bound oak leaves, an amber fanlight and voussoirs
 * beneath a projecting keystone. The door stays within the wall margin. */
export function threshold(s: Sculpt, seed: number, headroom: number, canopy = true) {
  const base = 1.55,
    u = 0.623;
  const paint = cloth[seed % cloth.length];
  const stone = seed % 2 ? 0xbfa98b : 0xc2b6a4;
  const top: V = [0, base, 0.131];
  const arc = (a: number, r: number, z: number): V => [sin(a) * r, base + cos(a) * r, z];
  const strips = s.detail ? 10 : 6;
  s.box([0, base * 0.5, 0.073], [u * 2, base, 0.109], frame, Mat.Wood);
  for (let i = 0; i < strips; i++) {
    const a = PI * (i / strips - 0.5),
      b = PI * ((i + 1) / strips - 0.5);
    s.tri(top, arc(a, u, 0.131), arc(b, u, 0.131), seed % 4 ? 0xffba57 : 0xd07943, Mat.Window);
    const v = u + 0.145 + (i === strips / 2 || i === strips / 2 - 1 ? 0.067 : 0);
    s.quad(
      arc(a, u, 0.173),
      arc(b, u, 0.173),
      arc(b, v, 0.181),
      arc(a, v, 0.181),
      tint(stone, i % 2 ? 1 : 0.86),
      Mat.Stone,
    );
    s.quad(arc(a, u, 0.129), arc(b, u, 0.129), arc(b, u, 0.173), arc(a, u, 0.173), 0x6a483d, Mat.Stone);
    s.quad(arc(a, v, -0.167), arc(b, v, -0.167), arc(b, v, 0.181), arc(a, v, 0.181), stone, Mat.Stone);
  }
  for (const d of sides) {
    s.box([d * (u + 0.074), base * 0.5, 0.028], [0.154, base, 0.301], stone, Mat.Stone);
    s.box([d * (u + 0.074), base - 0.069, 0.029], [0.217, 0.155, 0.352], chalk, Mat.Stone);
    for (let j = 0; j < 3; j++)
      s.box(
        [d * (j + 0.5) * 0.198, base * 0.5, 0.137],
        [0.187, base - 0.097, 0.037],
        tint(seed % 2 ? 0x84472d : 0x754133, 1 + 0.08 * ((j + seed) % 3)),
        Mat.Wood,
      );
    for (const y of [0.34, 1.215]) {
      s.box([0.415 * d, y, 0.168], [0.37, 0.085, 0.044], iron, Mat.Metal);
      if (s.detail) s.crystal([0.247 * d, y, 0.195], 0.043, 0.148, brass, Mat.Brass, 4);
    }
    s.rod([0, base, 0.145], arc(d * 0.836, u, 0.15), 0.026, frame, Mat.Wood, 0.029, 4);
    if (s.detail)
      s.group(T(0.138 * d, 0.789, 0.208, 0, PI / 2), () => {
        s.cylinder([0, 0.007, -0.058], 0.055, 0.052, brass, Mat.Brass, 7);
        s.hoop(O, 0.064, 0.017, brass, Mat.Brass, 8, 4);
      });
  }
  s.box([0, base, 0.153], [u * 2, 0.104, 0.057], frame, Mat.Wood);
  s.box([0, 0.058, 0.11], [1.68, 0.112, 0.379], stone, Mat.Stone);
  s.rod([0, base, 0.145], arc(0, u, 0.15), 0.031, frame, Mat.Wood, 0.029, 4);
  if (!canopy || headroom < 2.96) return;
  awning(s, paint, 2.44, 2.12);
}

function awning(s: Sculpt, c: number, y: number, width: number) {
  const u = width / 2;
  const n = 7;
  for (const d of sides) {
    s.rod([d * (u - 0.108), y - 0.23, 0.076], [d * (u - 0.108), y, 0.837], 0.047, wood, Mat.Wood, 0.045, 5);
    s.rod([d * (u - 0.108), y + 0.548, 0.04], [d * (u - 0.108), y, 0.816], 0.052, ink, Mat.Wood, 0.042, 4);
  }
  s.rod([-u - 0.05, y, 0.82], [u + 0.05, y, 0.82], 0.05, brass, Mat.Brass, 0.05, 6);
  for (let i = 0; i < n; i++) {
    const x = (i * width) / n - u,
      next = x + width / n;
    const fabric = i % 2 ? chalk : c;
    const edge = (x: number): V => [x, y + 0.015, 0.85];
    const fold = (x: number): V => [x, y + 0.166, 0.407];
    const hem = (x: number): V => [x, y - 0.121, 0.877];
    s.quad([x, y + 0.535, -0.133], [next, y + 0.535, -0.133], fold(next), fold(x), fabric, Mat.Cloth);
    s.quad(fold(x), fold(next), edge(next), edge(x), fabric, Mat.Cloth);
    s.quad(edge(x), edge(next), hem(next), hem(x), fabric, Mat.Cloth);
    s.tri(hem(x), hem(next), [(x + next) * 0.5, y - 0.196, 0.875], fabric, Mat.Cloth);
  }
}

/** Flower boxes and painted board shutters on the mill's street facades. */
export function shutters(s: Sculpt, u: number, y: number, h: number, seed: number) {
  const paint = cloth[seed % cloth.length];
  for (const d of sides) {
    const x = (u + 0.157) * d;
    s.group(T(x, y, 0.069, d * 0.185), () => {
      s.box(O, [0.277, h, 0.073], paint, Mat.Wood);
      for (const k of sides)
        s.box([0, k * h * 0.343, 0.048], [0.296, 0.065, 0.055], tint(paint, 0.62), Mat.Wood);
    });
  }
  if (seed % 3 === 0) return;
  const low = y - h * 0.5 - 0.183;
  const width = min(1.34, u * 2 + 0.24);
  s.box([0, low, 0.211], [width, 0.222, 0.263], wood, Mat.Wood);
  s.box([0, low + 0.058, 0.22], [width + 0.038, 0.068, 0.302], tint(wood, 1.47), Mat.Wood);
  for (let j = -2; j <= 2; j++) {
    const x = j * width * 0.189;
    const z = 0.266 + 0.035 * sin(seed * j);
    const top = low + 0.133 + 0.054 * cos(3 * j + seed);
    s.oval([x, top, z], [width * 0.159, 0.118, 0.116], j % 2 ? 0x60843e : 0x3c682e, Mat.Leaf, 5, 3);
    if (s.detail)
      s.oval(
        [x + 0.068, top + 0.085, z + 0.043],
        [0.076, 0.071, 0.068],
        j % 2 ? 0xffb631 : 0xff6d65,
        Mat.Leaf,
        5,
        3,
      );
  }
}

/** A wrought-iron lamp hangs from a knee brace above the lintel. */
export function bracket(s: Sculpt, y: number) {
  s.box([0, y - 0.126, 0.062], [0.121, 0.427, 0.178], iron, Mat.Metal);
  s.rod([0, y, 0.048], [0, y, 0.537], 0.041, iron, Mat.Metal, 0.045, 5);
  s.rod([0, y - 0.264, 0.057], [0, y, 0.389], 0.043, brass, Mat.Brass, 0.032, 5);
  s.rod([0, y, 0.446], [0, y - 0.135, 0.446], 0.022, ink, Mat.Metal, 0.024, 4);
  s.lathe(
    [0, y - 0.508, 0.446],
    [
      [0, 0.121],
      [0.282, 0.171],
    ],
    0xffba59,
    Mat.Window,
    5,
  );
  s.lathe(
    [0, y - 0.226, 0.446],
    [
      [0, 0.223],
      [0.119, 0.061],
    ],
    iron,
    Mat.Metal,
    5,
  );
  s.cylinder([0, y - 0.518, 0.446], 0.144, 0.066, brass, Mat.Brass, 5);
}
