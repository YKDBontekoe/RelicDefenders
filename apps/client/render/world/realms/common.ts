import type { Director } from '../../core/camera';
import type { DisplayHero } from '../../core/api';
import type { Environment, Mood, Stage } from '../../core/pipeline';
import type { RealmView } from '../../core/realms';
import {
  type M,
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

/** Shared procession props use two independent footsteps per figure,
 * with a short cloak, pack and walking staff on the same transform. */
export function travelers(land: Landscape, x: number, y: number, z: number) {
  const { stage, time } = land;
  for (let i = 0; i < 3; i++) {
    const travel = (time * 0.039 + 0.41 + i * 0.028) % 1;
    const stride = sin(time * 7.35 + 0.74 * i);
    const scale = 0.36 * min(1, travel * 24, (1 - travel) * 24);
    const root = T(x + travel * 18 - 9, y, z + sin(i * 4) * 0.273, 1.57, 0, 0, max(0.001, scale));
    stage.draw(
      'realm/pilgrim',
      (s) => {
        s.cylinder([0, 0.78, 0], 0.375, 0.81, 0xd16c30, Mat.Cloth, 7, 0.213);
        s.oval([0, 1.27, 0.037], [0.236, 0.276, 0.245], 0xf3cb95, Mat.Cloth, 8, 4);
        s.box([0, 0.898, -0.287], [0.456, 0.575, 0.311], 0x4b2f28, Mat.Leather, 0.041);
        s.rod([0.33, 0, 0.09], [0.315, 1.52, 0.11], 0.036, 0x714431, Mat.Wood);
      },
      root,
    );
    for (const d of [-1, 1])
      stage.draw(
        'realm/pilgrim-boot',
        (s) => s.rod(O, [0, -0.486, 0], 0.09, 0x352031, Mat.Leather),
        multiply(root, T(0.133 * d, 0.469, 0, 0, d * stride * 0.677)),
      );
  }
}
