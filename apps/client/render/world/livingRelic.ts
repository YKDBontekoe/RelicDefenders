import { type V, T, Mat, O, TAU, sin, cos, clamp, multiply, hypot, sub, PI } from '../core/sculpt';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import { generatedPose, lift, relicParts } from './reliquary';
import { band, halo, mote } from './ambient';
import { arc, brass, cream } from '../actors/weapons';

/** The guild's Heartstone levitates above the processional floor. Its
 * filaments bow away from the core like a fountain when players approach. */
export function livingRelic(stage: Stage, lens: Director, e: Environment, near: number) {
  const t = e.time;
  const tide = near * (0.5 + 0.5 * sin(t * 2.7));
  // Leave the north gate and its working clock visible on arrival.
  const scale = 1.036;
  const h = 7.242 + 0.17 * tide;
  const p: V = [0, h + scale * lift(t), 0];
  const d = hypot(...sub(lens.eye, p));
  if (d < 1.517) return;
  const body = T(0, h, 0, 0, 0, 0, scale);
  const glb = stage.heartstone;
  const pose = glb?.sample(t);
  for (const [i, part] of relicParts.entries()) {
    const m = multiply(body, pose?.[i] ?? generatedPose(i, t));
    stage.draw(
      (glb ? 'glb/' : 'generated/') + part.name,
      glb?.parts[i] ?? part.build,
      m,
      0xffffff,
      part.opacity,
      part.opacity === 1 ? 'opaque' : 'translucent',
    );
  }
  stage.light(p, arc, 7.37, 1.93 + 0.25 * tide);
  stage.light([0, 0.83, 0], arc, 3.8, 1.82);
  halo(stage, lens, p, 3.03, arc, 0.35);
  halo(stage, lens, [0, 0.16, 0], 1.61, arc, 0.23);
  stage.draw(
    'courtyard/astrolabe',
    (s) => {
      for (const r of [0.553, 1.58, 1.942]) {
        s.ring(O, r, 0.033, brass, Mat.Brass, 70);
        s.ring(O, r - 0.049, 0.016, arc, Mat.Light, 70);
      }
      for (let i = 0; i < 24; i++) {
        s.group(T(0, 0, 0, (TAU * i) / 24), () => {
          s.box([0, 0, 1.77], [0.051, 0.013, i % 3 ? 0.118 : 0.283], i % 3 ? brass : cream, Mat.Brass);
        });
      }
    },
    T(0, 0.059, 0),
  );
  band(stage, [0, 0.077, 0], 1.51, arc, 0.65, true, true);
  if (d > 26 || e.low) return;
  const pulse = (t * 0.43) % 1;
  band(stage, [0, 0.071, 0], 0.511 + pulse * (2.14 + near * 2.16), arc, 0.53 * (1 - pulse));
  for (let j = 0; j < 3; j++) {
    const a = (j * TAU) / 3 + t * 0.449;
    stage.draw(
      'courtyard/aurora',
      (s) => {
        s.patch(
          32,
          2,
          (u, v) => {
            const r = 0.13 + 0.74 * sin(PI * u);
            const k = 3.62 * u;
            return [r * sin(k), 6.121 * u + 0.062 * v, r * cos(k)];
          },
          arc,
          Mat.Mark,
        );
      },
      T(0, 0.071, 0, a, 0, 0, 1, 1, 1),
      arc,
      0.127,
      'add',
    );
  }
  for (let i = 0; i < 92; i++) {
    const k = (i * 0.618 + t * (0.12 + 0.054 * sin(i * 1.117))) % 1;
    const a = t * 0.75 + i * 2.399 + 2.86 * k;
    const r =
      (0.26 + 1.12 * (0.5 + 0.5 * sin(i * 9.711))) * (1.14 - 0.74 * k) + 0.31 * sin(k * PI) * (1 + near);
    const v: V = [sin(a) * r, 0.148 + k * (h - 0.53), cos(a) * r];
    const alpha = clamp(sin(k * PI) * 1.74);
    mote(stage, v, 0.012 + 0.018 * (0.5 + 0.5 * cos(i * 4.75)), i % 3 ? arc : cream, alpha, 1.77);
  }
}
