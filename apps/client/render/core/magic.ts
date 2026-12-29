import type { Director } from './camera';
import type { Mood, Stage } from './pipeline';
import { type V, type M, type Sculpt, Mat, O, clamp, cos, ID, lerp, min, scale, sin } from './sculpt';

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

// The pipeline copies joint transforms into its batch synchronously. Reuse
// both poses, including the fixed width profile, across every cast and camera.
function brush(segments: number) {
  const joints = Array.from({ length: segments + 1 }, (): M => [...ID]);
  const taper = Float64Array.from(joints, (_, i) => 0.12 + 0.88 * sin(Math.PI * (i / segments)) ** 0.64);
  return { joints, taper };
}
const fineBrush = brush(20),
  coarseBrush = brush(8);
export function stream(
  { stage, lens, detail }: Emitter,
  path: (u: number) => V,
  width: number,
  color: number,
  opacity: number,
  additive = false,
) {
  if (opacity < 0.008 || width < 0.005) return;
  const { joints, taper } = detail ? fineBrush : coarseBrush;
  const n = joints.length - 1;
  let previous = path(0);
  let p = previous;
  let [x, y, z] = lens.right;
  const { eye, forward } = lens;
  for (let i = 0; i <= n; i++) {
    const next = i < n ? path((i + 1) / n) : p;
    // Cross the tangent with the sight line, keeping the previous side
    // through head-on views and bends that would otherwise flip the strip.
    const dx = next[0] - previous[0],
      dy = next[1] - previous[1],
      dz = next[2] - previous[2];
    const ux = p[0] - eye[0],
      uy = p[1] - eye[1],
      uz = p[2] - eye[2];
    const a = dy * uz - dz * uy,
      b = dz * ux - dx * uz,
      c = dx * uy - dy * ux;
    const length2 = a * a + b * b + c * c;
    if (length2 > 1e-8) {
      const size = (x * a + y * b + z * c < 0 ? -1 : 1) / Math.sqrt(length2);
      x = a * size;
      y = b * size;
      z = c * size;
    }
    const w = width * taper[i];
    const m = joints[i];
    m[0] = x * w;
    m[4] = y * w;
    m[8] = z * w;
    m[1] = m[5] = m[9] = 0;
    m[2] = forward[0];
    m[6] = forward[1];
    m[10] = forward[2];
    m[3] = p[0];
    m[7] = p[1];
    m[11] = p[2];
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
