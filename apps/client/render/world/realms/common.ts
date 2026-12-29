import { blinkAt } from '../../core/blink';
import type { Director } from '../../core/camera';
import type { DisplayHero } from '../../core/api';
import type { Environment, Mood, Stage } from '../../core/pipeline';
import type { RealmView } from '../../core/realms';
import {
  type M,
  type Sculpt,
  sides,
  pivot,
  segment,
  type Recipe,
  type V,
  ID,
  Mat,
  T,
  O,
  PI,
  TAU,
  sin,
  cos,
  random,
  min,
  max,
  multiply,
  at,
  hypot,
  tint,
  lerp,
} from '../../core/sculpt';
import { halo, line, mote } from '../ambient';
import { rockSpire, boulder } from '../landscape';

export interface Landscape {
  stage: Stage;
  /** Distant silhouettes move more slowly across the camera during a swipe. */
  horizon: Stage;
  lens: Director;
  env: Environment;
  time: number;
  low: boolean;
  still: boolean;
  hero?: DisplayHero;
  seed: number;
  reaction?: RealmView['reaction'];
  target(p: V, radius: number): void;
}
export interface Realm {
  mood: Mood;
  /** Shared colour for near motes and transition trails. */
  dust: number;
  /** Scenery beside the party in the camera's foreground. */
  frame: Recipe;
  draw(land: Landscape): void;
}

/** Transform every submitted joint along with its parent. An animated
 * actor, its weapon, a tower and its shot all use these same local metres. */
export function mounted(stage: Stage, root: M, half?: 'departing' | 'arriving'): Stage {
  const size = hypot(root[0], root[4], root[8]);
  return {
    light(p, c, radius, brightness) {
      stage.light(at(root, p), c, radius * size, brightness);
    },
    draw(
      key,
      model,
      world = ID,
      color,
      opacity,
      layer = 'opaque',
      joints,
      detail = 0,
      upgrade,
      coverage,
      inherited,
    ) {
      const bones = joints?.map((m) => m && multiply(root, m));
      stage.draw(
        key,
        model,
        multiply(root, world),
        color,
        opacity,
        layer === 'opaque' ? 'backdrop' : layer,
        bones,
        detail,
        upgrade,
        coverage,
        half ?? inherited,
      );
    },
  };
}

/** A different offset in each time window gives long, irregular pauses.
 * The phase depends only on the local clock, so resuming needs no timers. */
export function occasion(land: Landscape, period: number, duration: number, salt: number) {
  if (land.still) return -1;
  const t = land.time;
  const cycle = Math.floor(t / period);
  const phase = random(Math.floor(land.seed * 163) + cycle * 491 + salt)() * (period - duration);
  const age = t - cycle * period - phase;
  return age >= 0 && age < duration ? age / duration : -1;
}

export function pulse(age: number, span = 2.6) {
  return age > 0 && age < span ? sin((PI * age) / span) ** 0.72 : 0;
}

/** Jagged ridgelines beyond the near set. The outer spires fill a
 * panoramic view even while the two landscapes are sliding apart. */
export function mountains(stage: Stage, key: string, c: number, ice = false) {
  stage.draw('realm/mountain/' + key, (s) => {
    const rng = random(803);
    for (let i = 0; i < 42; i++) {
      const x = (i - 20.5) * 4.3;
      const h = 12 + 7 * rng() + 3 * sin(i * 1.77);
      const z = 34 + rng() * 9;
      rockSpire(s, [x, -14, z], 5.5 + 3 * rng(), h, tint(c, 0.82 + rng() * 0.42), ice, i + 123);
    }
    s.box([0, -13, 36], [186, 18, 4], c, Mat.Distant);
  });
}

/** Bedrock and clumps close to the plinth hide the edge of the paving. */
export function ledge(s: Parameters<Recipe>[0], tone: number, frost = false) {
  const rng = random(493);
  for (let i = 0; i < 38; i++) {
    const a = (TAU * i) / 38;
    const r = 3.63 + rng() * 1.08;
    const q: V = [r * sin(a), -0.276, r * cos(a)];
    boulder(s, q, 0.34 + 0.57 * rng(), tint(tone, 0.82 + rng() * 0.31), i + 421);
    if (frost) s.oval([q[0], -0.072, q[2]], [0.59, 0.183, 0.57], 0xd8efff, Mat.Snow, 8, 4);
  }
}

/** A flash, hot core and ballistic fragments all share a single age. */
export function burst(land: Landscape, p: V, age: number, size: number, color: number) {
  if (age < 0 || age >= 1) return;
  const { stage, lens, low, still } = land;
  const energy = 1 - age;
  halo(stage, lens, p, size * (2.5 + 4 * age), color, 0.82 * energy);
  if (still) return;
  for (let i = 0; i < (low ? 9 : 30); i++) {
    const a = 2.407 * i + 0.64;
    const radius = size * age * (0.6 + (i % 7) * 0.231);
    const y = size * age * (2.9 + 1.69 * sin(i * 4.77) - age * 3.35);
    const pos: V = [p[0] + radius * sin(a), p[1] + y, p[2] + radius * cos(a)];
    mote(stage, pos, size * 0.084 * energy, i % 3 ? color : 0xfffae3, 0.92, 1.51, a, age * 2.7);
  }
}

export function bolt(land: Landscape, a: V, b: V, width: number, c: number, phase: number) {
  let prev = a;
  for (let j = 1; j <= 9; j++) {
    const q = lerp(a, b, j / 9);
    if (j !== 9) {
      q[0] += 0.22 * sin(j * 43 + phase);
      q[1] += 0.11 * cos(j + phase * 3.15);
    }
    line(land.stage, prev, q, width, c, 0.88);
    prev = q;
  }
}

function pilgrim(s: Sculpt) {
  const leather = 0x542e27,
    gold = 0xefbc73;
  s.lathe(
    O,
    [
      [0.333, 0.364, 0.319],
      [0.391, 0.381, 0.338],
      [0.828, 0.242, 0.229],
      [1.113, 0.26, 0.203],
      [1.187, 0.16, 0.157],
    ],
    0x883728,
    Mat.Cloth,
    11,
    true,
    true,
    0xe3873b,
  );
  s.cylinder([0, 0.815, 0], 0.268, 0.092, leather, Mat.Leather, 10, 0.251);
  s.oval([0, 1.311, 0.024], [0.248, 0.287, 0.262], 0x742f2a, Mat.Cloth, 10, 7, true, 0xd66c36);
  s.oval([0, 1.291, 0.153], [0.197, 0.204, 0.167], 0x3e2032, Mat.Distant, 10, 6);
  s.cylinder([0, 1.125, 0], 0.293, 0.104, gold, Mat.Cloth, 10, 0.234);
  s.box([0, 0.898, -0.287], [0.456, 0.575, 0.311], leather, Mat.Leather, 0.041);
  s.rod([-0.303, 1.192, -0.337], [0.303, 1.192, -0.337], 0.105, 0x4c7884, Mat.Cloth);
  for (const [i, d] of sides.entries()) {
    s.bind(3, () => s.oval([0.081 * d, 1.302, 0.298], [0.023, 0.042, 0.021], gold, Mat.Light, 6, 4));
    s.bind(6 + i, () => s.rod(O, [0, 1, 0], 0.089, 0x352031, Mat.Leather));
    s.bind(1 + i, () => {
      s.oval([0.133 * d, 0.083, 0.047], [0.105, 0.083, 0.149], leather, Mat.Leather, 7, 5);
    });
    s.bind(i === 1 ? 4 : 5, () => {
      s.rod([0.22 * d, 1.04, 0], [0.309 * d, 0.826, 0.102], 0.113, 0xb95127, Mat.Cloth, 0.074, 7);
      s.oval([0.311 * d, 0.829, 0.129], [0.09, 0.094, 0.089], leather, Mat.Leather, 7, 5);
      if (d < 0) return;
      s.rod([0.33, 0, 0.126], [0.315, 1.52, 0.11], 0.036, 0x714431, Mat.Wood);
      s.crystal([0.315, 1.514, 0.11], 0.071, 0.224, gold, Mat.Crystal);
    });
  }
}

/** The staff and sleeve share a grip. Boots lift at mid-swing. */
export function travelers(land: Landscape, x: number, y: number, z: number) {
  const { stage, time, still } = land;
  for (let i = 0; i < 3; i++) {
    const travel = (time * 0.039 + 0.41 + i * 0.028) % 1;
    const phase = time * 7.35 + 0.74 * i;
    const stride = sin(phase);
    const scale = 0.36 * min(1, travel * 24, (1 - travel) * 24);
    const root = T(x + travel * 18 - 9, y, z + sin(i * 4) * 0.273, 1.57, 0, 0, max(0.001, scale));
    const boot = (d: number) => T(0, 0.061 * max(0, d * cos(phase)), 0.254 * d * stride);
    const left = boot(-1),
      right = boot(1);
    // Keep the tops of the leggings inside the coat as the soles travel.
    const shin = (foot: M, x: number) => multiply(root, segment(at(foot, [x, 0.082, 0]), [x, 0.469, 0]));
    const arm = (d: number) =>
      multiply(root, pivot([0.22 * d, 1.04, 0], 0, d * stride * (d > 0 ? 0.241 : 0.622), 0));
    const blink = still ? 0 : blinkAt(i, time);
    const gaze = multiply(root, T(0, 1.184 * blink, 0, 0, 0, 0, 1, 1 - 0.91 * blink, 1));
    stage.draw(
      'realm/pilgrim',
      pilgrim,
      root,
      0xffffff,
      1,
      'opaque',
      [
        root,
        multiply(root, left),
        multiply(root, right),
        gaze,
        arm(1),
        arm(-1),
        shin(left, -0.133),
        shin(right, 0.133),
      ],
      0,
    );
  }
}
