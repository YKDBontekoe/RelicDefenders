import { blinkAt } from '../../core/blink';
import { plume } from '../../core/relief';
import { EnemyId, RegionId } from '../../../../../packages/content/ids';
import { drawEnemy } from '../../bestiary/bestiary';
import { type V, type Sculpt, T, O, Mat, PI, sin, cos, sides, random, tint, blend } from '../../core/sculpt';
import { CAMP, regions } from '../regions';
import { boulder, castle, pine, rockSpire } from '../landscape';
import { exhibitEnemy } from '../exhibits';
import { halo, mote } from '../ambient';
import { type Realm, type Landscape, ledge, mountains, occasion, pulse } from './common';

const ice = 0x75c8ee;
const frost = 0xccedff;
const stone = 0x527992;
const hold = {
  ...regions[RegionId.FrostveilPass],
  stone: 0x7294b6,
  roof: 0x2a4b64,
  light: 0xffae51,
  trim: frost,
};

function outcrop(s: Sculpt) {
  ledge(s, 0xb7d8f6, true);
  for (const d of sides) {
    for (let i = 0; i < 7; i++) {
      const h = 2.61 + 1.692 * cos(0.794 * i);
      s.group(
        T(d * (4.239 + i * 0.428), 0.38, 1.09 + 0.7 * i, i * 0.116, 0.036, -d * (0.317 + 0.16 * sin(i))),
        () => {
          s.crystal(O, 0.26 + 0.08 * (i % 3), h, i % 2 ? 0x65aad8 : 0x5e88d1, Mat.Crystal);
        },
      );
    }
    s.group(T(d * 5.26, -0.19, -0.76, 0.48 * d), () => pine(s, 5.08, 0x36688a, true, 6, true));
  }
}

function glacier(s: Sculpt) {
  const rng = random(33);
  for (let i = -14; i <= 14; i++) {
    const x = i * 2.7;
    const h = 1.96 * sin(i * 1.74) + rng() * 1.648 - 1.855;
    const z = 5.28 + rng() * 5.28;
    s.group(T(x, h, z, rng() * 0.49), () => {
      s.lathe(
        O,
        [
          [-11.36, 4.14],
          [-4.762, 3.376, 3.38],
          [-2.431, 2.38, 2.02, 0.37],
          [-0.377, 2.18, 2.19],
          [-0.183, 1.77],
        ],
        0x305578,
        Mat.Stone,
        7,
        false,
        true,
        stone,
      );
      s.oval([0, -0.293, 0], [2.52, 0.459, 2.409], frost, Mat.Snow, 9, 5);
      s.oval([-0.411, -2.323, -1.948], [1.84, 0.319, 0.956], 0x9fc3e4, Mat.Snow, 9, 4);
    });
    for (let j = 0; j < 4; j++) {
      const len = 0.688 + 2.47 * rng();
      s.rod(
        [x + 0.59 * j - 1.16, h - 0.13, z - 2.045],
        [x + 0.59 * j - 1.22, h - len, z - 2.778],
        0.219,
        j % 2 ? 0x8ac4e6 : 0x82adc9,
        Mat.Crystal,
        0.021,
        6,
      );
    }
    if (i % 3 === 0) continue;
    s.group(T(x, h, z, rng()), () => pine(s, 2.28 + rng() * 2.83, 0x265687, true, 351 + i, true));
  }
  for (const d of sides) {
    s.group(T(7.7 * d, -2.62, 13.43, 0.13, 0, 0, d < 0 ? 0.64 : 0.76), () => castle(s, hold, 81, false));
    s.patch(
      16,
      7,
      (u, v) => [d * (2.27 + u * 1.73), 0.15 - 6.57 * v, 1.134 + 0.23 * sin(u * 37) - 0.068 * v],
      (u, v) => tint(ice, 0.92 + 0.211 * sin(27 * u) + 0.091 * v),
      Mat.Cascade,
    );
    s.oval([3.11 * d, 0.16, 1.76], [1.047, 0.281, 0.91], frost, Mat.Snow, 9, 6);
    s.group(T(3.21 * d, 0.14, 1.56, 0.64), () => pine(s, 1.87, 0x325576, true, 4, true));
  }
  s.box([0, -6.79, 4], [101, 3, 33], 0x83aacc, Mat.Snow);
  for (let i = 0; i < 53; i++) {
    const x = (i - 26) * 0.886;
    const z = -2.21 + 0.918 * sin(0.394 * i) + 2.215 * rng();
    const r = 0.689 + 1.414 * rng();
    boulder(s, [x, -5.074, z], r, 0x36688b, 338 + i);
    s.oval([x, -5.074 + 0.624 * r, z], [0.926 * r, 0.247 * r, 0.95 * r], frost, Mat.Snow, 9, 4);
    if (i % 4 === 0) rockSpire(s, [x, -5.36, z - 0.81], 0.821, 1.834 + 2.344 * rng(), 0x5092c2, true, i);
  }
}

function guardian(s: Sculpt) {
  s.cylinder([0, -4.36, 0], 1.108, 3.7, stone, Mat.Stone, 9, 0.896);
  s.cylinder([0, -2.54, 0], 1.268, 0.186, 0x8fb8db, Mat.Snow, 10);
  s.lathe(
    O,
    [
      [-2.526, 0.921, 0.706],
      [-1.794, 0.534, 0.394],
      [-0.841, 0.768, 0.517],
      [-0.48, 0.435, 0.323],
    ],
    stone,
    Mat.Stone,
    9,
  );
  s.oval([0, 0.062, 0], [0.612, 0.788, 0.596], 0x78a6bb, Mat.Stone, 10, 7);
  s.oval([0, 0.085, -0.287], [0.521, 0.548, 0.443], 0x152840, Mat.Metal, 9, 6);
  s.crystal([0, 0.375, -0.631], 0.107, 0.723, ice, Mat.Crystal);
  for (const d of sides) {
    s.group(T(d * 0.295, 0.227, -0.61, 0, 0, 0.372 * d), () => {
      s.box(O, [0.595, 0.152, 0.18], frost, Mat.Snow, 0.049);
    });
    for (let i = 0; i < 4; i++) {
      const x = d * (0.115 + i * 0.121);
      plume(
        s,
        [x, 0.19, -0.649 + i * 0.041],
        [x * 1.29, 0.464, -0.677 + i * 0.069],
        [x * 1.34, 0.811 - i * 0.039, -0.376 + i * 0.087],
        0.091,
        [0, 0, -1],
        stone,
        i % 2 ? frost : ice,
        Mat.Scale,
      );
    }
    s.rod([0.398 * d, 0.37, 0], [0.729 * d, 0.807, 0.039], 0.153, stone, Mat.Stone, 0.084);
    s.rod([0.729 * d, 0.807, 0.039], [0.784 * d, 1.486, -0.038], 0.109, frost, Mat.Crystal, 0.009);
    s.rod([0.694 * d, 0.628, 0], [1.174 * d, 1.027, 0.132], 0.091, ice, Mat.Crystal, 0.01);
    s.oval([0.731 * d, -0.621, 0], [0.52, 0.414, 0.584], 0xa6cde2, Mat.Snow, 10, 5);
    s.rod([0.802 * d, -0.591, 0], [d * 0.649, -1.69, -0.417], 0.336, stone, Mat.Stone, 0.256);
    s.rod([0.676 * d, -1.638, -0.387], [d * 0.096, -1.438, -0.786], 0.258, 0x47638b, Mat.Stone, 0.142);
  }
  s.box([0, -1.773, -0.87], [0.195, 1.509, 0.145], 0x96a6b0, Mat.Metal, 0.036);
  s.box([0, -1.566, -0.87], [1.066, 0.119, 0.197], 0xcfa257, Mat.Brass, 0.034);
  s.crystal([0, -0.964, -0.861], 0.116, 0.333, 0x8efbff);
}

function eyes(land: Landscape) {
  const { stage, lens, reaction } = land;
  const glow = reaction ? pulse(reaction.age, 3.97) : 0;
  const open = 1 - (land.still ? 0 : blinkAt(0, land.time * 0.438)) * (1 - glow);
  land.target([0, 0, -0.6], 1.124);
  for (const d of sides) {
    const p: V = [0.229 * d, 0, -0.711];
    stage.draw(
      'realm/sentinel-eye',
      (s) => s.oval(O, [0.119, 0.052, 0.039], 0xffffff, Mat.Light, 9, 5),
      T(...p, 0, 0, 0.29 * d, 1, 0.103 + 0.897 * open, 1),
      blend(0x244875, 0xbaefff, glow),
    );
    halo(stage, lens, p, 0.72, 0x58ecff, (0.156 + glow * 1.1) * open);
  }
}

function northernLights(land: Landscape) {
  const { stage, time, low } = land;
  for (let i = 0; i < (low ? 2 : 4); i++) {
    stage.draw(
      'realm/aurora',
      (s) => {
        s.patch(
          92,
          11,
          (u, v) => [
            (u - 0.5) * 82,
            1.57 * sin(11 * u) + 0.533 * sin(29 * u) + v * 5.947,
            3.8 * sin(u * 7.42),
          ],
          (u, v) => tint(0xffffff, (0.76 + 0.17 * cos(231 * u) + 0.09 * cos(57 * u)) * sin(PI * v ** 0.39)),
          Mat.Mark,
        );
      },
      T(4.63 * sin(time * 0.142 + i * 1.421), 1.066 + i * 0.836, 24 + i * 2.44, -0.12 * i, -0.18, 0.031 * i),
      [0x41ffe6, 0x65ffa8, 0x67deff, 0xaa7dff][i],
      0.398,
      'add',
    );
  }
}

function snowfall({ stage, time, low }: Landscape) {
  for (let i = 0; i < (low ? 62 : 223); i++) {
    const age = (i * 0.337 + time * (0.112 + 0.019 * (i % 4))) % 1;
    const x = ((i * 13.679) % 38) - 20 + age * 2.9 + 0.363 * sin(time + i);
    mote(
      stage,
      [x, 6.83 - 17.63 * age, ((i * 2.791) % 17) - 8.16],
      0.023 + 0.006 * (i % 3),
      0xe5faff,
      0.824,
      1.34,
    );
  }
}

export const north: Realm = {
  mood: {
    ...CAMP,
    sun: [0.196, 0.247, 0.954],
    horizon: [0.315, 0.541, 0.86],
    zenith: [0.003, 0.079, 0.177],
    fog: [0.182, 0.318, 0.513],
    ambient: [0.271, 0.345, 0.55],
    clouds: 0.258,
    near: 12,
    density: 0.016,
  },
  dust: 0xc2ecff,
  frame: outcrop,
  draw(land) {
    const { stage } = land;
    mountains(land.horizon, 'ice', 0x4168a4, true);
    stage.draw('realm/glacier', glacier);
    stage.draw('realm/sentinel', guardian);
    eyes(land);
    northernLights(land);
    snowfall(land);
    const age = occasion(land, 24, 12, 513);
    if (age >= 0) {
      const creature = exhibitEnemy(EnemyId.MirrorWisp, false, -PI / 2);
      Object.assign(creature, { id: -82, x: 19 - 38 * age, y: 1.415 + sin(age * 19), z: 4.772 });
      drawEnemy(stage, creature, land.env, land.lens, { scale: 0.89 });
    }
  },
};
