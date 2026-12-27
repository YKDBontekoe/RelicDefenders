import type { Layout, Solid } from '../../../packages/content/layout';
import { beneath, floorAt } from '../../../packages/content/layout';
import { TAU, PI, clamp, sin, abs, min, max, hypot } from './sculpt';
import { roadDistance } from './paving';

/** Distance travelled by the hips in a complete left-right cycle.
 * The stride grows before the cadence does, then saturates at a sprint. */
export function strideLength(speed: number) {
  return min(3.84, 0.518 + 0.426 * max(0, speed));
}

/** The planted interval moves against the hip at exactly the ground speed.
 * The swing continues with matched endpoint velocity, followed by knee lift,
 * then a small toe-up at heel strike. A sprint shortens the contact interval.
 */
export function footCycle(gait: number, side: number, speed: number) {
  const phase = gait / TAU + (side < 0 ? 0.5 : 0);
  const local = phase - Math.floor(phase + 0.5);
  const span = strideLength(speed),
    moving = clamp(speed / 0.947),
    run = clamp((speed - 2.8) / 4.63);
  const duty = min(0.566, 0.64 / span);
  const half = duty * 0.5;
  if (abs(local) <= half) return { forward: -span * local * moving, lift: 0, pitch: 0 };
  const u = (local < 0 ? local + 1 : local) - half,
    v = u / (1 - duty);
  const arc = sin(PI * v);
  const support = span * half;
  const carry = span * (1 - duty);
  // Cubic Hermite curve between toe-off and heel strike, with short exponential
  // tails to ease the velocity at both ends without overextending a leg.
  const forward =
    support * (2 * v * v * (3 - 2 * v) - 1) + (carry * v * (1 - v) * (2 * v - 1)) / (1 + 10 * v * (1 - v));
  const lift = arc ** 1.48 * (0.146 + 0.137 * run) * (0.925 + 0.281 * sin(TAU * v));
  const pitch = arc ** 1.42 * (0.16 + 0.313 * run + 0.335 * sin(TAU * v));
  return { forward: forward * moving, lift: lift * moving, pitch: pitch * moving };
}

export function steps(h: number) {
  return Math.ceil(h / 0.184);
}
export function topOfStep(s: Solid, z: number) {
  const n = steps(s.h),
    index = clamp(Math.floor(((z - s.z) / s.d + 0.5) * n), 0, n - 1);
  return s.y + (index === n - 1 ? s.h : ((index + 0.5) * s.h) / n);
}

const meters = new WeakMap<Layout, ReturnType<typeof roadDistance>>();
/** The simulation walks the ramp envelope. Ankles and shadows use the finished
 * surface, including discrete treads, grass, curb stones and facility carpets.
 * Ignore floors higher than a stride or an unrelated bridge overhead.
 */
export function walkSurface(scene: Layout, map: number, x: number, z: number, reference: number) {
  let deck = 0;
  for (const s of scene.solids) {
    if (!beneath(s, x, z)) continue;
    const floor = floorAt(s, z);
    if (floor > reference + 0.397 || floor < deck) continue;
    deck = s.approach === 'steps' ? topOfStep(s, z) : floor;
  }
  if (deck > 0.003) return deck;
  if (map === 10) {
    const radial = hypot(x, z);
    if (radial < 7.57) return 0.044;
    if (radial < 8.06) return 0.03;
    if (radial > 17.61) {
      for (const [i, p] of scene.facilities.entries()) {
        const wide = i < 3 || (i >= 6 && i < 9);
        const lateral = wide ? abs(x - p.x) : abs(z - p.z);
        const depth = 22 - (wide ? abs(z) : abs(x));
        if (lateral < 1.244 && abs(depth - 0.339) < 3.04) return 0.079;
        if (lateral < (wide ? 5.5 : 3.5) && abs(depth - 0.451) < 3.524) return 0.048;
      }
    }
  } else
    for (const q of scene.objectives) {
      if ((q.x - x) ** 2 + (q.z - z) ** 2 < 4.24 ** 2) return 0.032;
    }
  let road = meters.get(scene);
  if (!road) {
    road = roadDistance(scene, map);
    meters.set(scene, road);
  }
  const d = road(x, z);
  if (d < 0.003) return 0.012;
  if (d < 0.292) return 0.026;
  return 0.001;
}
