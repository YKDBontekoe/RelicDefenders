import type { Layout, Point } from '../../../../packages/content/layout';
import type { Snapshot } from '../../../../packages/sim/types';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import {
  type M,
  Mat,
  PI,
  type Sculpt,
  T,
  TAU,
  type V,
  clamp,
  cos,
  hypot,
  mix,
  multiply,
  sides,
  sin,
  tint,
} from '../core/sculpt';
import { contact } from './ambient';
import { type Animal, Herds, type Species } from './wildHerds';
import { fox, hare, smooth } from './waysideWildlife';

const ink = 0x2a2030;
const neck: V = [0, 1.07, 0.41],
  hips: V[] = [-1, 1].flatMap((z) => sides.map((x): V => [x * 0.145, 0.86, z * 0.34]));

function eyes(s: Sculpt, x: number, y: number, z: number, r: number) {
  for (const d of sides) {
    s.oval([d * x, y, z], [r, r * 1.15, r], ink, Mat.Cornea, 6, 4);
    if (s.detail)
      s.oval(
        [d * (x + r * 0.5), y + r * 0.4, z + r * 0.7],
        [r * 0.3, r * 0.3, r * 0.3],
        0xffffff,
        Mat.Paint,
        4,
        3,
      );
  }
}

/** Joint 1 is the neck. Joints 2 to 5 are the legs, back pair first. */
function deer(s: Sculpt, coat: number, pale: number, stag: boolean) {
  const dark = tint(coat, 0.62);
  s.oval([0, 0.97, -0.02], [0.225, 0.245, 0.5], coat, Mat.Fur, 10, 7);
  s.oval([0, 1, 0.27], [0.215, 0.25, 0.26], coat, Mat.Fur, 9, 6);
  s.oval([0, 0.83, 0.02], [0.17, 0.14, 0.4], pale, Mat.Fur, 8, 5);
  s.oval([0, 1.04, -0.45], [0.135, 0.15, 0.1], pale, Mat.Fur, 7, 5);
  s.rod([0, 1.1, -0.47], [0, 1.2, -0.64], 0.065, coat, Mat.Fur, 0.02, 6);
  if (s.detail)
    for (let i = 0; i < 10; i++) {
      const d = i % 2 ? 1 : -1;
      s.oval(
        [d * (0.15 + 0.012 * (i % 3)), 1.11 - 0.05 * (i % 3), -0.32 + 0.065 * i],
        [0.03, 0.022, 0.024],
        pale,
        Mat.Fur,
        5,
        3,
      );
    }
  s.bind(1, () => {
    s.rod([0, -0.1, -0.06], [0, 0.44, 0.2], 0.165, coat, Mat.Fur, 0.09, 8);
    s.rod([0, -0.12, 0.05], [0, 0.34, 0.24], 0.1, pale, Mat.Fur, 0.05, 6);
    s.oval([0, 0.52, 0.26], [0.115, 0.115, 0.16], coat, Mat.Fur, 9, 6);
    s.rod([0, 0.5, 0.33], [0, 0.43, 0.53], 0.085, coat, Mat.Fur, 0.05, 7);
    s.oval([0, 0.425, 0.53], [0.05, 0.045, 0.04], ink, Mat.Paint, 6, 4);
    eyes(s, 0.092, 0.545, 0.33, 0.03);
    for (const d of sides)
      s.group(T(0.09 * d, 0.59, 0.19, 0, -0.25, -1.05 * d), () => {
        s.oval([0, 0.12, 0], [0.058, 0.15, 0.028], coat, Mat.Fur, 7, 5);
        s.oval([0, 0.12, 0.018], [0.034, 0.1, 0.02], pale, Mat.Fur, 6, 4);
      });
    if (stag)
      for (const d of sides) {
        const bone = 0xe6cfa4;
        const beam: V[] = [
          [d * 0.05, 0.61, 0.21],
          [d * 0.15, 0.79, 0.1],
          [d * 0.29, 0.97, 0.07],
          [d * 0.29, 1.16, 0.15],
        ];
        s.line(beam, 0.026, bone, Mat.Skin, 5);
        s.rod(beam[1], [d * 0.13, 0.93, 0.27], 0.022, bone, Mat.Skin, 0.006, 5);
        s.rod(beam[2], [d * 0.41, 1.13, 0.01], 0.022, bone, Mat.Skin, 0.006, 5);
      }
  });
  for (const [i, [, top]] of hips.entries()) {
    const back = i < 2;
    s.bind(i + 2, () => {
      s.rod([0, 0.09, 0], [0, -0.4, back ? -0.07 : 0], back ? 0.125 : 0.095, coat, Mat.Fur, 0.05, 7);
      s.rod([0, -0.38, back ? -0.07 : 0], [0, 0.08 - top, 0.01], 0.047, dark, Mat.Fur, 0.034, 6);
      s.rod([0, 0.1 - top, 0.01], [0, -top, 0.035], 0.045, ink, Mat.Paint, 0.056, 6);
    });
  }
}

/** Joints 1 and 2 are the wings, 3 is the legs. */
function songbird(s: Sculpt, coat: number, tip: number) {
  s.oval([0, 0.3, 0], [0.145, 0.15, 0.29], coat, Mat.Feather, 9, 6);
  s.oval([0, 0.26, 0.09], [0.12, 0.12, 0.19], tint(coat, 1.13), Mat.Feather, 7, 5);
  s.oval([0, 0.46, 0.22], [0.112, 0.112, 0.125], coat, Mat.Feather, 8, 6);
  s.rod([0, 0.455, 0.32], [0, 0.43, 0.46], 0.042, 0xf0a13c, Mat.Paint, 0.006, 5);
  eyes(s, 0.083, 0.49, 0.275, 0.025);
  for (const x of [-0.07, 0, 0.07])
    s.quad(
      [x - 0.045, 0.32, -0.2],
      [x + 0.045, 0.32, -0.2],
      [x * 1.9 + 0.05, 0.27, -0.58 + Math.abs(x)],
      [x * 1.9 - 0.05, 0.27, -0.58 + Math.abs(x)],
      tip,
      Mat.Feather,
    );
  for (const [i, d] of sides.entries())
    s.bind(i + 1, () =>
      s.patch(
        s.detail ? 7 : 4,
        2,
        (u, v) => {
          const lift = sin(u * PI);
          const chord = (0.27 + 0.13 * lift) * (1 - u ** 3 * 0.8);
          return [
            d * 0.86 * u,
            0.06 * lift + 0.03 * sin(v * PI),
            0.13 + 0.07 * lift - u * u * 0.2 - v * chord,
          ];
        },
        (u, v) => (u > 0.68 || v > 0.8 ? tip : coat),
        Mat.Feather,
      ),
    );
  s.bind(3, () => {
    for (const d of sides) {
      s.rod([d * 0.055, 0.2, 0], [d * 0.055, 0.015, 0.02], 0.017, 0xd98a3a, Mat.Paint, 0.013, 4);
      s.rod([d * 0.055, 0.015, 0], [d * 0.06, 0.012, 0.11], 0.016, 0xd98a3a, Mat.Paint, 0.006, 4);
    }
  });
}

const recipes: Record<Species, (s: Sculpt, a: Animal) => void> = {
  deer: (s, a) => deer(s, a.coat, a.tip, a.stag),
  hare: (s, a) => hare(s, a.coat),
  fox: (s, a) => fox(s, a.coat),
  bird: (s, a) => songbird(s, a.coat, a.tip),
};

/** Slow nods between 0 and 1, held at both ends. */
const graze = (t: number, period: number) => smooth(0.5 + 1.4 * sin((t * TAU) / period));

function deerPose(a: Animal, root: M): M[] {
  const run = clamp((a.speed - 2.8) / 3);
  const feed = graze(a.age, 11) * (1 - a.alert) * clamp(1 - a.speed * 2);
  // Gathered, stretched and back again over one bound.
  const gait = a.stride * mix(1 / 1.15, 1 / 3.6, run) * TAU;
  const body = multiply(root, T(0, run * 0.24 * (0.5 + 0.5 * sin(gait)), 0, 0, run * 0.13 * cos(gait), 0));
  const swing = mix(clamp(a.speed * 1.4) * 0.34, 0.85, run);
  const head = T(
    ...neck,
    (0.2 * sin(a.age * 0.9) + 0.25 * sin(a.age * 0.37)) * (1 - run),
    2.25 * feed + run * 0.35 - 0.06 * a.alert + 0.05 * sin(a.age * 2.1),
    0,
  );
  return [
    body,
    multiply(body, head),
    ...hips.map((hip, i) => {
      const walk = sin(gait + (i === 0 || i === 3 ? 0 : PI));
      const bound = sin(gait + (i < 2 ? PI : 0) + (i % 2) * 0.35);
      return multiply(body, T(...hip, 0, swing * mix(walk, bound, run), 0));
    }),
  ];
}
function smallPose(a: Animal, root: M): M[] {
  const leap = a.species === 'hare' ? 1.05 : 1.7;
  const u = (a.stride / leap) % 1;
  const moving = clamp(a.speed * 1.5);
  const arc = 4 * u * (1 - u) * moving;
  const body = multiply(
    root,
    T(
      0,
      arc * (a.species === 'hare' ? 0.13 + 0.03 * a.speed : 0.022 * a.speed),
      0,
      0,
      (u - 0.5) * 0.4 * moving,
      0,
    ),
  );
  const feed = graze(a.age, 7) * (1 - a.alert) * (1 - moving);
  const look = 0.35 * sin(a.age * 0.8) * (1 - moving);
  if (a.species === 'hare')
    return [
      body,
      multiply(body, T(0, 0.387, 0.154, look, 0.35 * feed - 0.28 * a.alert + 0.05 * sin(a.age * 9), 0)),
    ];
  return [
    body,
    multiply(body, T(0, 0.698 - 0.188 * feed, 0.344, look, 0.79 * feed - 0.12 * a.alert, 0)),
    multiply(body, T(0, 0.576, -0.316, 0.5 * sin(a.age * 2) * (1 - moving), 0.1 - 0.25 * moving, 0)),
  ];
}
function birdPose(a: Animal, root: M): M[] {
  const air = a.airborne;
  const u = (a.stride / 0.32) % 1;
  const hop = a.speed > 0.05 && !air ? 0.35 * u * (1 - u) : 0;
  // Quick pecks, then a look around.
  const beat = a.age % 5.3;
  const peck =
    beat < 2.1 ? Math.max(0, sin(beat * 9)) * (1 - a.alert) * (1 - air) * clamp(1 - a.speed * 4) : 0;
  const body = multiply(root, T(0, hop, 0, 0, 0.85 * peck - 0.22 * air, 0));
  // Flap hard on the way up and hold the wings out on the way down.
  const effort = a.climb > 1.5 ? 1 : 0.35 + 0.65 * clamp(sin(a.age * 1.7) * 3);
  const flap = (0.15 + 0.85 * effort * sin(a.age * 21)) * air;
  const wing = (d: number) =>
    multiply(
      body,
      T(
        d * 0.1,
        0.37,
        0.05 * (1 - air),
        d * 1.42 * (1 - air),
        0,
        d * mix(-0.2, flap, air),
        mix(0.52, 1.05, air),
        1,
        mix(0.72, 1, air),
      ),
    );
  return [body, wing(-1), wing(1), multiply(body, T(0, 0, 0, 0, 0, 0, 1, Math.max(0.02, 1 - air), 1))];
}
const poses: Record<Species, (a: Animal, root: M) => M[]> = {
  deer: deerPose,
  hare: smallPose,
  fox: smallPose,
  bird: birdPose,
};

/** The animals of one mission. See {@link Herds} for how they behave. */
export class Wildlife {
  private readonly herds = new Herds();
  /** Where flocks took off since the last call. */
  flushed(): Point[] {
    return this.herds.flushed();
  }
  update(snap: Snapshot, scene: Layout, e: Environment) {
    this.herds.update(snap, scene, e.dt, e.still);
  }
  /** Call after everything else. If the instance buffer ever fills up, animals are the first to go. */
  draw(stage: Stage, lens: Director, e: Environment, inFrame: (p: Point) => boolean) {
    const seen = new Set<Species>();
    for (const group of this.herds.animals) {
      if (!group.length) continue;
      const [{ species }] = group;
      if (e.low && seen.has(species)) continue;
      seen.add(species);
      for (const a of e.low ? group.slice(0, 4) : group) {
        if (a.visible < 0.01 || !inFrame(a)) continue;
        const range = hypot(a.x - lens.eye[0], a.y - lens.eye[1], a.z - lens.eye[2]);
        // Too close to the lens, or only a few pixels tall.
        if (range < 1.2 || range > (species === 'deer' ? 95 : species === 'bird' ? 75 : 55)) continue;
        const root = T(a.x, a.y, a.z, a.yaw, 0, 0, a.size);
        const key = `wild/${species}/${a.coat.toString(16)}${a.stag ? '/stag' : ''}`;
        stage.draw(
          key,
          (s) => recipes[species](s, a),
          root,
          0xffffff,
          1,
          'opaque',
          poses[species](a, root),
          Number(!e.low && range < 17),
          undefined,
          a.visible,
        );
        if (range < 30 && !a.airborne) {
          const r = { deer: 0.34, hare: 0.2, fox: 0.24, bird: 0.16 }[species] * a.size;
          contact(
            stage,
            [a.x, a.y + 0.02, a.z],
            r,
            0.5 * a.visible,
            r * (species === 'bird' ? 1.4 : 1.9),
            a.yaw,
          );
        }
      }
    }
  }
}
