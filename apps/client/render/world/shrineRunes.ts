import { runes } from '../../../../packages/content/frontier/tales';
import { type Sculpt, Mat, T, O, sin, cos, TAU } from '../core/sculpt';

const brass = 0xe8b664;
const dormant = 0x7d8d9c;

function sun(s: Sculpt, lit: boolean) {
  const rim = lit ? 0xffdb76 : 0xa7a596;
  const color = lit ? runes[0].color : dormant;
  s.oval([0, 1.52, 0], [0.229, 0.229, 0.229], color, lit ? Mat.Crystal : Mat.Stone, 10, 6, false, rim);
  s.hoop([0, 1.52, 0], 0.262, 0.025, brass, Mat.Brass, 12, 4);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    const dx = sin(a),
      dz = cos(a);
    const dy = (i % 2 === 0 ? 1 : -1) * 0.188;
    s.rod(
      [dx * 0.176, 1.52 + dy * 0.33, dz * 0.176],
      [dx * 0.434, 1.52 + dy, dz * 0.434],
      0.073,
      rim,
      lit ? Mat.Rune : Mat.Stone,
      0.005,
      4,
    );
  }
  for (const d of [-1, 1])
    s.rod([0, 1.52 + d * 0.176, 0], [0, 1.52 + d * 0.398, 0], 0.097, brass, Mat.Brass, 0.007, 6);
}
function tide(s: Sculpt, lit: boolean) {
  const water = lit ? runes[1].color : dormant;
  const foam = lit ? 0xcdfffa : 0xb8b4a1;
  s.lathe(
    O,
    [
      [1.212, 0.069],
      [1.271, 0.181],
      [1.424, 0.241],
      [1.561, 0.197],
      [1.793, 0.079],
      [1.988, 0.009],
    ],
    water,
    lit ? Mat.Crystal : Mat.Stone,
    9,
    false,
    true,
    foam,
  );
  for (let i = 0; i < 3; i++) {
    s.group(T(0, 0, 0, (TAU * i) / 3), () => {
      s.line(
        [
          [-0.252, 1.125, 0.189],
          [0.062, 1.231, 0.273],
          [0.221, 1.342, 0.226],
          [0.268, 1.497, 0.17],
          [0.238, 1.56, 0.141],
        ],
        0.035,
        lit ? 0x2995bf : 0x5d727d,
        lit ? Mat.Rune : Mat.Stone,
        5,
      );
      s.oval([0.232, 1.565, 0.14], [0.059, 0.057, 0.059], foam, lit ? Mat.Crystal : Mat.Stone, 6, 4);
    });
  }
}
function bloom(s: Sculpt, lit: boolean) {
  const pink = lit ? runes[2].color : dormant;
  s.cylinder([0, 1.3, 0], 0.056, 0.468, brass, Mat.Brass, 7);
  for (let i = 0; i < 7; i++) {
    s.group(T(0, 1.363, 0, (TAU * i) / 7), () => {
      s.group(T(0, -0.079, 0.205, 0, -0.274), () => {
        s.oval(O, [0.109, 0.035, 0.203], lit ? 0x3eaf79 : 0x597269, lit ? Mat.Leaf : Mat.Stone, 7, 4);
      });
      s.group(T(0, 0.147, 0.197, 0, -0.874), () => {
        s.oval(
          O,
          [0.14, 0.077, 0.285],
          pink,
          lit ? Mat.Crystal : Mat.Stone,
          7,
          4,
          false,
          lit ? 0xffdfd5 : 0xb4abb5,
        );
      });
    });
  }
  s.crystal([0, 1.589, 0], 0.147, 0.432, lit ? 0xffec8d : brass, lit ? Mat.Rune : Mat.Brass, 7);
}

/** Preserve a distinct silhouette for every unlit stone as well as the next objective. */
export function shrineRune(s: Sculpt, stone: number, lit: boolean) {
  const color = runes[stone].color;
  s.lathe(
    [0, 0, 0],
    [
      [-0.55, 0.493],
      [0.195, 0.524],
      [0.288, 0.388],
      [0.895, 0.256],
      [1.015, 0.405],
    ],
    0x586579,
    Mat.Masonry,
    7,
  );
  for (const y of [0.293, 0.867]) s.cylinder([0, y, 0], y < 0.5 ? 0.401 : 0.329, 0.072, brass, Mat.Brass, 7);
  s.cylinder([0, 1.056, 0], 0.431, 0.093, lit ? color : 0xaf8c75, lit ? Mat.Rune : Mat.Stone, 7);
  if (stone === 0) sun(s, lit);
  else if (stone === 1) tide(s, lit);
  else bloom(s, lit);
}
