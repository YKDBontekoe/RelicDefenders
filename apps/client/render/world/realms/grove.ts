import {
  multiply,
  type V,
  type Sculpt,
  T,
  O,
  Mat,
  PI,
  TAU,
  sin,
  cos,
  random,
  sides,
  blend,
  tint,
} from '../../core/sculpt';
import { blinkAt } from '../../core/blink';
import { plume } from '../../core/relief';
import { boulder, oak, tuft } from '../landscape';
import { halo, mote } from '../ambient';
import { NIGHT } from '../regions';
import { type Landscape, type Realm, ledge, occasion, pulse } from './common';

const bark = 0x342239;
const gold = 0xe2b76b;
const glow = 0x81ffcd;
const garland = [0x3fc5fa, 0xd66efc, 0x4ce4be];
const cluster: V[] = [
  [-1.95, -0.442, -0.461],
  [0, 0.16, 0],
  [1.969, -0.267, -0.426],
];

function cap(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.22, 0.267],
      [-0.118, 0.75],
      [0, 1.078],
      [0.173, 0.986],
      [0.487, 0.68],
      [0.681, 0.285],
      [0.699, 0.03],
    ],
    0x93d8ff,
    Mat.Crystal,
    22,
    false,
    true,
    0xe9feff,
  );
  s.hoop(O, 1.084, 0.039, 0xffffff, Mat.Light, 24, 4);
  for (let i = 0; i < 17; i++) {
    const a = (TAU * i) / 17;
    const r = i % 2 ? 0.619 : 0.866;
    s.rod([0, -0.27, 0], [0.989 * sin(a), -0.058, 0.989 * cos(a)], 0.025, 0xe1e7ff, Mat.Light, 0.008, 4);
    s.oval([r * sin(a), i % 2 ? 0.479 : 0.248, r * cos(a)], [0.079, 0.072, 0.089], 0xffffff, Mat.Light, 7, 4);
  }
}

function stem(s: Sculpt) {
  s.lathe(
    O,
    [
      [-3.72, 0.57],
      [-2.81, 0.385, 0.429, 0.183],
      [-1.1, 0.238, 0.253, 0.159],
      [-0.541, 0.313],
      [-0.14, 0.471],
    ],
    0x65508a,
    Mat.Fur,
    12,
    false,
    true,
    0xefbea3,
  );
  s.lathe(
    O,
    [
      [-0.67, 0.511],
      [-0.481, 0.296],
    ],
    0xa085b4,
    Mat.Cloth,
    11,
    false,
    false,
    0xf5c4db,
  );
}

function moss(s: Sculpt) {
  ledge(s, 0x2c5e53);
  const rng = random(33);
  for (const d of sides) {
    s.group(T(5.43 * d, -0.17, 0.41, 1.6 * d), () => oak(s, 6.51, 0x296458, d + 219, true));
    for (let i = 0; i < 4; i++) {
      const size = 0.17 + 0.052 * i;
      s.group(
        T((3.22 + i * 0.309) * d, size * 2.731 - 0.073, -1.23 + 0.864 * i, i, 0, 0.107 * d, size),
        () => {
          stem(s);
          s.hue(garland[i % 3], () => cap(s));
        },
      );
    }
  }
  for (let i = 0; i < 86; i++) {
    const a = TAU * rng(),
      r = 3.155 + 1.336 * rng();
    tuft(s, [r * sin(a), -0.16, r * cos(a)], i % 2 ? 0x31854b : 0x679845, 0.68 * rng(), i);
  }
}

function forestFloor(s: Sculpt) {
  const rng = random(247);
  for (let i = 0; i < 93; i++) {
    const x = (i - 46) * 0.496;
    const z = -5.747 + 6.258 * rng();
    const y = -4.186 + 0.729 * cos(0.72 * x) + 0.86 * rng();
    const r = 1.006 + 1.026 * rng();
    boulder(s, [x, y, z], r, 0x354849, 179 + i);
    s.oval(
      [x, y + 0.562 * r, z],
      [1.038 * r, 0.481 * r, 0.99 * r],
      i % 3 ? 0x2d7645 : 0x44954f,
      Mat.Leaf,
      8,
      4,
    );
    for (let j = 0; j < 3; j++) {
      const top: V = [x + rng() * r - 0.5 * r, y + 0.963 * r, z + rng() * r - 0.5 * r];
      tuft(s, top, 0x7cb669, 0.54 + 0.376 * rng(), i * 3 + j);
      if (i % 3) continue;
      const h = 0.223 + 0.341 * rng();
      const q: V = [top[0] + 0.077, top[1] + h, top[2]];
      s.rod(top, q, 0.056, 0xb9988d, Mat.Cloth, 0.047, 5);
      s.oval(q, [0.197, 0.113, 0.195], garland[(i % 2) + (j % 2)], Mat.Crystal, 7, 4);
    }
  }
}

function ruins(s: Sculpt) {
  const stone = 0x496569;
  const moss = 0x2e7555;
  s.box([0, -5.23, 8], [74, 2.53, 23], moss, Mat.Stone);
  forestFloor(s);
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) * 3.69;
    const h = 4.311 + 1.58 * cos(i * 5.45);
    s.box([x, h / 2 - 3.59, 6.38], [1.339, h, 1.297], stone, Mat.Stone, 0.097);
    s.box([x, h - 3.59, 6.38], [1.729, 0.371, 1.642], 0x758674, Mat.Stone, 0.083);
    s.oval([x, h - 3.36, 6.38], [0.981, 0.251, 0.981], moss, Mat.Leaf, 9, 5);
    for (let j = 0; j < 3; j++) {
      const y = h - 4.342 - j * 0.896;
      s.group(T(x, y, 5.699, 0, 0, PI / 4), () => {
        s.box(O, [0.43, 0.43, 0.047], 0x142143, Mat.Stone, 0.019);
        s.rod([-0.183, -0.121, -0.052], [0.122, 0.122, -0.052], 0.032, glow, Mat.Light);
        s.rod([-0.177, 0.138, -0.052], [0.135, 0.021, -0.052], 0.026, glow, Mat.Light);
      });
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (PI * (i + 0.5)) / 12;
    if (i === 2 || i === 9 || i === 10) continue;
    s.group(T(5.3 * cos(a), 5.11 * sin(a) - 2.34, 4.32, 0, 0, a), () => {
      s.box(O, [0.847, 1.357, 0.95], stone, Mat.Stone, 0.068);
      s.box([-0.254, 0, -0.487], [0.06, 1.177, 0.048], glow, Mat.Light);
      if (i % 3 === 0) s.oval([0.392, 0.32, 0.13], [0.276, 0.726, 0.581], moss, Mat.Leaf, 8, 4);
    });
  }
}

function bloom(land: Landscape, p: V, i: number) {
  const { stage, reaction, lens, still, low } = land;
  const size = i === 1 ? 1.047 : 0.743;
  const age = reaction ? reaction.age - ((i - reaction.target + 3) % 3) * 0.42 : -1;
  const energy = pulse(age, 2.649);
  stage.draw('realm/stem', stem, T(...p, i, 0, 0, 1, 1.04 + p[1] * 0.26, 1));
  stage.draw(
    'realm/mushroom',
    cap,
    T(...p, i, -0.12, (i - 1) * 0.101, size),
    blend(garland[i], 0xffffc5, energy),
  );
  halo(stage, lens, [p[0], p[1] - 0.074, p[2] - 0.658], size * 1.65, garland[i], 0.32 + energy * 0.93);
  land.target([p[0], p[1] + 0.139, p[2]], size);
  if (still || energy < 0.003) return;
  for (let j = 0; j < (low ? 12 : 42); j++) {
    const a = j * 2.071 + age * 0.913;
    const r = (0.17 + (0.842 * (j % 9)) / 9) * (1 + age * 0.628);
    mote(
      stage,
      [p[0] + sin(a) * r, p[1] + age * (0.66 + (j % 8) * 0.183), p[2] + cos(a) * r],
      0.038,
      j % 2 ? 0xffef99 : garland[i],
      energy,
      1.469,
    );
  }
}

function sprites(land: Landscape) {
  const { stage, lens, time, low } = land;
  const rare = occasion(land, 32, 8, 911);
  for (let i = 0; i < (rare >= 0 ? 5 : 2); i++) {
    const a = time * 0.714 + 2.416 * i;
    const p: V = [3.78 * cos(a), 0.417 + 0.68 * sin(a * 2.9), -1.11 + sin(a)];
    const scale = i >= 2 ? pulse(rare, 1) : 1;
    const c = i < 2 ? glow : 0xffe993;
    const root = T(...p, cos(a), 0, 0.144 * sin(a * 2), scale);
    const blink = land.still ? 0 : blinkAt(i, time);
    const eyes = multiply(root, T(0, 0.011 * blink, 0, 0, 0, 0, 1, 1 - 0.917 * blink, 1));
    stage.draw(
      'realm/sprite',
      (s) => {
        s.oval(O, [0.101, 0.145, 0.11], 0xddffec, Mat.Crystal, 9, 5);
        for (const d of sides) {
          s.bind(1, () => {
            s.oval([d * 0.044, 0.012, -0.099], [0.018, 0.028, 0.018], bark, Mat.Cornea, 8, 4);
            s.oval([d * 0.044 + 0.006, 0.021, -0.115], [0.005, 0.005, 0.004], 0xffffff, Mat.Light, 5, 3);
          });
          plume(
            s,
            [0, 0.115, 0],
            [d * 0.087, 0.161, 0.01],
            [d * 0.134, 0.218, 0.051],
            0.043,
            [0, 0, -1],
            0x389865,
            0xc0fb6c,
            Mat.Leaf,
          );
          s.oval([d * 0.064, -0.037, -0.081], [0.019, 0.009, 0.007], 0xfb9792, Mat.Paint, 7, 3);
        }
      },
      root,
      c,
      1,
      'opaque',
      [root, eyes],
      0,
    );
    for (const d of sides)
      stage.draw(
        'realm/sprite-wing',
        (s) => {
          plume(
            s,
            [0.046, 0.042, 0.039],
            [0.214, 0.163, 0.039],
            [0.362, 0.226, 0.137],
            0.083,
            [0, 0, -1],
            0x9beae6,
            0xffdcff,
            Mat.Light,
          );
          plume(
            s,
            [0.046, 0.041, 0.051],
            [0.192, 0.056, 0.048],
            [0.21, -0.076, 0.174],
            0.056,
            [0, 0, -1],
            0x9beae6,
            0xffdcff,
            Mat.Light,
          );
        },
        multiply(
          root,
          T(0, 0, 0, d * (0.374 * sin(19 * time + i) - 0.387), 0, 0.112 * cos(19 * time + i), d, 1, 1),
        ),
        c,
        0.783,
        'add',
      );
    halo(stage, lens, p, 0.48, c, 0.46 * scale);
  }
  for (let i = 0; i < (low ? 21 : 79); i++) {
    const a = i * 0.916 + time * 0.582;
    const p: V = [
      ((i * 4.85) % 18) - 9 + 0.54 * cos(a),
      -1.357 + 3.46 * sin(2.487 * i) + 0.29 * sin(2 * a),
      -6 + 10 * ((i * 0.623) % 1),
    ];
    const alpha = 0.51 + 0.4 * sin(3.21 * a);
    mote(stage, p, 0.03, 0xffff99, alpha);
    if (!low) halo(stage, lens, p, 0.226, 0xc3ff5e, alpha * 0.52);
  }
}

function canopy(land: Landscape) {
  const { stage, lens, time, low } = land;
  for (let i = -8; i <= 8; i++) {
    const x = i * 4.71;
    stage.draw(
      'realm/old-oak',
      (s) => oak(s, 13.725, 0x246e59, 123, true),
      T(x, -5.62, 13 + 2.59 * cos(i), i + 0.031 * sin(time * 0.726 + i), 0.014 * cos(i + time), 0, 1.067),
    );
    if (low || i % 2 === 0) continue;
    stage.draw(
      'realm/sunbeam',
      (s) =>
        s.patch(
          8,
          3,
          (u, v) => [u - 0.5, v * 13, 0],
          (u, v) => tint(0xffefae, sin(PI * u) * v),
          Mat.Mark,
        ),
      T(x, -6.27, 3, 0, 0, -0.471 + 0.023 * sin(time)),
      0xffeeac,
      0.19,
      'add',
    );
  }
  const p: V = [-3.286, -0.034 + 0.28 * sin(time), -3.132];
  stage.draw(
    'realm/relic',
    (s) => {
      s.crystal(O, 0.344, 1.077, glow);
      for (const d of sides)
        s.group(T(0, 0, 0, 0, 0.882, 0.521 * d), () => {
          s.hoop(O, 0.641, 0.031, gold, Mat.Brass, 16, 5);
          s.crystal([0, 0, 0.638], 0.077, 0.211, glow);
        });
    },
    T(...p, time * 0.408),
  );
  halo(stage, lens, p, 1.118, glow, 0.34);
}

export const grove: Realm = {
  mood: {
    ...NIGHT,
    sun: [0.415, 0.465, 0.772],
    key: [0.481, 1.165, 0.694],
    ambient: [0.194, 0.382, 0.331],
    horizon: [0.362, 0.897, 0.592],
    zenith: [0.014, 0.183, 0.129],
    fog: [0.029, 0.271, 0.204],
    density: 0.023,
    near: 11,
    shafts: 0.34,
    stars: 0.19,
  },
  dust: glow,
  frame: moss,
  draw(land) {
    land.stage.draw('realm/ruins', ruins);
    canopy(land);
    cluster.forEach((p, i) => bloom(land, p, i));
    sprites(land);
  },
};
