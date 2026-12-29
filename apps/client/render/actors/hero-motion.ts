import { ClassId } from '../../../../packages/content/ids';
import { blinkAt } from '../core/blink';
import { PI, clamp, cos, sin } from '../core/sculpt';
import type { ActionPose } from './actors';

// The distance clock and foot contacts are shared. Shape the motion above
// the boots, so two classes can move together and carry different weights.
const styles = {
  [ClassId.Vanguard]: { breath: 1.91, step: 0.036, roll: 0.071, twist: 0.157, inertia: 1.14, glance: 0.052 },
  [ClassId.Arcanist]: { breath: 1.74, step: 0.019, roll: 0.036, twist: 0.128, inertia: 0.72, glance: 0.117 },
  [ClassId.Engineer]: { breath: 2.49, step: 0.031, roll: 0.066, twist: 0.166, inertia: 0.97, glance: 0.149 },
  [ClassId.Huntress]: { breath: 2.17, step: 0.024, roll: 0.047, twist: 0.193, inertia: 0.86, glance: 0.157 },
  [ClassId.Reaper]: { breath: 1.62, step: 0.021, roll: 0.043, twist: 0.207, inertia: 0.91, glance: 0.069 },
  [ClassId.Alchemist]: { breath: 2.22, step: 0.041, roll: 0.084, twist: 0.184, inertia: 1.25, glance: 0.102 },
};
export function carriage(id: number) {
  return styles[id as keyof typeof styles] ?? styles[ClassId.Vanguard];
}

/** Pose samples stay independent of frame rate, including pauses and
 * turntable inspection. Recoil and expression always follow the action. */
export class Bearing {
  breath = 0;
  shift = 0;
  drop = 0;
  lean = 0;
  twist = 0;
  roll = 0;
  look = 0;
  follow = 0;
  blink = 0;
  effort = 0;
  dart = 0;
  sample(id: number, action: ActionPose, stride: number, ground: number, still: number) {
    const style = carriage(id);
    const ambient = action.reducedMotion || action.gesture?.still ? 0 : 1;
    const t = action.time;
    const phase = t * style.breath + id * 0.86;
    const inhale = sin(phase) + 0.146 * sin(phase * 2 - 0.8);
    const planted = still * ground * ambient * (1 - (action.guard ?? Number(!!action.block)));
    this.breath = inhale * planted;
    const sway = sin(phase * 0.482) + 0.23 * sin(phase * 1.03 + 0.93);
    this.shift = 0.024 * sway * planted;
    const push = sin(PI * clamp(action.strike ?? 0));
    const recoil = action.kick ?? 0;
    this.effort =
      clamp(0.61 * push + recoil * 0.51 + (action.guard ?? 0) * 0.45 + (action.travel?.landing ?? 0) * 0.63) *
      ambient;
    const press = sin(PI * clamp((action.strike ?? 0) * 2.02)) ** 2;
    this.drop = (0.021 * press + 0.009 * recoil) * style.inertia * ambient;
    const transfer = action.travel?.transfer ?? 0;
    this.lean =
      ambient * (0.096 * transfer * style.inertia - 0.022 * this.breath + 0.039 * push - 0.029 * recoil);
    this.twist = style.twist * stride + ambient * (0.047 * recoil - 0.036 * press);
    this.roll = -style.roll * stride + 0.33 * this.shift;
    // The head stabilizes the eyes while the pelvis passes over the boot.
    this.follow = (0.029 * stride + 0.013 * cos(phase - 0.64) * planted) * ambient;
    const scan = 0.68 * sin(phase * 0.46) + 0.32 * sin(phase * 0.89 + 0.45);
    this.look = style.glance * scan * planted * (action.battle ? 0.26 : 1);
    this.dart = planted * (clamp(3.2 * sin(phase * 1.38) - 1.83) - clamp(3.1 * cos(phase * 0.85) - 1.98));
    this.blink = ambient * blinkAt(id, t);
  }
}
