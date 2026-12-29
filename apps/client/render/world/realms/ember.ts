import { EnemyId, RegionId } from '../../../../../packages/content/ids';
import { drawEnemy } from '../../bestiary/bestiary';
import {
  type V,
  type Sculpt,
  T,
  O,
  Mat,
  PI,
  TAU,
  sin,
  cos,
  sides,
  random,
  lerp,
  blend,
  clamp,
} from '../../core/sculpt';
import { regions } from '../regions';
import { boulder, castle, rockSpire } from '../landscape';
import { exhibitEnemy } from '../exhibits';
import { fire, halo, mote } from '../ambient';
import { type Realm, type Landscape, burst, ledge, mountains, occasion, pulse } from './common';

const coal = 0x332332;
const lava = 0xff4d0b;
const shard: V = [0, 0, -0.83];
const crater: V = [-6.78, 1.15, 13.83];
const foundry = {
  ...regions[RegionId.AshenFoundry],
  stone: 0x652327,
  trim: 0x9e4439,
  roof: 0x302339,
  light: 0xff7814,
};

function wreck(s: Sculpt) {
  for (const d of sides) {
    s.group(T(0.81 * d, 0.55, 0, 0, 0, PI / 2), () => {
      s.hoop(O, 0.61, 0.096, 0x532c23, Mat.Wood, 14, 4);
      for (let i = 0; i < 6; i++)
        s.rod(O, [0.61 * cos((i * PI) / 3), 0, 0.61 * sin((i * PI) / 3)], 0.044, 0x69372b, Mat.Wood);
    });
    s.rod([d * 0.68, 0.63, -0.7], [d * 0.68, 1.86, 0], 0.112, 0x613a31, Mat.Wood);
    s.rod([d * 0.68, 0.68, 0.8], [d * 0.68, 1.86, 0], 0.112, 0x613a31, Mat.Wood);
    s.box([d * 0.68, 0.56, 0], [0.2, 0.26, 2.4], 0x592c27, Mat.Wood, 0.045);
  }
  s.rod([-1, 1.91, 0], [1, 1.91, 0], 0.106, 0x3e2734, Mat.Metal);
  s.rod([0, 2.53, -1.62], [0, 1.18, 1.89], 0.096, 0x763528, Mat.Wood, 0.184);
  s.box([0, 1.17, 1.84], [0.69, 0.69, 0.68], 0x5e3b39, Mat.Stone, 0.067);
}

function rim(s: Sculpt) {
  ledge(s, coal);
  for (const d of sides) {
    for (let i = 0; i < 5; i++) {
      const x = d * (3.46 + 0.52 * i);
      s.group(T(x, 0, 0.91 + 0.57 * i, 2 * i, 0, -d * 0.23), () => {
        s.crystal(O, 0.417, 1.8 + i * 0.67, coal, Mat.Stone);
        s.crystal([0, 0, -0.271], 0.128, 1.37 + i * 0.58, lava, Mat.Hot);
      });
    }
  }
}

function caldera(s: Sculpt) {
  s.group(T(5.43, -3.3, 9.33, 0.24, 0, 0, 0.753), () => castle(s, foundry, 981, false));
  const rng = random(33);
  for (let i = 0; i < 33; i++) {
    const x = (i - 16) * 2.1;
    const h = 7.6 + 3.1 * rng();
    rockSpire(s, [x, -11, 11 + rng() * 6], 2.7, h, 0x693334, false, i);
    boulder(s, [x, -5.7, 1 + rng() * 7], 2.91, coal, i);
  }
  s.lathe(
    crater,
    [
      [-9.5, 12],
      [-4.7, 7.8],
      [-1.3, 2.65],
      [0.27, 1.78],
      [0.1, 1.28],
    ],
    0x461e2b,
    Mat.Stone,
    17,
    false,
    true,
    0xaa3019,
  );
  s.hoop([crater[0], crater[1] + 0.244, crater[2]], 1.644, 0.11, 0xff6821, Mat.Lava, 19, 4);
  for (let i = 0; i < 7; i++) {
    const x = crater[0] + (i - 3) * 0.46;
    s.patch(
      2,
      23,
      (u, v) => [
        x + (i - 3) * 2.31 * v + 0.29 * sin(19 * v + i) * v + u * (0.1 + v * 0.37),
        1.365 - v * 7.1,
        12.21 - v * 8.15,
      ],
      lava,
      Mat.Lava,
    );
  }
  s.cylinder([0, -6.84, 4], 32, 0.47, 0xff6821, Mat.Lava, 31);
  for (const d of sides) {
    s.patch(
      6,
      23,
      (u, v) => [
        d * (0.36 + 4.75 * v + 1.26 * sin(7.5 * v) + u * (0.35 + v * 1.93)),
        -1.636 - v * 4.77,
        -1.14 - 5.67 * v,
      ],
      lava,
      Mat.Lava,
    );
    s.group(T(4.67 * d, -3.74, -0.71, 0.82 * d, -0.22, 0.51 * d), () => wreck(s));
  }
  s.lathe(
    [0, -1.53, -0.36],
    [
      [-7.39, 3.54],
      [-1.1, 2.78],
      [0, 1.521],
    ],
    coal,
    Mat.Stone,
    11,
  );
}

function vent(land: Landscape) {
  const { stage, time, lens, reaction, low } = land;
  const age = reaction?.age ?? 5;
  const heat = pulse(age, 3.6);
  stage.draw(
    'realm/slag',
    (s) => {
      s.crystal(O, 0.717, 2.33, 0xff7321, Mat.Hot, 6);
      for (let j = 0; j < 7; j++) {
        const a = (j * TAU) / 7;
        s.group(T(0.47 * sin(a), -0.184, 0.47 * cos(a), a, -0.239, 0), () => {
          s.crystal(O, 0.293, 2.25 - 0.16 * (j % 3), 0x381e31, Mat.Stone);
          s.rod([0, -0.414, 0.296], [0, 0.314, 0.239], 0.029, lava, Mat.Light, 0.009);
        });
      }
    },
    T(...shard, time * 0.196, -0.089, -0.167),
  );
  land.target(shard, 1.057);
  halo(stage, lens, [0, 0, -1.51], 1.84 + heat * 0.92, lava, 0.33 + 0.51 * heat);
  if (reaction) burst(land, [0, 0.64, -0.91], age / 2.54, 1.23, 0xff9822);
  if (!land.still && heat > 0.042) {
    for (let i = 0; i < (low ? 7 : 29); i++) {
      const f = (age * 0.823 + i * 0.613) % 1;
      mote(
        stage,
        [sin(6.11 * i) * f * 1.74, 0.48 + f * 2.39, -1.41 + f * cos(i * 4.77)],
        0.048,
        0xffbb29,
        heat * (1 - f),
        3.7,
      );
    }
  }
}

function smoke(land: Landscape) {
  const { stage, time, low } = land;
  for (let i = 0; i < (low ? 7 : 16); i++) {
    const f = (i * 0.2427 + time * 0.117) % 1;
    const p = lerp(crater, [-2.97, 8.96, 13.23], f);
    p[0] += 0.514 * sin(i * 2.519 + time * 0.456) + 0.36 * cos(f * 8.15);
    p[2] += 0.439 * cos(i * 7.493);
    stage.draw(
      'realm/plume',
      (s) => s.ring(O, 1, 1, 0xffffff, Mat.Plume, 12),
      T(...p, 0, PI / 2, time * 0.341 + i, 1.58 + f * 3.86),
      blend(0xff650c, 0x493138, clamp(f * 3.746)),
      clamp(f * 27) * (1 - f) * 0.73,
      'translucent',
    );
  }
  halo(stage, land.lens, crater, 3.9, lava, 0.81);
  const event = occasion(land, 13, 3.13, 182);
  if (event >= 0) burst(land, crater, event, 3.273, 0xff501d);
  const dragon = occasion(land, 51, 10.36, 294);
  if (dragon >= 0) {
    const mob = exhibitEnemy(EnemyId.Wyvern, false, PI / 2);
    Object.assign(mob, { id: -81, x: -24 + 48 * dragon, y: 2.55 + 0.779 * sin(dragon * TAU), z: 17 });
    drawEnemy(stage, mob, land.env, land.lens, { scale: 1.55 });
  }
}

export const ember: Realm = {
  mood: {
    ...foundry.mood,
    sun: [0.386, 0.224, 0.933],
    key: [1.53, 0.488, 0.189],
    horizon: [1.27, 0.159, 0.044],
    ambient: [0.39, 0.164, 0.237],
    zenith: [0.084, 0.007, 0.038],
    fog: [0.46, 0.06, 0.032],
    density: 0.018,
    near: 12,
    clouds: 0.91,
    stars: 0,
  },
  dust: 0xff9a34,
  frame: rim,
  draw(land) {
    mountains(land.horizon, 'ash', 0x773238);
    land.stage.draw('realm/caldera', caldera);
    vent(land);
    smoke(land);
    for (const d of sides) fire(land.stage, land.lens, [4.61 * d, -3.17, -1.254], land.time, 1.57, land.low);
  },
};
