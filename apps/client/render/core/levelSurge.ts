import type { Stage } from './pipeline';
import type { Director } from './camera';
import { Mat, O, T, TAU, clamp, cos, sin, scale, sum, type M, type Sculpt, type V } from './sculpt';
import { band, halo, mote } from '../world/ambient';
import { white } from './indicators';

/** Seconds from the gain until the last light is gone. */
export const surgeSeconds = 2.8;
/** The light gathers this long before it bursts. The sound and the banner share the beat. */
const gather = 0.45;
const common = { color: 0x3fb4ff, core: 0xa8ecff };
const golden = { color: 0xffa632, core: 0xffe6a0 };

/** A column of light that fades toward the top. Dark vertices add nothing. */
function column(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 1],
      [0.3, 0.94],
      [0.65, 0.84],
      [1, 0.7],
    ],
    white,
    Mat.Mark,
    18,
    true,
    false,
    0x000000,
  );
}
/** A flat star of tapering blades with a radius of one. */
function star(s: Sculpt) {
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    const at = (angle: number, r: number): V => [r * sin(angle), 0, r * cos(angle)];
    s.tri(at(a - 0.06, 0.34), at(a, i % 2 ? 0.72 : 1), at(a + 0.06, 0.34), white, Mat.Mark);
  }
}

/** Soft light standing on the ground. It turns around its own height to face the camera. */
function shaft(stage: Stage, lens: Director, p: V, width: number, height: number, c: number, alpha: number) {
  const r = scale(lens.right, width),
    n = lens.forward;
  const m: M = [r[0], n[0], 0, p[0], r[1], n[1], height, p[1] + height * 0.35, r[2], n[2], 0, p[2]];
  stage.draw('halo', (s) => s.ring(O, 1, 1, white, Mat.Halo, 16), m, c, alpha, 'add');
}

interface Options {
  low?: boolean;
  still?: boolean;
  clear?: boolean;
}
type Tones = typeof common;

/** Hoops rise along the hero and two strands of sparks wind upward around them. */
function climb(
  stage: Stage,
  p: V,
  t: number,
  grand: boolean,
  { color, core }: Tones,
  low: boolean,
  thin: number,
) {
  for (let i = 0; i < (low ? 2 : 3); i++) {
    const k = (t - i * 0.2) / 0.9;
    if (k <= 0 || k >= 1) continue;
    band(stage, sum(p, [0, 0.1 + 2.3 * k, 0]), 0.78 - 0.2 * k, core, 0.9 * sin(k * Math.PI) * thin, true);
  }
  const sparks = low ? 8 : grand ? 34 : 24;
  for (let i = 0; i < sparks; i++) {
    const k = t / 1.9 - (i / sparks) * 0.34;
    if (k <= 0 || k >= 1) continue;
    const a = (i % 2) * Math.PI + k * 9 + i * 0.13,
      r = 0.62 + 0.35 * k;
    mote(
      stage,
      sum(p, [r * sin(a), 0.1 + 3.1 * k, r * cos(a)]),
      0.055 * (1 - 0.5 * k),
      i % 3 ? core : color,
      (1 - k) * thin,
      2.4,
      a,
    );
  }
}
/** Every tenth level raises a crown of blades around the hero. */
function crown(stage: Stage, p: V, t: number, core: number, alpha: number) {
  for (let i = 0; i < 8; i++) {
    const rise = clamp((t - 0.05 - i * 0.02) / 0.25, 0, 1);
    if (!rise) continue;
    const a = (i * TAU) / 8 + 0.2;
    mote(stage, sum(p, [1.35 * sin(a), 0.75 * rise, 1.35 * cos(a)]), 0.2, core, alpha, 4.2 * rise, a, 0.2);
  }
}

/** A hero reached a new level: light streams in, bursts into a column and runs outward over the
 * ground. Everything is computed from the age, so a late frame never replays it. A handful of shared
 * meshes and a few dozen instances cost little beside a horde. Clear thins the light in front of the
 * crosshair while the owner aims. */
export function levelSurge(
  stage: Stage,
  lens: Director,
  p: V,
  age: number,
  grand: boolean,
  options: Options = {},
) {
  if (age < 0 || age >= surgeSeconds) return;
  const tones = grand ? golden : common;
  const { color, core } = tones;
  const floor: V = sum(p, [0, 0.05, 0]);
  if (options.still) {
    const glow = Math.min(1, (surgeSeconds - age) / 0.8);
    band(stage, floor, 0.9, core, 0.9 * glow, true);
    halo(stage, lens, sum(p, [0, 1, 0]), 1.3, color, 0.35 * glow);
    return;
  }
  if (age < gather) {
    const k = age / gather;
    band(stage, floor, 2.4 - 1.7 * k * k, core, 0.9 * k, true);
    const n = options.low ? 6 : 14;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + k * 1.6,
        r = (1.9 + 0.5 * sin(i * 5.1)) * (1 - k * k) + 0.2;
      mote(stage, sum(p, [r * sin(a), 0.2 + (0.3 + (i % 5) * 0.3) * k, r * cos(a)]), 0.05, core, k, 2.2, a);
    }
    halo(stage, lens, sum(p, [0, 1, 0]), 0.5 + 0.5 * k, color, 0.45 * k);
    return;
  }
  const t = age - gather,
    span = surgeSeconds - gather;
  const fade = clamp(1 - t / span, 0, 1);
  const thin = options.clear ? 0.3 : 1;

  // The column snaps open, then narrows while it fades.
  const open = clamp(t / 0.1, 0, 1),
    width = (0.5 + 0.5 * Math.exp(-t * 5)) * open;
  const strength = Math.exp(-t * 1.5) * fade * thin;
  const tall = (grand ? 9 : 6) * (0.4 + 0.6 * clamp(t / 0.25, 0, 1));
  shaft(stage, lens, floor, width * 2.1, tall, color, 0.85 * strength);
  stage.draw(
    'surge/column',
    column,
    T(...floor, 0, 0, 0, width * 0.72, tall * 0.8, width * 0.72),
    core,
    0.34 * strength,
    'add',
  );

  // Waves run over the ground.
  for (const lag of grand ? [0, 0.16, 0.34] : [0, 0.18]) {
    const k = (t - lag) / 0.85;
    if (k <= 0 || k >= 1) continue;
    const reach = 1 - (1 - k) ** 3;
    band(stage, floor, 0.6 + (grand ? 5.4 : 3.6) * reach, lag ? color : core, (1 - k) * 0.95, true);
  }
  const bloom = clamp(t / 0.3, 0, 1);
  stage.draw(
    'surge/star',
    star,
    T(...floor, t * 0.7, 0, 0, (grand ? 2.3 : 1.6) * (1 - (1 - bloom) ** 3)),
    core,
    0.9 * fade * fade,
    'add',
  );

  climb(stage, p, t, grand, tones, options.low ?? false, thin);
  if (grand) crown(stage, p, t, core, 0.85 * fade * (options.clear ? 0.5 : 1));
  const flash = Math.exp(-t * 6);
  halo(stage, lens, sum(p, [0, 1.1, 0]), 1.2 + 1.6 * flash, color, (0.3 * fade + 0.5 * flash) * thin);
}
