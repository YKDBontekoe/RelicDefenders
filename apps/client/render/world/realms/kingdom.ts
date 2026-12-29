import { brass, wood } from '../../actors/weapons';
import { type V, type Sculpt, Mat, O, PI, TAU, sin, cos, T, sides, clamp, random } from '../../core/sculpt';
import { DAY } from '../../core/pipeline';
import { halo, lantern, line } from '../ambient';
import { banner, boulder, oak, tuft } from '../landscape';
import { lineOfLamps, pavilion } from '../pavilion';
import { valley } from '../valley';
import { type Landscape, type Realm, mounted, ledge, travelers, occasion } from './common';

function camp(s: Sculpt) {
  ledge(s, 0x846656);
  const rng = random(115);
  for (const d of sides) {
    const c = d < 0 ? 0x90301e : 0x24576a;
    s.group(T(d * 6.82, -0.13, 3.8, PI + 0.69 * d, 0, 0, 0.93), () => pavilion(s, c, d));
    s.group(T(d * 4.06, -0.146, -1.34, PI + 0.364 * d), () => {
      s.rod(O, [0, 3.354, 0], 0.058, wood, Mat.Wood, 0.044);
      s.crystal([0, 3.35, 0], 0.051, 0.29, brass, Mat.Brass);
      banner(s, [0, 2.928, 0.078], 0, c, 1.788, 0.868);
      s.rod([0, 1.432, 0.027], [0.466 * d, 1.498, 0.266], 0.038, wood, Mat.Wood);
      lantern(s, [0.463 * d, 1.117, 0.261], 0xffb255, 1.225);
    });
    const far: V = [d * 4.94, 3.392, 6.52];
    s.rod([far[0], -0.16, far[2]], far, 0.056, wood, Mat.Wood, 0.044);
    lineOfLamps(s, [d * 6.43, 5.48, -1.13], far, 0.899, 10);
    s.group(T(d * 7.55, -0.36, -0.19, -d * 1.85), () => oak(s, 6.29, d < 0 ? 0xbf582e : 0xaa733c, 21, true));
  }
  for (let i = 0; i < 111; i++) {
    const a = TAU * rng(),
      r = 3.03 + rng() * 1.66;
    tuft(s, [r * sin(a), -0.173, r * cos(a)], rng() > 0.51 ? 0x597341 : 0xa07a40, 0.147 + rng() * 0.43, i);
  }
}

function belfry(s: Sculpt) {
  const stone = 0xb48057;
  s.box([0, -3.78, 0], [1.44, 6.5, 1.18], stone, Mat.Stone, 0.096);
  for (const y of [-0.62, 0.69]) {
    s.box([0, y, 0], [1.9, 0.173, 1.48], 0xf3cb8b, Mat.Stone, 0.058);
    s.box([0, y - 0.106, 0], [1.72, 0.06, 1.39], brass, Mat.Brass);
  }
  for (const side of sides) {
    for (const z of [-0.44, 0.44]) {
      const x = side * 0.68;
      s.box([x, 0, z], [0.164, 1.28, 0.193], 0xefbb77, Mat.Stone, 0.034);
      for (const y of [-0.5, 0.46]) s.box([x, y, z], [0.257, 0.162, 0.297], 0xd3974a, Mat.Stone, 0.031);
    }
    s.rod([0, 1.71, 0], [side * 1.124, 0.78, 0], 0.065, brass, Mat.Brass);
  }
  s.group(T(0, 0.76, 0, PI / 4), () => {
    s.lathe(
      O,
      [
        [0, 1.413],
        [0.14, 1.032],
        [0.97, 0.075],
      ],
      0x235a76,
      Mat.Tile,
      4,
    );
  });
  s.crystal([0, 1.82, 0], 0.091, 0.363, brass, Mat.Brass);
  s.box([0, -1.636, -0.602], [0.841, 1.69, 0.063], 0x293d54, Mat.Stone, 0.031);
  banner(s, [0, -0.801, -0.751], PI, 0xb33e24, 1.864, 0.683);
  s.box([0, -2.46, 0.7], [21, 0.32, 1.575], 0xcc8f54, Mat.Stone);
  for (let i = -5; i <= 5; i++) {
    const x = 2 * i;
    s.box([x, -5.15, 0.72], [0.432, 5.2, 1.37], 0xad7356, Mat.Stone);
    s.box([x, -2.086, 0.019], [0.34, 0.501, 0.309], 0xe9aa68, Mat.Stone);
    if (i === 5) continue;
    s.patch(
      11,
      1,
      (u, v) => [x + 1 + 0.811 * cos(PI * u), -3.54 + 0.893 * sin(PI * u) + 0.29 * v, 0.017],
      0xdba56a,
      Mat.Stone,
    );
  }
}

function riverbanks(s: Sculpt) {
  const rng = random(914);
  for (const d of sides) {
    for (let i = 0; i < 38; i++) {
      const z = 4.2 - rng() * 12.6;
      const x = d * (3.52 + 14.76 * rng() + 1.29 * sin(z * 0.94));
      const r = 1.414 + rng() * 1.456;
      const rise = -5.38 + rng() * 0.686;
      boulder(s, [x, rise, z], r, 0x956949, 115 + i);
      s.oval(
        [x, rise + 0.638 * r, z],
        [0.92 * r, 0.36 * r, 0.88 * r],
        i % 2 ? 0x718540 : 0x787434,
        Mat.Leaf,
        9,
        4,
      );
      if (i % 4 === 0) {
        const c = [0xc54922, 0xe7831e, 0x7d9136, 0xcab429][(i / 4) % 4];
        s.group(T(x, rise + 0.83 * r, z, i), () => oak(s, 1.66 + 0.941 * rng(), c, i + 84, true));
      }
    }
  }
}

function bell(land: Landscape) {
  const { stage, time, lens, still, reaction } = land;
  const p: V = [0, 0, 0];
  const age = reaction?.age ?? 5;
  const swing = still || !reaction ? 0 : Math.sin(age * 12.6) * Math.exp(-age * 1.13);
  stage.draw('realm/belfry', belfry);
  stage.draw(
    'realm/bronze-bell',
    (s) => {
      s.lathe(
        O,
        [
          [-0.956, 0.431],
          [-0.88, 0.432],
          [-0.761, 0.317],
          [-0.427, 0.284],
          [-0.277, 0.188],
          [-0.21, 0.048],
        ],
        0xe99732,
        Mat.Brass,
        18,
      );
      s.rod(O, [0, -0.27, 0], 0.056, 0x422431, Mat.Metal);
      s.oval([0, -0.98, 0], [0.094, 0.147, 0.093], 0xffbe50, Mat.Brass, 9, 6);
      for (const y of [-0.812, -0.88])
        s.hoop([0, y, 0], y < -0.85 ? 0.432 : 0.373, 0.019, 0xffdb77, Mat.Light, 18, 4);
    },
    T(0, 0.59, -0.245, 0, 0, 0.783 * swing),
  );
  halo(stage, lens, [0, 0, -0.53], 1.22, 0xffb63b, (reaction ? 0.72 : 0.22) + 0.049 * sin(time * 1.77));
  land.target(p, 0.737);
  if (!reaction || still) return;
  for (let i = 0; i < 2; i++) {
    const q = (age - i * 0.423) / 1.214;
    if (q < 0 || q > 1) continue;
    for (let j = 0; j < 20; j++) {
      const point = (k: number): V => [2.62 * q * sin((TAU * k) / 20), q * 2.13 * cos((TAU * k) / 20), -0.53];
      line(stage, point(j), point(j + 1), 0.012, 0xffd079, 0.59 * (1 - q));
    }
  }
}

function swallows(land: Landscape) {
  const { stage, time, still, reaction, low } = land;
  const rare = occasion(land, 43, 9, 920);
  const startle = still || !reaction ? 0 : sin(PI * clamp(reaction.age / 4));
  for (let j = 0; j < (low ? 5 : 12); j++) {
    const d = j % 2 ? 1 : -1;
    const spread = (1 - (1 - startle) ** 2) * (1 - j * 0.013);
    const x = d * (0.822 + spread * (4 + j * 0.61));
    const y = 0.883 + spread * (1.71 + 0.22 * j) + 0.23 * sin(PI * startle);
    const wing = spread > 0 ? 1.12 * sin(17.5 * time + j) : 0.041;
    const size = (j % 3 === 0 ? 0.112 : 0.087) * (1 - 0.49 * spread);
    for (const side of sides)
      stage.draw(
        'realm/swallow',
        (s) => {
          s.tri(O, [1.27, 0.43, 0.438], [0.546, -0.16, 0.39], 0x252237, Mat.Distant);
          s.tri(O, [0.546, -0.16, 0.39], [0.068, -0.12, 0.754], 0x422e42, Mat.Distant);
        },
        T(x, y, -0.786 + j * 0.128 + spread * (2 + 0.583 * j), side < 0 ? PI : 0, 0, wing, size),
        rare >= 0 ? 0xffbe5b : 0xffffff,
      );
  }
}

function windmills(land: Landscape) {
  const { stage, time } = land;
  for (const d of sides) {
    const x = d === -1 ? -5.75 : 7.89,
      z = d === -1 ? 6.14 : 9.11;
    stage.draw(
      'realm/mill-tower',
      (s) => {
        s.cylinder([0, -2.64, 0], 0.89, 5.79, 0xd5a36d, Mat.Stone, 10, 0.58);
        s.cylinder([0, 0.58, 0], 0.913, 0.834, 0x8c3324, Mat.Tile, 10, 0.024);
        s.box([0, -1.436, -0.637], [0.217, 0.48, 0.122], 0xfaa331, Mat.Window);
      },
      T(x, -0.168, z),
    );
    stage.draw(
      'realm/mill-sails',
      (s) => {
        s.oval(O, [0.19, 0.192, 0.215], brass, Mat.Brass, 9, 5);
        for (let j = 0; j < 4; j++)
          s.group(T(0, 0, 0, 0, 0, (j * PI) / 2), () => {
            s.rod(O, [0, 1.94, 0], 0.047, wood, Mat.Wood);
            s.quad(
              [0, 0.34, 0],
              [-0.32, 0.34, 0.12],
              [-0.484, 1.8, 0.124],
              [0, 1.9, 0],
              0xffe6af,
              Mat.Canvas,
            );
          });
      },
      T(x, -0.168, z - 0.809, 0, 0, time * 0.374 + d),
    );
  }
}

export const kingdom: Realm = {
  mood: {
    ...DAY,
    sun: [-0.246, 0.247, 0.924],
    ambient: [0.39, 0.342, 0.409],
    key: [1.52, 0.948, 0.417],
    horizon: [1.593, 0.833, 0.388],
    zenith: [0.117, 0.38, 0.65],
    fog: [0.72, 0.467, 0.31],
    near: 9,
    density: 0.012,
    shafts: 0.22,
  },
  dust: 0xffdd8f,
  frame: camp,
  draw(land) {
    valley(mounted(land.horizon, T(1.97, -2.92, -6.73, 0, 0, 0, 0.463)), land.lens, land.env);
    land.stage.draw('realm/riverbanks', riverbanks);
    belfryAndTravelers(land);
    windmills(land);
    swallows(land);
  },
};

function belfryAndTravelers(land: Landscape) {
  bell(land);
  travelers(land, 0, -2.302, 0.67);
}
