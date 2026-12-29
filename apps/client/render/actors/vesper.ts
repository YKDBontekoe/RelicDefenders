import { type Sculpt, type V, Mat, O, PI, T, sides } from '../core/sculpt';
import { handwork } from '../world/instruments';
import { plume, setting } from '../core/relief';
import { J } from './costumes';

const velvet = 0x291937,
  brass = 0xb78559,
  plum = 0x5d315f,
  light = 0xd56cff;

/** Deep folded cowl. The inner mask sits in shadow and the two eyes blink
 * using the standard head rig, even on the distant mesh. */
export function veiledHead(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.229, 0.229, 0.173, 0, -0.013],
      [-0.098, 0.159, 0.165, 0, -0.039],
      [0.071, 0.167, 0.174, 0, -0.041],
      [0.168, 0.116, 0.127, 0, -0.027],
      [0.239, 0.021, 0.047, 0, -0.094],
    ],
    velvet,
    Mat.Cloth,
    14,
    true,
  );
  s.oval([0, -0.023, 0.101], [0.137, 0.197, 0.064], 0x100b1b, Mat.Cloth, 11, 7);
  for (const d of sides) {
    const rim: V[] = [
      [0, 0.161, 0.132],
      [0.092 * d, 0.117, 0.146],
      [0.141 * d, 0.035, 0.149],
      [0.133 * d, -0.079, 0.136],
      [0.172 * d, -0.188, 0.141],
      [0.218 * d, -0.249, 0.106],
    ];
    for (let i = 1; i < rim.length; i++) {
      const a = rim[i - 1],
        b = rim[i];
      s.rod(a, b, 0.026, plum, Mat.Cloth, 0.024, 7);
      s.rod([a[0], a[1], a[2] + 0.021], [b[0], b[1], b[2] + 0.021], 0.006, brass, Mat.Brass, 0.006, 5);
    }
    s.rod([0.13 * d, -0.033, 0.125], [0.149 * d, -0.161, 0.173], 0.003, brass, Mat.Brass);
    s.crystal([0.149 * d, -0.177, 0.172], 0.013, 0.064, light, Mat.Crystal);
    for (let i = 0; i < 3; i++) {
      const t = 0.052 * i;
      plume(
        s,
        [d * (0.066 + t * 0.38), 0.167 - t * 1.31, 0.133],
        [d * (0.187 + t * 0.19), 0.118 - t * 1.23, 0.096],
        [d * (0.169 + t * 0.27), 0.006 - t * 1.48, -0.046],
        0.036,
        [d * 0.7, 0.2, 0.8],
        plum,
        brass,
        Mat.Gilt,
      );
    }
    s.bind(J.eyes, () =>
      s.group(T(0.052 * d, 0.001, 0.162, 0, 0, d * 0.219), () => {
        s.oval(O, [0.03, 0.014, 0.009], 0x8952e4, Mat.Cornea, 12, 6);
        s.oval([0, 0, 0.007], [0.012, 0.012, 0.004], 0x28164b, Mat.Cornea, 9, 6);
        s.oval([0.005, 0.004, 0.01], [0.005, 0.005, 0.0023], 0xfedbff, Mat.Light, 7, 4);
      }),
    );
  }
  setting(s, [0, 0.129, 0.163], 0.038, brass, light, 4);
  for (let i = 0; i < 3; i++)
    s.group(T(0, -0.241 + 0.036 * i, 0.014, -0.15, 0.095, 0.134 * (i - 1), 1, 1, 0.883), () => {
      s.hoop(O, 0.183 - 0.013 * i, 0.038, i === 1 ? plum : velvet, Mat.Cloth, 15, 5);
    });
}

/** Two separately rigged parts keep the seal floating above an open palm. */
export function sealCharm(s: Sculpt) {
  s.bind(handwork.main, () => {
    s.crystal(O, 0.059, 0.217, light, Mat.Crystal);
    s.hoop(O, 0.087, 0.009, brass, Mat.Brass, 8, 4);
  });
  s.bind(handwork.moving, () =>
    s.group(T(0, 0, 0, 0, PI / 2), () => {
      s.hoop(O, 0.106, 0.007, brass, Mat.Brass, 6, 4);
      for (const d of sides) s.crystal([d * 0.106, 0, 0], 0.014, 0.06, light, Mat.Crystal);
    }),
  );
}
