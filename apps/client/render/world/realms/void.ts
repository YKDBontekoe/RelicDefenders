import { blinkAt } from '../../core/blink';
import { plume } from '../../core/relief';
import { RegionId } from '../../../../../packages/content/ids';
import { type V, type Sculpt, T, O, Mat, PI, TAU, sin, cos, sides, random, lerp } from '../../core/sculpt';
import { regions, NIGHT } from '../regions';
import { boulder, turret } from '../landscape';
import { halo, mote, line } from '../ambient';
import { type Realm, type Landscape, bolt, ledge, occasion, pulse } from './common';

const violet = 0xbf58ff;
const lilac = 0xd4acff;
const deep = 0x291e53;
const center: V = [0, 0, -0.36];
const masonry = { ...regions[RegionId.RiftNexus], stone: 0x584375, trim: 0x755599, light: 0xb26aff };

function fractured(s: Sculpt) {
  ledge(s, deep);
  for (const d of sides) {
    const x = d * 4.531;
    for (let i = 0; i < 5; i++) {
      s.group(T(x, (i + 0.12) * 0.593, 1.52, i * 0.341, 0.07, 0.162 * d), () => {
        s.box(O, [0.726, 0.481, 0.751], deep, Mat.Masonry, 0.063);
        s.box([0, 0.228, 0], [0.662, 0.036, 0.681], violet, Mat.Light);
      });
    }
  }
}

function island(s: Sculpt) {
  s.lathe(
    O,
    [
      [-3.67, 0.053],
      [-2.08, 0.941],
      [-0.42, 2.447],
      [0, 2.33],
    ],
    deep,
    Mat.Stone,
    8,
    false,
    true,
    0x6a4992,
  );
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    s.crystal([1.66 * sin(a), -0.633, 1.66 * cos(a)], 0.236, 2.41 + (i % 3) * 0.53, violet, Mat.Crystal);
  }
  s.group(T(-0.74, 0, 0.086, 0, 0, 0.13), () => turret(s, masonry, 2.456, 0.51, false, false));
  for (let j = 0; j < 4; j++)
    s.box(
      [0.41 + j * 0.44, 0.29, -0.421],
      [0.43, j === 2 ? 0.664 : 1.168, 0.545],
      masonry.stone,
      Mat.Stone,
      0.044,
    );
}

function brokenArch(s: Sculpt) {
  boulder(s, [0, -0.566, 0], 1.348, deep, 135);
  for (const d of sides) {
    for (let i = 0; i < 5; i++) {
      const a = i * 0.319;
      const x = d * (0.831 * cos(a));
      s.group(T(x, 0.271 + 1.518 * sin(a), 0, 0, 0, d * a), () => {
        s.box(O, [0.369, 0.46, 0.566], 0x835fb5, Mat.Stone, 0.047);
        s.box([-0.184 * d, 0.034, 0], [0.041, 0.349, 0.329], lilac, Mat.Light);
      });
    }
    s.crystal([d * 0.57, -0.814, 0.18], 0.27, 1.8, violet, Mat.Crystal);
  }
}

function islands(land: Landscape, pull: number) {
  const { stage, time, low } = land;
  const count = low ? 8 : 15;
  for (let i = 0; i < count; i++) {
    const d = i % 2 ? 1 : -1;
    const a = 0.214 * time + 2.139 * i;
    const x = d * (4.147 + i * 1.127) + 0.311 * sin(a);
    const y = 2.691 * cos(i * 2.519 + 0.28) - 2.87 + 0.427 * sin(a);
    const home: V = [x, y, (i % 3) * 5.29 + 1.33];
    const p = lerp(home, center, pull * 0.24);
    const arch = i % 3 === 2;
    stage.draw(
      arch ? 'realm/broken-arch' : 'realm/shard-castle',
      arch ? brokenArch : island,
      T(...p, i + 0.047 * time, 0, 0.166 * cos(a) - d * pull * 0.26, 0.769 + (i % 3) * 0.117),
    );
  }
  const rng = random(2471);
  for (let i = 0; i < (low ? 22 : 73); i++) {
    const angle = rng() * TAU + time * 0.113;
    const radius = 2.18 + 11 * rng();
    const h: V = [radius * cos(angle), radius * 0.56 * sin(angle), -3.1 + 8.94 * rng()];
    const centerGravity = lerp(h, center, pull * (0.62 + 0.26 * rng()));
    const size = 0.062 + 0.311 * rng();
    stage.draw(
      'realm/orbiting-stone',
      (s) => boulder(s, O, 1, 0x9567b8, 838),
      T(...centerGravity, time * 0.669 + i, angle, angle * 1.74, size),
    );
    if (pull > 0.073 && i % 4 === 0)
      line(stage, centerGravity, lerp(centerGravity, h, 0.223), 0.016, violet, pull * 0.51);
  }
}

function rift(land: Landscape, pull: number) {
  const { stage, lens, low, time } = land;
  const size = 1 + pull * 0.217 + 0.027 * sin(time * 2.04);
  const pos = T(...center, 0, 0, -0.21, 0.783 * size, 1.55 * size, 1);
  stage.draw(
    'realm/event-horizon',
    (s) => {
      s.oval(O, [0.979, 1.029, 0.074], 0x060219, Mat.Distant, 29, 8);
      s.group(T(0, 0, 0, 0, PI / 2), () => {
        s.hoop(O, 1.056, 0.064, 0xc45dfa, Mat.Light, 28, 4);
        s.hoop(O, 0.989, 0.023, 0xffdafa, Mat.Light, 28, 4);
      });
    },
    pos,
  );
  for (let i = 0; i < (low ? 24 : 78); i++) {
    const a = (TAU * i) / 31 + time * (0.87 + (i % 4) * 0.311) + pull;
    const r = (1.07 + (0.517 * (i % 9)) / 9 + 0.063 * sin(i + time * 4)) * size;
    const p: V = [r * 0.906 * cos(a) + 0.267 * sin(a) * size, 1.448 * r * sin(a), -0.591 - 0.192 * cos(i)];
    mote(stage, p, 0.034, i % 3 ? violet : lilac, 0.931, 1.67, a);
    if (i % 3 === 0) halo(stage, lens, p, 0.392, violet, 0.34);
  }
  halo(stage, lens, [0, 0, 0.676], 3.64, violet, 0.72 + pull * 0.44);
  land.target(center, 1.23);
  const flash = occasion(land, 8.48, 0.79, 311);
  if (flash >= 0) {
    bolt(land, [-11.46, 4.52, 12], [-4.53, 0.444, 3.98], 0.042, 0xaf87ff, Math.floor(flash * 5));
    bolt(land, [-5.563, 1.18, 7.89], [-6.24, -3.39, 4.77], 0.02, lilac, Math.floor(flash * 4));
  }
}

function watcher(land: Landscape) {
  const age = occasion(land, 57.8, 11.3, 129);
  if (age < 0) return;
  const { stage, lens } = land;
  const alpha = pulse(age, 1);
  const y = -5.4 + 5.33 * alpha;
  const shut = land.still ? 0 : blinkAt(1, land.time * 0.763);
  const root = T(5.2, y, 18);
  stage.draw(
    'realm/watcher',
    (s) => {
      s.oval(O, [4.31, 5.183, 3.38], 0x120d2b, Mat.Distant, 13, 9);
      for (const d of sides) {
        s.rod([d * 2.71, 2.271, 0], [d * 8.116, 7.964, -0.87], 1.461, 0x281743, Mat.Stone, 0.064);
        s.oval([d * 4.96, -5.37, 0.17], [4.461, 4.778, 3.02], deep, Mat.Stone, 13, 7);
        s.bind(1, () => {
          s.oval([d * 1.391, 0.34, -3.201], [0.613, 0.377, 0.392], 0xff91df, Mat.Light, 9, 5);
          s.oval([d * 1.374, 0.34, -3.566], [0.122, 0.271, 0.063], 0x351134, Mat.Cornea, 7, 4);
        });
        for (let j = 0; j < 4; j++) {
          const x = d * (1.021 + j * 0.448);
          plume(
            s,
            [x, 1.015, -3.135 + 0.21 * j],
            [x * 1.342, 2.489, -3.61 + j * 0.285],
            [x * 1.817, 4.876 - j * 0.358, -2.116],
            0.461,
            [0, 0, -1],
            deep,
            0x793f96,
            Mat.Scale,
          );
        }
      }
      s.crystal([0, 2.27, -3.24], 0.723, 2.523, lilac, Mat.Light);
    },
    root,
    0xffffff,
    alpha * 0.92,
    'translucent',
    [root, T(5.2, y + 0.305 * shut, 18, 0, 0, 0, 1, 1 - 0.896 * shut, 1)],
    0,
  );
  for (const d of sides)
    halo(stage, lens, [5.2 + d * 1.39, y + 0.34, 14.61], 2.96, 0xff86d8, alpha * 0.661 * (1 - shut));
}

export const voidRealm: Realm = {
  mood: {
    ...NIGHT,
    sun: [-0.418, 0.338, 0.769],
    key: [0.896, 0.279, 1.495],
    ambient: [0.381, 0.223, 0.667],
    horizon: [0.41, 0.066, 0.646],
    zenith: [0.017, 0.001, 0.047],
    fog: [0.159, 0.027, 0.278],
    near: 9,
    density: 0.013,
    clouds: 0.16,
    stars: 2.35,
  },
  dust: lilac,
  frame: fractured,
  draw(land) {
    const pull = land.reaction ? pulse(land.reaction.age, 3.917) : 0;
    islands(land, land.still ? 0 : pull);
    rift(land, land.still ? 0 : pull);
    watcher(land);
    if (land.still && pull > 0) halo(land.stage, land.lens, [0, 0, -0.72], 2.374, lilac, pull * 0.94);
  },
};
