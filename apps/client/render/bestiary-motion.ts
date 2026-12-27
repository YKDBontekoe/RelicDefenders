import type { Director } from './camera';
import type { Stage } from './pipeline';
import { type M, type V, T, at, PI, TAU, abs, sin, cos, hypot, max, clamp, multiply, pivot } from './sculpt';
import { Joint as J } from './bestiary-sculpt';
import { limb } from './bestiary-raiders';
import { beastLeg } from './bestiary-hounds';
import { contact } from './ambient';
import { groundAt } from '../../../packages/content/layout';

export const stepLength = 0.585;
export function gaitClock(step: number, side: number) {
  return ((((step + (side > 0 ? 0 : PI)) % TAU) + TAU) % TAU) / PI;
}
export function marchPivot(step: number, stride: number, wind: number, strike: number) {
  const dip = 0.021 + 0.047 * cos(step) ** 2;
  return T(0, -stride * dip - 0.052 * wind - 0.089 * strike, 0.032 * strike);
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
  const t = max(0, phase - 1);
  const length = stepLength * (0.5 - phase + 2 * t * t * (3 - 2 * t));
  const z = (ankle[2] - hip[2]) * (1 - stride) + stride * (length + 0.034);
  const y = hip[1] - ankle[1] + drop - stride * 0.139 * sin(t * PI) ** 2;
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
  joints[(hind ? J.palm : J.ankle) + i] = multiply(shin, pivot(ankle, 0, toe - lower));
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
) {
  for (let j = 0; j < (beast ? 4 : 2); j++) {
    const i = j % 2,
      hind = j >= 2;
    const t = joints[(hind ? J.palm : J.ankle) + i];
    if (!t) continue;
    const side = i * 2 - 1;
    const [x, , z] = (beast ? beastLeg(kind === 12, side, hind) : limb(kind, side)).ankle;
    const foot = at(t, [x, 0.025, z + 0.06]);
    const floor = inspect ? 0 : groundAt(camera.layout, foot[0], foot[2], base + 0.35);
    const height = max(0, foot[1] - floor);
    const p: V = [foot[0], floor + 0.025, foot[2]];
    const amount = clamp(1 - height / 0.28);
    if (amount > 0.048)
      contact(stage, p, r * (kind === 1 ? 0.278 : 0.214), amount * 0.94, r * 0.32, yaw + side * 0.232);
  }
}
