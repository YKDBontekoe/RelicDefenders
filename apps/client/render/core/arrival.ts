import { type V, clamp, cos, lerp, mix, scale, sin, sub, sum } from './sculpt';

/** The live shoulder camera at the end of the sweep. */
export interface Landing {
  pivot: V;
  eye: V;
  yaw: number;
  pitch: number;
  fov: number;
}
/** Where a sweep begins, relative to the hero it ends on. */
export interface Sweep {
  turn: number;
  pitch: number;
  reach: number;
  /** Move the opening aim from the hero toward the middle of the field. */
  aim: V;
}
/** Ask the level whether a lens can move in a straight line, and whether it can see along one. */
interface Level {
  open(from: V, to: V): boolean;
  sees(from: V, to: V): boolean;
}
const openingLens = 0.94;
const steps = 28;
/** Pitch and share of the full distance. A low, wide view shows the most, a steep one clears most roofs. */
const openings = [
  [-0.5, 1],
  [-0.5, 0.78],
  [-0.66, 1],
  [-0.66, 0.78],
  [-0.5, 0.58],
  [-0.9, 1],
  [-0.9, 0.7],
  [-0.66, 0.5],
  [-0.9, 0.4],
] as const;

/** Drift while the title is up, then glide down and come to rest without a jolt. */
export function glide(progress: number) {
  const t = clamp((progress - 0.14) / 0.86);
  return 0.07 * progress * (2 - progress) + 0.93 * t * t * t * (t * (6 * t - 15) + 10);
}
function boom(yaw: number, pitch: number, distance: number): V {
  return [-sin(yaw) * cos(pitch) * distance, -sin(pitch) * distance, -cos(yaw) * cos(pitch) * distance];
}
/** The camera at a share of the way down. It matches the live camera exactly at 1. */
export function sweepPose(sweep: Sweep, end: Landing, share: number) {
  const left = 1 - share;
  const yaw = end.yaw + sweep.turn * left;
  const pitch = mix(sweep.pitch, end.pitch, share);
  // Equal ratios per step keep the last metres from rushing at the hero.
  const near = Math.max(0.5, Math.hypot(...sub(end.eye, end.pivot)));
  const distance = near * (sweep.reach / near) ** left;
  const focus = lerp(sweep.aim, end.pivot, 1 - left * left);
  const settle = sub(end.eye, sum(end.pivot, boom(end.yaw, end.pitch, near)));
  const eye = sum(sum(focus, boom(yaw, pitch, distance)), scale(settle, share ** 3));
  return { eye, yaw, pitch, fov: mix(openingLens, end.fov, share), focus };
}
/** Follow the sweep backwards from the hero, which is known to stand in the open. */
function clear(sweep: Sweep, end: Landing, level: Level, strict: boolean) {
  let last = end.eye;
  for (let i = steps - 1; i >= 0; i--) {
    const { eye } = sweepPose(sweep, end, i / steps);
    if (!level.open(last, eye)) return false;
    if (strict && i > steps * 0.4 && !level.sees(eye, end.pivot)) return false;
    last = eye;
  }
  return true;
}
/** Find the widest sweep that never enters a wall. Prefer one that keeps the hero in view. */
export function planSweep(end: Landing, span: number, level: Level): Sweep | undefined {
  const aim: V = [end.pivot[0] * 0.55, end.pivot[1], end.pivot[2] * 0.55];
  for (const strict of [true, false])
    for (const [pitch, share] of openings)
      for (const turn of [1.15, -1.15, 0.75, -0.75, 0.4, -0.4, 0]) {
        const sweep = { turn, pitch, reach: span * share, aim };
        if (clear(sweep, end, level, strict)) return sweep;
      }
  return;
}
