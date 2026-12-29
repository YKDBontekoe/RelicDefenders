import type { Director } from './camera';
import type { Mood, Stage } from './pipeline';
import {
  type V,
  type M,
  type Sculpt,
  Mat,
  O,
  clamp,
  cos,
  cross,
  dot,
  lerp,
  min,
  scale,
  sin,
  sub,
  unit,
} from './sculpt';

const white = 0xffffff;
export interface Emitter {
  stage: Stage;
  lens: Director;
  detail: boolean;
}

// One mesh per resolution, posed along the flight path in world space.
// A continuous strip keeps the flow of light intact through tight turns.
const fine = (s: Sculpt) => s.ribbon(20);
const coarse = (s: Sculpt) => s.ribbon(8);
export function stream(
  { stage, lens, detail }: Emitter,
  path: (u: number) => V,
  width: number,
  color: number,
  opacity: number,
  additive = false,
) {
  if (opacity < 0.008 || width < 0.005) return;
  const n = detail ? 20 : 8;
  const joints: M[] = [];
  let previous = path(0);
  let p = previous,
    axis = lens.right;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const next = i < n ? path((i + 1) / n) : p;
    const across = cross(sub(next, previous), sub(p, lens.eye));
    if (dot(across, across) > 1e-8) {
      const side = unit(across);
      axis = dot(side, axis) < 0 ? scale(side, -1) : side;
    }
    const w = width * (0.12 + 0.88 * sin(Math.PI * t) ** 0.64);
    const a = scale(axis, w),
      b = lens.forward;
    joints.push([a[0], 0, b[0], p[0], a[1], 0, b[1], p[1], a[2], 0, b[2], p[2]]);
    previous = p;
    p = next;
  }
  stage.draw(
    detail ? 'spell stream' : 'short stream',
    detail ? fine : coarse,
    joints[0],
    color,
    opacity,
    additive ? 'add' : 'translucent',
    joints,
  );
}

const cloud = (s: Sculpt) => s.ring(O, 1, 1, white, Mat.Plume, 16);
export function plume(
  { stage, lens }: Emitter,
  p: V,
  size: number,
  color: number,
  opacity: number,
  angle = 0,
  stretch = 1,
) {
  if (opacity < 0.008 || size < 0.01) return;
  const c = cos(angle),
    s = sin(angle);
  const x = lens.right,
    y = lens.up,
    n = lens.forward;
  const a = (i: number) => size * (x[i] * c + y[i] * s);
  const b = (i: number) => size * stretch * (y[i] * c - x[i] * s);
  stage.draw(
    'spell cloud',
    cloud,
    [a(0), n[0], b(0), p[0], a(1), n[1], b(1), p[1], a(2), n[2], b(2), p[2]],
    color,
    opacity,
    'translucent',
  );
}

// Briefly cool the sunlight on the caster's view while the new sources
// light the character and the terrain. Never change a shared region preset.
export function castLight(mood: Mood, k: number, strength = 1): Mood {
  if (!strength) return mood;
  const pulse = strength * sin(Math.PI * min(1, k * 1.9) * 0.5) ** 2 * clamp((1 - k) * 2);
  return {
    ...mood,
    strength: mood.strength * (1 - 0.64 * pulse),
    ambient: lerp(mood.ambient, [0.12, 0.14, 0.245], pulse * 0.77),
    horizon: scale(mood.horizon, 1 - pulse * 0.66),
    zenith: scale(mood.zenith, 1 - pulse * 0.46),
    clouds: mood.clouds * (1 - pulse * 0.47),
    exposure: mood.exposure * (1 - pulse * 0.15),
  };
}
