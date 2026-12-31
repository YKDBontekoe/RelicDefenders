import { parts } from '../../../../packages/content/frontier/rules';
import { type M, type Sculpt, type V, PI, Mat, multiply, pivot, sides, T, segment, at } from '../core/sculpt';

const { w, h, d } = parts.drawbridge;
const hinge: V = [0, h / 2, -(d - h) / 2];
const iron = 0x3f4356,
  oak = 0xa26238,
  gold = 0xe9b64e;
export function bridgePose(base: M, lift: number) {
  return lift ? multiply(base, pivot(hinge, 0, (-lift * PI) / 2)) : base;
}

/** Reinforced planks, a pinned axle and a painted oak shield on the underside.
 * The assembly turns about the same rear edge marked in the placement guide. */
export function drawbridge(s: Sculpt, dye: number) {
  // The gaps between planks must not leave the supporting slab short of
  // either abutment. Keep the end faces on the reserved deck boundaries.
  s.box([0, h / 2, 0], [w - 0.04, h - 0.09, d], oak, Mat.DeckX, 0.037);
  const boards = s.detail ? 15 : 5;
  for (let i = 0; i < boards; i++) {
    const z = ((i + 0.5) * d) / boards - d / 2;
    s.box(
      [0, h - 0.029, z],
      [w - 0.12, 0.058, d / boards - 0.009],
      i % 2 ? 0xa86639 : 0xb77848,
      Mat.DeckX,
      0.011,
    );
  }
  s.rod([-w / 2, hinge[1], hinge[2]], [w / 2, hinge[1], hinge[2]], 0.193, iron, Mat.Metal, 0.193, 12);
  for (const sign of sides) {
    const x = sign * (w / 2 - 0.145);
    s.box([x, h / 2, 0], [0.29, h, d - 0.012], iron, Mat.Metal, 0.031);
    s.box([x, h - 0.006, toe], [0.243, 0.123, 0.27], gold, Mat.Brass, 0.025);
    s.box([x, h / 2, d / 2 - 0.064], [0.312, h + 0.032, 0.14], gold, Mat.Brass, 0.019);
    s.box([x, h / 2, d / 2 + 0.016], [0.18, h * 0.57, 0.053], iron, Mat.Metal, 0.024);
    s.box([sign * 1.526, h / 2, hinge[2]], [0.342, 0.398, 0.397], gold, Mat.Brass, 0.052);
    s.rod(
      [sign * 0.94, 0.046, hinge[2] + 0.38],
      [sign * 1.697, 0.046, 3.54],
      0.089,
      0x714029,
      Mat.Wood,
      0.089,
      4,
    );
    if (s.detail)
      for (let j = 0; j < 8; j++) {
        const z = j - 3.5;
        s.cylinder([x, h - 0.004, z], 0.055, 0.019, gold, Mat.Brass, 8);
        s.cylinder([x, 0.008, z], 0.055, 0.02, gold, Mat.Brass, 8);
      }
    for (const z of [-3.44, -1.47, 1.42, 3.54])
      s.box([sign * 0.95, 0.039, z], [1.9, 0.079, 0.172], iron, Mat.Metal, 0.017);
  }
  // The boss faces the approach once the deck is upright.
  s.group(T(0, 0, 0.43, PI / 4), () => {
    s.box([0, 0.016, 0], [1.72, 0.101, 1.72], gold, Mat.Brass, 0.045);
    s.box([0, -0.027, 0], [1.494, 0.039, 1.494], dye, Mat.Wood, 0.015);
    s.box([0, -0.046, 0], [0.708, 0.029, 0.708], gold, Mat.Brass, 0.008);
    s.box([0, -0.056, 0], [0.42, 0.026, 0.42], 0x275378, Mat.Metal, 0.01);
  });
}

const toe = d / 2 - 0.545;
const spindle: V = [w / 2 - 0.145, 1.34, -d / 2];

/** The drums stay on the bank while each free end follows an eye on the moving deck. */
export function tacklePose(root: M, deck: M) {
  const rig = [root];
  for (const sign of sides) {
    const x = spindle[0] * sign;
    rig.push(segment(at(root, [x, spindle[1], spindle[2]]), at(deck, [x, h + 0.018, toe])));
  }
  return rig;
}

export function windlass(s: Sculpt) {
  const [, y, z] = spindle;
  for (const dir of sides) {
    const x = dir * spindle[0];
    const pin = (dx: number): V => [x + dir * dx, y, z];
    s.box([x, 0.72, z + 0.14], [0.284, 1.44, 0.316], 0x754028, Mat.Wood, 0.03);
    for (const level of [0.43, 1.134, 1.512])
      s.box([x, level, z + 0.127], [0.307, 0.108, 0.369], iron, Mat.Metal, 0.017);
    s.rod(pin(-0.141), pin(0.142), 0.189, 0x6a7281, Mat.Metal, 0.189, 10);
    for (const end of sides) {
      s.rod(pin(end * 0.116), pin(end * 0.157), 0.212, gold, Mat.Brass, 0.212, 10);
      s.rod(pin(end * 0.157), pin(end * 0.18), 0.11, iron, Mat.Metal, 0.09, 8);
    }
    if (s.detail) {
      for (let j = 0; j < 4; j++) {
        const u = (j - 1.5) * 0.051;
        s.rod(pin(u - 0.019), pin(u + 0.019), 0.191, iron, Mat.Metal, 0.191, 10);
      }
      s.box([x, 0.786, z + 0.305], [0.145, 0.31, 0.047], gold, Mat.Brass, 0.018);
      s.box([x, 0.786, z + 0.325], [0.082, 0.21, 0.031], iron, Mat.Metal, 0.012);
    }
    s.bind(dir < 0 ? 1 : 2, () => {
      s.cylinder([0, 0.5, 0], 0.032, 1, iron, Mat.Metal, 6);
      if (!s.detail) return;
      for (let j = 1; j <= 19; j++)
        s.cylinder([0, j / 20, 0], 0.043, 0.009, j % 5 === 0 ? gold : 0x747885, Mat.Metal, 6);
    });
  }
}
