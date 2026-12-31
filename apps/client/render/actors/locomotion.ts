import { FacilityId } from '../../../../packages/content/facilities';
import { RegionId } from '../../../../packages/content/ids';
import { castle } from '../../../../packages/content/castle';
import type { Layout, Solid } from '../../../../packages/content/layout';
import type { Body } from '../../../../packages/sim/types';
import { beneath, floorAt, groundAt } from '../../../../packages/content/layout';
import { nearby } from '../core/footing';
import { TAU, PI, clamp, sin, cos, atan2, abs, min, max, hypot } from '../core/sculpt';
import { roadDistance } from '../world/paving';
import { Flip } from './flip';

/** Distance travelled by the hips in a complete left-right cycle.
 * The stride grows before the cadence does, then saturates at a sprint. */
export function strideLength(speed: number) {
  return min(3.84, 0.518 + 0.426 * max(0, speed));
}

export interface Stride {
  gait: number;
  strafe: number;
  speed: number;
  x: number;
  z: number;
}

/** Intended velocity can point into an obstacle, even at a complete stop.
 * Orient grounded steps along the resolved path and fade to standing when
 * blocked. Cap the pace at the input speed so network corrections don't
 * trigger a sprint. A teleport consumes no part of the stride. */
export function advanceStride(state: Stride, p: Readonly<Body>, yaw: number, dt: number) {
  const dx = p.x - state.x,
    dz = p.z - state.z;
  const traveled = hypot(dx, dz);
  const walking = p.grounded && !p.slideTicks && !p.dodgeTicks && traveled < 0.96 && dt > 0;
  const intended = hypot(p.vx, p.vz);
  const speed = walking ? min(intended, traveled / dt) : intended;
  const heading = walking ? atan2(dx, dz) : atan2(p.vx, p.vz);
  const target = speed > 0.28 ? heading - yaw : 0;
  const diff = atan2(sin(target - state.strafe), cos(target - state.strafe));
  const blend = 1 - Math.exp(-dt * 17);
  state.strafe += diff * blend;
  state.speed += (speed - state.speed) * blend;
  if (walking && speed > 0.01) state.gait += (traveled * TAU) / strideLength(max(state.speed, speed * 0.86));
  state.x = p.x;
  state.z = p.z;
  return speed;
}

// Longer single-frame moves are recalls or corrections. Discard the
// previous action instead of playing its landing at the destination.
export const travelResetDistance = 3.18;

/** Display-only action weights. Keep the last descent speed because the
 * movement solver zeroes it on the very tick the boots hit the ground. */
export class Traversal {
  readonly flip = new Flip();
  air = 0;
  rise = 0;
  landing = 0;
  rebound = 0;
  private slidePhase = 0;
  private dodgePhase = 0;
  get slide() {
    return this.slidePhase ** 2 * (3 - 2 * this.slidePhase);
  }
  get dodge() {
    return this.dodgePhase ** 2 * (3 - 2 * this.dodgePhase);
  }
  bank = 0;
  /** Fore/aft weight transfer in the facing frame. Decays to zero even
   * while sprinting, and reverses briefly when the player brakes. */
  transfer = 0;
  private descent = 0;
  private impact = 0;
  private age = 0;
  private vx = 0;
  private vz = 0;

  sample(p: Readonly<Body>, yaw: number, dt: number, still: boolean, tick?: number) {
    this.flip.sample(p, dt, still, tick);
    const blend = 1 - Math.exp(-dt * 22);
    const aerial = !p.grounded;
    this.air += (Number(aerial) - this.air) * blend;
    this.rise += (clamp(p.vy / 8, -1, 1) - this.rise) * blend;
    this.slidePhase = clamp(this.slidePhase + dt * (p.slideTicks ? 8 : -7));
    this.dodgePhase = clamp(this.dodgePhase + dt * (p.dodgeTicks ? 11 : -9));
    // Lean into a change of lateral velocity, then straighten on a steady
    // strafe. Project the velocity difference so looking around doesn't bank.
    const delta = (p.vx - this.vx) * cos(yaw) - (p.vz - this.vz) * sin(yaw);
    this.bank = still ? 0 : clamp((this.bank + delta / 10) * Math.exp(-dt * 9), -1, 1);
    const thrust = (p.vx - this.vx) * sin(yaw) + (p.vz - this.vz) * cos(yaw);
    this.transfer = still || aerial ? 0 : clamp((this.transfer + thrust / 7) * Math.exp(-dt * 6.7), -1, 1);
    this.vx = p.vx;
    this.vz = p.vz;
    if (still || aerial) this.impact = 0;
    else if (this.descent > 2) {
      this.age = 0;
      this.impact = clamp((this.descent - 2) / 9);
    }
    this.descent = aerial ? -p.vy : 0;
    this.age = min(1, this.age + dt / 0.29);
    // Quick compression and a slower return, with zero speed at rest.
    this.landing = this.impact * 6.75 * this.age * (1 - this.age) ** 2;
    const rise = clamp((this.age - 0.39) / 0.61);
    this.rebound = this.impact ** 2 * 16 * rise ** 2 * (1 - rise) ** 2;
  }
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
  // Match velocity on toe-off and heel strike, damping the tangent terms
  // of the cubic Hermite curve so that a sprint does not overextend a leg.
  const forward =
    support * (2 * v * v * (3 - 2 * v) - 1) + (carry * v * (1 - v) * (2 * v - 1)) / (1 + 10 * v * (1 - v));
  const lift = arc ** 1.48 * (0.139 + 0.144 * run) * (0.961 + 0.296 * sin(TAU * v) - 0.052 * cos(TAU * v));
  const pitch = arc ** 1.42 * (0.149 + 0.297 * run + 0.385 * sin(TAU * v));
  return { forward: forward * moving, lift: lift * moving, pitch: pitch * moving };
}

export function steps(h: number) {
  return Math.ceil(h / 0.184);
}
export function topOfStep(s: Solid, z: number) {
  const n = steps(s.h),
    signed = s.grade && s.grade.low > s.grade.high ? s.z - z : z - s.z,
    index = clamp(Math.floor((signed / s.d + 0.5) * n), 0, n - 1);
  return s.y + (index === n - 1 ? s.h : ((index + 0.5) * s.h) / n);
}

function courtyardSurface(scene: Layout, x: number, z: number) {
  const guide = scene.npcs[FacilityId.Outskirts];
  if (guide && abs(x - guide.x) < 0.708 && z > guide.z - 2.94 && z < guide.z + 0.1) return 0.063;
  const booth = castle.merchant;
  if (abs(x - booth.x) < 0.729 && z > booth.z - 2.966 && z < booth.z - 0.08) return 0.058;
  if (z >= 24.7 && abs(x) < 1.28) return 0.077;
  if (z >= castle.entry && abs(x) <= castle.halfWidth) return 0.024;
  if (z > 10.039 && z < 18.61 && abs(x) < 1.245) return 0.064;
  const radial = hypot(x, z);
  if (radial < 7.57) return 0.044;
  if (radial < 8.06) return 0.03;
  if (radial < 9.274) {
    if (min(abs(x), abs(z)) < radial * sin(0.192)) return 0.051;
    return radial < 8.218 || radial > 9.072 ? 0.065 : 0.043;
  }
  if (radial > 17.61) return alcoveSurface(scene, x, z);
}
function alcoveSurface(scene: Layout, x: number, z: number) {
  for (const [i, p] of scene.facilities.entries()) {
    if (i === FacilityId.CursedMerchant || i === FacilityId.Outskirts) continue;
    const wide = i < 3 || (i >= 6 && i < 9);
    const lateral = wide ? abs(x - p.x) : abs(z - p.z);
    const depth = 22 - (wide ? abs(z) : abs(x));
    if (lateral < 1.244 && abs(depth - 0.339) < 3.04) return 0.079;
    if (lateral < (wide ? 5.5 : 3.5) && abs(depth - 0.451) < 3.524) return 0.048;
  }
}

const meters = new WeakMap<Layout, ReturnType<typeof roadDistance>>();
/** The simulation walks the ramp envelope. Ankles and shadows use the finished
 * surface, including discrete treads, grass, curb stones and facility carpets.
 * Ignore floors higher than a stride or an unrelated bridge overhead.
 */
export function walkSurface(scene: Layout, map: number, x: number, z: number, reference: number) {
  if (scene.land) return groundAt(scene, x, z, reference + 0.397);
  let deck = 0;
  for (const s of nearby(scene, x, z).solids) {
    if (!beneath(s, x, z)) continue;
    const floor = floorAt(s, x, z);
    if (floor > reference + 0.397 || floor < deck) continue;
    deck = s.approach === 'steps' ? topOfStep(s, z) : floor;
  }
  if (scene.indoor && map === RegionId.EmberfallKeep && abs(x) < 1.436 && z >= -11.3) return deck + 0.033;
  if (deck > 0.003) return deck;
  if (map === RegionId.Headquarters) {
    const floor = courtyardSurface(scene, x, z);
    if (floor !== undefined) return floor;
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
