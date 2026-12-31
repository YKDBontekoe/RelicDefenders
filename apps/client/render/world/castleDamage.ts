import type { Effect } from '../../../../packages/sim/types';
import { elevation } from '../../../../packages/content/frontier/land';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import { type Sculpt, type M, Mat, T, PI, at, clamp, sin, cos, O, random } from '../core/sculpt';
import { cloud, fire, halo, mote } from './ambient';

type Material = NonNullable<Effect['rubble']>;
interface Shard {
  a: number;
  speed: number;
  lift: number;
  spin: number;
  size: number;
}
interface Burst {
  effect: Effect;
  shards: Shard[];
  material: Material;
}
const duration = 3.24;
const tones = { stone: 0x938a84, metal: 0x687381, timber: 0xaa6634 };
function shard(s: Sculpt, material: Material) {
  const c = tones[material];
  if (material === 'timber') {
    s.rod([-0.116, 0, -1.757], [0.085, 0.028, 1.593], 0.386, c, Mat.Wood, 0.079, 4);
    s.rod([-0.093, 0, -0.965], [-0.345, 0.077, 0.347], 0.177, 0xd18c52, Mat.Wood, 0.05, 4);
  } else if (material === 'metal') {
    s.box(O, [1.033, 0.389, 1.596], c, Mat.Metal, 0.074);
    s.box([0, 0.239, -0.344], [0.603, 0.213, 0.286], 0xd49449, Mat.Brass);
  } else s.box(O, [1.336, 0.984, 1.69], c, Mat.Masonry, 0.218);
}
function scatter(stage: Stage, lens: Director, seed: number, b: Burst, time: number, low: boolean) {
  const { effect: f, material } = b;
  const fade = clamp((duration - time) * 1.6);
  const alpha = clamp(1 - time * 0.94);
  for (let i = 0; i < b.shards.length; i++) {
    const { a, speed, lift, spin, size } = b.shards[i];
    const radius = speed * (1 - Math.exp(-time * 1.541));
    const x = f.x + sin(a) * radius,
      z = f.z + cos(a) * radius;
    const floor = elevation(seed, x, z) + size * 0.33;
    const y0 = Math.max(floor, f.y);
    // Solve the first ground contact on this slope. One small bounce then a fixed landing.
    const impact = (lift + Math.sqrt(lift * lift + 26 * (y0 - floor))) / 13;
    const dt = time - impact;
    const bounce = Math.max(0, (lift + 1.692) * 0.364 * dt - 7 * dt * dt);
    const y = dt < 0 ? y0 + lift * time - 6.5 * time * time : floor + bounce;
    const spinTime = Math.min(time, impact + 0.211);
    const root = T(
      x,
      y,
      z,
      a + spin * spinTime,
      spin * spinTime * 0.729,
      spinTime * spin * 0.527,
      size * fade,
    );
    stage.draw('wall/shard/' + material, (s) => shard(s, material), root);
    if (alpha > 0 && i % 3 === 0)
      cloud(
        stage,
        lens,
        [x, y + time * 0.72, z],
        0.579 + time * 1.27,
        material === 'timber' ? 0xeab172 : 0xb8a89b,
        alpha * 0.326,
      );
    if (alpha > 0.38 && !low) mote(stage, [x, y + 0.193, z], 0.062, 0xffac43, alpha, 2.127);
  }
}
/** Debris never creates a collider. A small burst survives the last explosion frame and expires on the game clock. */
export class FallingStone {
  private bursts = new Map<number, Burst>();
  draw(stage: Stage, lens: Director, e: Environment, seed: number, tick: number, effects: Effect[]) {
    for (const f of effects) {
      if (!f.rubble || this.bursts.has(f.id) || Math.hypot(f.x - lens.eye[0], f.z - lens.eye[2]) > 53)
        continue;
      const rng = random(f.id);
      const shards = Array.from({ length: e.low ? 7 : 16 }, (_, i) => ({
        a: i * 2.399 + rng() * 0.696,
        speed: 0.869 + rng() * 2.58,
        lift: rng() * 4.316 + 0.747,
        spin: rng() * 16 - 8,
        size: 0.103 + rng() * 0.223,
      }));
      if (this.bursts.size >= 20) this.bursts.delete(this.bursts.keys().next().value!);
      this.bursts.set(f.id, { effect: f, shards, material: f.rubble });
    }
    for (const [id, b] of this.bursts) {
      const seconds = (tick - b.effect.start) / 30;
      if (seconds >= duration || seconds < -0.01) {
        this.bursts.delete(id);
        continue;
      }
      scatter(stage, lens, seed, b, e.still ? Math.max(1.63, seconds) : seconds, e.low);
    }
  }
}

function crack(s: Sculpt) {
  const c = 0x291e2a;
  s.line(
    [
      [0.109, 0.5, 0],
      [0.037, 0.28, 0],
      [0.085, 0.15, 0],
      [-0.108, -0.072, 0],
      [-0.021, -0.23, 0],
      [-0.164, -0.48, 0],
    ],
    0.021,
    c,
  );
  s.line(
    [
      [0.046, 0.103, 0],
      [0.171, 0.015, 0],
      [0.246, -0.22, 0],
    ],
    0.013,
    c,
  );
  s.line(
    [
      [-0.082, -0.081, 0],
      [-0.272, -0.128, 0],
      [-0.369, -0.096, 0],
    ],
    0.012,
    c,
  );
}
/** Thresholds use the surviving component's health. Repair restores the full model without a timer. */
export function fracture(
  stage: Stage,
  lens: Director,
  e: Environment,
  root: M,
  yaw: number,
  ratio: number,
  w: number,
  h: number,
  d: number,
  id: number,
) {
  if (ratio > 0.75) return;
  const count = ratio <= 0.25 ? 3 : ratio <= 0.5 ? 2 : 1;
  for (const side of [-1, 1])
    for (let i = 0; i < count; i++) {
      const x = w * [0.088, -0.259, 0.304][i],
        y = h * [0.474, 0.631, 0.342][i];
      const tilt = i === 1 ? 0.37 : i === 2 ? -0.202 : 0;
      stage.draw(
        'wall/fracture',
        crack,
        T(
          ...at(root, [x, y, side * (d / 2 + 0.033)]),
          yaw + (side > 0 ? 0 : PI),
          0,
          tilt,
          Math.min(w, h) * 0.727,
          h * (i ? 0.431 : 0.786),
          1,
        ),
      );
    }
  if (ratio > 0.25) return;
  const time = e.still ? 1.203 : e.time + id;
  const source = at(root, [-w * 0.241, h * 0.62, d * 0.437]);
  fire(stage, lens, source, time, 0.961, e.low);
  halo(stage, lens, source, 2.22, 0xfb7029, 0.531);
  for (let i = 0; i < (e.low ? 3 : 7); i++) {
    const t = (time * 0.492 + i * 0.287) % 1;
    cloud(
      stage,
      lens,
      [source[0] + t * 0.76, source[1] + 0.361 + t * 2.723, source[2] + 0.18 * cos(t * 4.6 + i)],
      0.33 + t * 0.727,
      0x514753,
      sin(t * PI) * 0.496,
    );
  }
}
