import { upperStop } from '../../../../packages/content/lifts';
import type { Solid } from '../../../../packages/content/layout';
import type { Region } from './regions';
import type { Stage } from '../core/pipeline';
import { type Sculpt, Mat, O, PI, T, multiply, sides } from '../core/sculpt';
import { brass, ember, iron, steel, ink, cog, bolt } from '../actors/weapons';

/** The deck travels on four guide pistons. Its lower drum retracts into
 * the floor intact. All geometry is reusable throughout the entire ride. */
function carriage(s: Sculpt, r: Region, w: number, d: number) {
  s.terrain(() => {
    s.box([0, -0.196, 0], [w, 0.392, d], iron, Mat.Metal, 0.09);
    s.box([0, -0.24, 0], [w + 0.03, 0.062, d + 0.04], r.metal, Mat.Brass, 0.02);
    for (let i = -5; i <= 5; i++)
      s.box([i * 0.51, -0.029, 0], [0.496, 0.07, d - 0.28], i % 2 ? 0x56637b : 0x606d83, Mat.Metal, 0.015);
    s.cylinder([0, -0.036, 0], 1.832, 0.094, ink, Mat.Metal, 16);
    s.ring([0, 0.014, 0], 1.711, 0.058, brass, Mat.Brass, 32);
    s.ring([0, 0.016, 0], 1.54, 0.037, ember, Mat.Light, 32);
    for (const dir of sides)
      for (const dz of sides) {
        const x = dir * (w * 0.5 - 0.19),
          z = dz * (d * 0.5 - 0.341);
        s.cylinder([x, -2.62, z], 0.234, 4.76, steel, Mat.Metal, 10);
        s.lathe(
          [x, 0, z],
          [
            [-1.03, 0.21],
            [-0.91, 0.307],
            [-0.82, 0.245],
            [-0.52, 0.245],
            [-0.34, 0.344],
            [0.104, 0.344],
            [0.18, 0.264],
          ],
          r.metal,
          Mat.Brass,
          8,
        );
        s.cylinder([x, 0.196, z], 0.178, 0.067, ember, Mat.Light, 8);
        if (s.detail)
          for (let k = 0; k < 4; k++)
            s.cylinder([x, -1.64 - k * 0.94, z], 0.279, 0.133, k % 2 ? ink : r.metal, Mat.Metal, 8);
      }
    // A fluted drum with angled locking vanes breaks up the sheer sides.
    // Recesses have dark backing since shots stop at the edge of the cage.
    s.box([0, -2.61, 0], [w - 0.41, 4.62, d - 0.46], ink, Mat.Metal, 0.32);
    for (let i = 0; i < 4; i++) {
      const span = i % 2 ? d : w;
      s.group(T(0, 0, 0, (i * PI) / 2), () => {
        const z = (i % 2 ? w : d) * 0.5;
        for (const x of sides) {
          s.rod(
            [x * (span * 0.5 - 0.41), -0.375, z - 0.187],
            [x * 0.652, -1.68, z - 0.187],
            0.163,
            r.metal,
            Mat.Brass,
            0.151,
            6,
          );
          s.rod(
            [x * 0.652, -2.67, z - 0.187],
            [x * (span * 0.5 - 0.41), -4.19, z - 0.187],
            0.142,
            steel,
            Mat.Metal,
            0.171,
            6,
          );
          s.box([x * (span * 0.5 - 0.62), -0.068, z - 0.42], [0.25, 0.182, 0.64], r.metal, Mat.Brass, 0.034);
        }
        s.box([0, -0.438, z - 0.071], [span - 0.52, 0.129, 0.114], ember, Mat.Light);
        for (let j = -3; j <= 3; j++) {
          const x = (j * (span - 0.94)) / 7;
          s.box([x, -2.622, z - 0.192], [0.174, 4.17, 0.142], iron, Mat.Metal, 0.036);
          if (j % 2 === 0) s.box([x, -2.308, z - 0.106], [0.049, 2.77, 0.035], r.light, Mat.Light);
        }
        s.group(T(0, -2.119, z - 0.13, 0, PI / 2), () => {
          cog(s, O, 1.051, r.metal, 12, 0.206);
          s.cylinder([0, 0.16, 0], 0.257, 0.101, ember, Mat.Light, 8);
          if (s.detail) bolt(s, [0, 0.25, 0], 0.17, iron);
        });
      });
    }
  });
}
function gantry(s: Sculpt, r: Region) {
  for (const x of sides) {
    s.box([x * 2.8, 0, 0], [0.46, 0.63, 7.233], iron, Mat.Metal, 0.066);
    for (const z of sides) {
      s.box([x * 2.8, -0.012, z * 3.16], [0.722, 0.856, 0.753], r.metal, Mat.Brass, 0.076);
      s.rod([x * 2.8, 0.18, z * 3.16], [0, 1.34, 0.41], 0.141, r.metal, Mat.Brass, 0.194, 6);
      s.rod([x * 2.8, -0.148, z * 3.16], [x * 2.8, -0.519, z * 3.16], 0.253, steel, Mat.Metal, 0.181);
      s.box([x * 2.8, -0.393, z * 1.72], [0.17, 0.12, 1.641], ember, Mat.Light);
    }
    s.box([0, 0.053, x * 3.16], [5.488, 0.432, 0.294], steel, Mat.Metal, 0.063);
    s.rod([-2.721, 0.03, x * 2.927], [2.721, 0.03, -x * 2.927], 0.115, iron, Mat.Metal);
  }
  s.cylinder([0, 1.32, 0.41], 0.477, 0.315, r.metal, Mat.Brass, 10);
  s.cylinder([0, 1.491, 0.41], 0.366, 0.143, ember, Mat.Light, 10);
}
export function drawHoist(stage: Stage, q: Solid, r: Region, overhead: boolean, detail: number) {
  stage.draw(
    'prison/carriage/' + q.w + '/' + q.d,
    (s) => carriage(s, r, q.w, q.d),
    T(q.x, q.h, q.z),
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  stage.draw(
    'prison/dial',
    (s) => cog(s, O, 0.998, r.metal, 13, 0.064),
    T(q.x, q.h + 0.016, q.z, q.h * -0.63),
  );
  if (overhead) return;
  stage.draw('prison/gantry', (s) => gantry(s, r), T(q.x, 9.731, q.z));
  const rotation = (q.h - upperStop) / 0.739;
  for (const x of sides) {
    const mount = T(q.x + x * 2.8, 9.706, q.z - 3.661, 0, PI / 2);
    stage.draw(
      'prison/spool',
      (s) => cog(s, O, 0.739, r.metal, 12, 0.37),
      multiply(mount, T(0, 0, 0, x * rotation)),
    );
  }
}
