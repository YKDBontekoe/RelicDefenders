import { millRace as race, type LandmarkPart } from '../../../../packages/content/frontier/locations';
import { type Sculpt, type V, Mat, T, PI, cos, sin, sides } from '../core/sculpt';
import type { Stage } from '../core/pipeline';
import { mote } from './ambient';
import { wheel } from './machinery';

const wood = 0x78442a,
  oak = 0xb27341,
  stone = 0x65768a,
  bronze = 0xf2bc68;
const lip = race.d / 2;
const stream = (f: number, z: number): V => [
  3.145 - 1.61 * f,
  1.714 - 0.19 * f - 0.87 * f * f,
  z * (1 - 0.18 * f),
];

/** The sluice feeds the descending paddles on the right. A low timber sill
 * keeps the stream visible from the market street and leaves the axle clear. */
export function millChannel(s: Sculpt) {
  s.group(T(0, 0, race.z), () => {
    s.box([0, 0.067, 0], [race.w, 0.292, race.d], stone, Mat.Masonry, 0.04);
    for (const dir of sides) {
      const z = dir * (lip - 0.085);
      s.box([0, 0.314, z], [race.w, 0.52, 0.164], wood, Mat.Wood, 0.024);
      s.box([0, 0.574, z], [race.w, 0.073, 0.154], oak, Mat.DeckX, 0.015);
      for (let k = -3; k <= 3; k++) {
        const x = k * 1.237;
        s.box([x, 0.363, z], [0.159, 0.762, 0.167], oak, Mat.Wood, 0.021);
        s.box([x, 0.584, z], [0.181, 0.089, 0.171], bronze, Mat.Brass, 0.011);
      }
    }
    s.box([0, 0.432, 0], [6.415, 2 * (race.water - 0.432), race.d - 0.336], 0x32b2c4, Mat.Water);
    for (const dir of sides) {
      const h = dir < 0 ? 1.1 : 2.14;
      s.box([3.584 * dir, h * 0.5, 0], [1.052, h - 0.086, 1.951], stone, Mat.Masonry, 0.037);
      s.box([3.584 * dir, h - 0.053, 0], [1.062, 0.102, 2.005], oak, Mat.DeckX, 0.022);
    }
    s.box([3.05, 1.574, 0], [0.081, 0.645, 1.216], wood, Mat.Wood);
    for (const dir of sides)
      s.box([3.074, 1.579, dir * 0.566], [0.294, 0.674, 0.153], bronze, Mat.Brass, 0.027);
    for (let j = 0; j < 8; j++) {
      const a = j / 8,
        b = (j + 1) / 8;
      s.quad(stream(a, -0.5), stream(b, -0.5), stream(b, 0.5), stream(a, 0.5), 0x5bc5db, Mat.Water);
      for (const d of sides) {
        const near = stream(a, d * 0.5),
          far = stream(b, d * 0.5);
        s.quad(
          near,
          far,
          [far[0], far[1] - 0.163, far[2]],
          [near[0], near[1] - 0.163, near[2]],
          0x2698b0,
          Mat.Water,
          [0, 0, d],
        );
      }
    }
    for (let i = -3; i <= 3; i++)
      s.box([-3.042, 0.766, i * 0.233], [0.07, 0.473, 0.085], wood, Mat.Metal, 0.01);
  });
}

export function runningMill(stage: Stage, mill: LandmarkPart, time: number, far: boolean) {
  const { x, y } = mill,
    z = mill.z + race.z;
  stage.draw(
    'village/paddles',
    (s) => wheel(s, 0x875332, 0xffc364, !!s.detail),
    T(x, y + race.axle, z, PI, 0, time * 0.61, race.scale),
  );
  if (far) return;
  for (let i = 0; i < 10; i++) {
    const f = (time * 2.15 + i * 0.319) % 1;
    const [dx, dy, dz] = stream(f, 0.446 * cos(i * 2.37));
    mote(stage, [x + dx, y + dy + 0.052, z + dz], 0.054, 0xe7fbff, 0.83);
    // Each paddle throws a short arc upstream of the outlet.
    mote(
      stage,
      [x - 1.176 - f * 0.829, y + race.water + 1.336 * f * (1 - f), z + 0.695 * sin(i * 3.73)],
      0.061,
      0xaaf2ff,
      0.82,
    );
  }
  for (let i = 0; i < 7; i++) {
    const f = (time * 0.287 + i / 7) % 1;
    stage.draw(
      'village/foam',
      (s) => s.oval([0, 0, 0], [0.218, 0.017, 0.052], 0xbbf6ff, Mat.Water, 7, 3),
      T(
        x + 2.994 - f * 5.966,
        y + race.water + 0.009,
        z - 0.718 + 0.063 * cos(i * 4),
        0.095 * sin(i),
        0,
        0,
        0.5 + 0.49 * sin(f * PI),
      ),
    );
  }
}
