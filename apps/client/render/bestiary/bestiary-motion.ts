import { EnemyId } from '../../../../packages/content/ids';
import type { Director } from '../core/camera';
import type { Stage } from '../core/pipeline';
import {
  type M,
  type V,
  T,
  at,
  PI,
  TAU,
  abs,
  sin,
  cos,
  hypot,
  max,
  clamp,
  multiply,
  pivot,
} from '../core/sculpt';
import { Joint as J } from './bestiary-sculpt';
import { limb } from './bestiary-raiders';
import { beastLeg } from './bestiary-hounds';
import { contact } from '../world/ambient';
import { topOfStep } from '../actors/locomotion';
import { type Solid, type Layout, floorAt, gradient, groundAt } from '../../../../packages/content/layout';
import { nearby } from '../core/footing';

export const stepLength = 0.585;
function gaitClock(step: number, side: number) {
  return ((((step + (side > 0 ? 0 : PI)) % TAU) + TAU) % TAU) / PI;
}
/** Distance per half-cycle in bind space. Fast, small creatures spend
 * part of the stride airborne instead of cycling their legs at 4–5 Hz. */
export function stepSpan(speed: number, radius: number) {
  return clamp(speed / (4.25 * radius), stepLength, 1.42);
}

export function marchPivot(step: number, stride: number, wind: number, strike: number, span = stepLength) {
  const flight = 1 - stepLength / span;
  const dip = 0.021 + 0.047 * cos(step) ** 2 - flight * 0.084 * sin(step) ** 2;
  return T(0, -stride * dip - 0.052 * wind - 0.089 * strike, 0);
}

/** A short drive through contact followed by a longer, eased recovery. */
export function attackStroke(age: number, heavy: boolean) {
  const peak = heavy ? 0.107 : 0.071;
  const t = age < peak ? age / peak : 1 - (age - peak) / (heavy ? 0.419 : 0.258);
  return t <= 0 ? 0 : t * t * (3 - 2 * t);
}

const roads = new WeakMap<Layout, Solid[]>();

/** Reach past the end of a ramp until the trailing boot leaves it.
 * The floor height at the hips distinguishes an overpass from its lane. */
export function fitRoadRamp(scene: Layout, origin: M, pelvis: M, beast: boolean) {
  const x = origin[3],
    y = origin[7],
    z = origin[11];
  let ramps = roads.get(scene);
  if (!ramps) {
    ramps = scene.solids.filter((s) => s.kind === 'ramp' && s.approach);
    roads.set(scene, ramps);
  }
  const scale = hypot(origin[2], origin[10]);
  const reach = scale * (beast ? 1.16 : 0.76);
  let edge = -reach;
  let ramp: Solid | undefined;
  for (const candidate of ramps) {
    const dx = candidate.w / 2 - abs(x - candidate.x);
    const dz = candidate.d / 2 - abs(z - candidate.z);
    const axisX = candidate.grade?.axis === 'x';
    const along = axisX ? dx : dz;
    if (along <= edge || (axisX ? dz : dx) < 0 || abs(floorAt(candidate, x, z) - y) > 0.18) continue;
    ramp = candidate;
    edge = along;
    if (edge >= 0) break;
  }
  if (!ramp) return;
  // Leave some bend in the downhill knee and ease back up on the landing.
  const slope = clamp((abs(gradient(ramp)) * scale) / origin[5], 0, 0.65);
  pelvis[7] -= clamp((edge + reach) / scale) * slope * (beast ? 0.35 : 0.22);
  return ramp;
}

export function roadHeight(ramp: Solid, x: number, z: number) {
  return ramp.approach === 'steps' && z >= ramp.z - ramp.d / 2 ? topOfStep(ramp, z) : floorAt(ramp, x, z);
}

/** Two-link sagittal solve. During stance the foot moves opposite the
 * character's travel at precisely the same speed. Swing lifts the toe
 * before the heel, with a matching return velocity at contact. */
export function march(
  id: number,
  i: number,
  step: number,
  stride: number,
  drop: number,
  root: M,
  joints: (M | undefined)[],
  hind?: boolean,
  span = stepLength,
  ramp?: Solid,
) {
  const d = i * 2 - 1;
  const { hip, knee, ankle } = hind === undefined ? limb(id, d) : beastLeg(id === 12, d, hind);
  const dz1 = knee[2] - hip[2],
    dy1 = hip[1] - knee[1];
  const dz2 = ankle[2] - knee[2],
    dy2 = knee[1] - ankle[1];
  const u = hypot(dz1, dy1),
    l = hypot(dz2, dy2);
  const phase = gaitClock(hind ? step + PI + 0.081 : step, d);
  const support = stepLength / span;
  const t = max(0, phase - support) / (2 - support);
  // Match ground velocity at both ends of swing, damping the tangent
  // near mid-flight so even a sprint stays inside the leg's reach.
  const length =
    t === 0
      ? stepLength * 0.5 - span * phase
      : stepLength * (t * t * (3 - 2 * t) - 0.5) +
        (span * (2 - support) * t * (1 - t) * (2 * t - 1)) / (1 + 12 * (1 - support) * t * (1 - t));
  let z = (ankle[2] - hip[2]) * (1 - stride) + stride * (length + 0.034);
  let y = hip[1] - ankle[1] + drop - stride * (0.139 + (1 - support) * 0.166) * sin(t * PI) ** 2;
  let pitch = 0;
  if (ramp) {
    // Probe the heel and toe in world space before solving the knee.
    // Pitch about the sole, compensating for the height of the ankle.
    const surface = (offset: number) => {
      const along = hip[2] + z + offset;
      const x = root[3] + root[0] * ankle[0] + root[2] * along;
      const depth = root[11] + root[8] * ankle[0] + root[10] * along;
      const floor = roadHeight(ramp, x, depth);
      return clamp((floor - root[7]) / root[5] + drop, -0.31, 0.31);
    };
    const heel = surface(-0.08),
      toe = surface(0.24);
    pitch = -Math.atan2(toe - heel, 0.32);
    z += ankle[1] * sin(pitch);
    y += ankle[1] * (1 - cos(pitch)) - (0.75 * heel + 0.25 * toe);
  }
  const distance = clamp(hypot(z, y), abs(u - l) + 0.0001, u + l - 0.0001);
  const angle = Math.atan2(z, y);
  const bend = (r: number, other: number) =>
    Math.acos(clamp((r * r + distance * distance - other * other) / (2 * r * distance), -1, 1));
  const direction = hind === false ? -1 : 1;
  const upper = Math.atan2(dz1, dy1) - angle - direction * bend(u, l);
  const lower = Math.atan2(dz2, dy2) - angle + direction * bend(l, u);
  const thigh = multiply(root, pivot(hip, 0, upper));
  const shin = multiply(thigh, pivot(knee, 0, lower - upper));
  const toe = stride * sin(t * TAU) * 0.207 * sin(t * PI);
  joints[(hind ? J.hind : J.leg) + i] = thigh;
  joints[(hind ? J.elbow : J.knee) + i] = shin;
  joints[(hind ? J.palm : J.ankle) + i] = multiply(shin, pivot(ankle, 0, pitch + toe - lower));
}

/** Project the road grade into the contact patch's local axes. Ease the
 * tilt out as the patch crosses a landing. Each stair tread is flat. */
export function roadContact(
  stage: Stage,
  ramp: Solid | undefined,
  p: V,
  width: number,
  alpha: number,
  depth: number,
  yaw = 0,
) {
  if (!ramp || ramp.approach === 'steps') return contact(stage, p, width, alpha, depth, yaw);
  const axisX = ramp.grade?.axis === 'x';
  const edge = axisX ? ramp.w / 2 - abs(p[0] - ramp.x) : ramp.d / 2 - abs(p[2] - ramp.z);
  const slope = gradient(ramp) * clamp(0.5 + edge / (2 * depth));
  const pitch = -Math.atan(slope * (axisX ? sin(yaw) : cos(yaw)));
  const roll = Math.atan(slope * (axisX ? cos(yaw) : -sin(yaw)) * cos(pitch));
  contact(stage, p, width, alpha, depth, yaw, pitch, roll);
}

export function shadowFeet(
  stage: Stage,
  camera: Director,
  joints: (M | undefined)[],
  kind: number,
  r: number,
  yaw: number,
  base: number,
  inspect: boolean,
  beast = false,
  ramp?: Solid,
) {
  for (let j = 0; j < (beast ? 4 : 2); j++) {
    const i = j % 2,
      hind = j >= 2;
    const t = joints[(hind ? J.palm : J.ankle) + i];
    if (!t) continue;
    const side = i * 2 - 1;
    const [x, , z] = (beast ? beastLeg(kind === EnemyId.AshRunner, side, hind) : limb(kind, side)).ankle;
    const foot = at(t, [x, 0.025, z + 0.06]);
    const floor = ramp
      ? roadHeight(ramp, foot[0], foot[2])
      : inspect
        ? 0
        : groundAt(nearby(camera.layout, foot[0], foot[2]), foot[0], foot[2], base + 0.35);
    const height = max(0, foot[1] - floor);
    const p: V = [foot[0], floor + 0.025, foot[2]];
    const amount = clamp(1 - height / 0.28);
    if (amount > 0.048)
      roadContact(
        stage,
        ramp,
        p,
        r * (kind === EnemyId.Brute ? 0.278 : 0.214),
        amount * 0.94,
        r * 0.32,
        yaw + side * 0.232,
      );
  }
}
