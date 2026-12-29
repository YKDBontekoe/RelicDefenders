import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { View } from '../core/api';
import { type V, T, abs, at, clamp, cos, hypot, min, PI, sin, sub } from '../core/sculpt';
import { angleTo, CrowdMotion, traffic, visitors } from './square';
import { cast, visitorModel } from './trades';
import { cascade, visitorPose } from './errands';
import { drawPet } from '../companions/companions';
import { walkSurface } from '../actors/locomotion';
import { contact, halo, mote } from './ambient';
import { handwork } from './instruments';
import { livingRelic } from './livingRelic';
import { arc, edge } from '../actors/weapons';

const clocks = new WeakMap<Director, { run: string; time: number; motion: CrowdMotion }>();
export function squareClock(lens: Director, view: Extract<View, { mode: 'mission' }>, e: Environment) {
  const run = view.snapshot.config.runId;
  const now = view.snapshot.tick / 30;
  let state = clocks.get(lens);
  if (!state || state.run !== run || abs(state.time - now) > 0.42) {
    state = { run, time: now, motion: new CrowdMotion() };
    clocks.set(lens, state);
  } else if (!e.still) {
    const delta = now - state.time;
    state.time += e.dt * (1 + clamp(delta * 3, -0.41, 0.41));
  }
  return { t: e.still ? 0 : state.time, motion: state.motion };
}
function inFrame(lens: Director, x: number, y: number, z: number, radius: number) {
  const p = lens.project(x, y, z);
  if (p.depth < -radius) return false;
  const padding = (radius * lens.height) / (2 * Math.tan(lens.fov / 2) * Math.max(0.01, p.depth));
  return p.x > -padding && p.x < lens.width + padding && p.y > -padding && p.y < lens.height + padding;
}
function finches(stage: Stage, lens: Director, e: Environment, t: number) {
  const span = e.low ? 2 : 5;
  for (let i = 0; i < span; i++) {
    const a = 0.338 * t + i * 0.398;
    const r = 6.9 + 2.6 * sin(i * 3.843 + 0.477 * t);
    const x = sin(a) * r,
      z = cos(a) * r;
    const height = 3.236 + 1.84 * sin(a * 2.7 + i * 0.9) + 0.489 * sin(t * 1.41 + i);
    if (!inFrame(lens, x, height, z, 0.7)) continue;
    drawPet(
      stage,
      lens,
      e,
      [x, height, z],
      a + PI * 0.5,
      { kind: i % 3 === 2 ? 10 : 13 },
      { hover: 0, scale: i % 3 === 2 ? 0.446 : 0.474, phase: i * 0.253, speed: 2.41, detail: 0 },
    );
  }
}
export function townsfolk(
  stage: Stage,
  lens: Director,
  e: Environment,
  view: Extract<View, { mode: 'mission' }>,
  frame = squareClock(lens, view, e),
) {
  const { t, motion } = frame;
  const me = view.snapshot.players.find((p) => p.id === view.me);
  const near = me ? clamp(1 - hypot(me.x, me.z) * 0.245) : 0;
  if (inFrame(lens, 0, 2.4, 0, 3.8)) livingRelic(stage, lens, e, near);
  const walkers = motion.update(t, traffic(t, view.home?.decor, view.snapshot.players, view.encounter));
  for (const p of walkers) {
    const a = cast[p.id],
      v = visitors[p.id];
    if (!inFrame(lens, p.x, 1, p.z, 1.52)) continue;
    const y = walkSurface(lens.layout, 10, p.x, p.z, 0) + 0.012;
    const foot: V = [p.x, y, p.z];
    const d = hypot(...sub(lens.eye, [p.x, y + 1, p.z]));
    if (lens.dialogueBlend > 0.042 && d < 4.8) continue;
    // A close camera can put a visitor ahead of the hero near the lens.
    // Use the same camera-to-hero cutaway as other players.
    const radius = 0.42 * a.width;
    const visible = lens.foreground(foot, radius, 1.8 * a.height, 'peer');
    if (!visible) continue;
    const encounter = view.encounter;
    if (me && encounter?.id === p.id && !e.still) {
      const blend = clamp(min(t - encounter.start, encounter.until - t) * 3.14);
      p.yaw += angleTo(p.yaw, Math.atan2(me.x - p.x, me.z - p.z)) * blend;
    }
    const root = T(...foot, p.yaw, 0, 0, a.width, a.height, a.depth);
    const detail = d < (e.low ? 6.6 : 10.91) ? 1 : 0;
    const pose = visitorPose(p, root, t, me, e.still);
    contact(stage, [p.x, y + 0.004, p.z], radius, 0.68 * visible, 0.272, p.yaw);
    stage.draw(
      'visitor/' + p.id,
      (s) => visitorModel(s, p.id),
      root,
      0xffffff,
      1,
      'opaque',
      pose,
      detail,
      { kind: 'visitor', id: p.id },
      visible,
    );
    if (v.trade === 'player') {
      for (let j = 0; j < 3; j++) {
        const gem = at(root, cascade(t, j));
        const c = [0xff7831, arc, 0xffd055][j];
        mote(stage, gem, 0.119, c, visible);
        halo(stage, lens, gem, 0.253, c, 0.77 * visible);
        if (!e.low)
          for (let k = 1; k <= 6; k++)
            mote(stage, at(root, cascade(t - 0.013 * k, j)), 0.067 - 0.008 * k, c, (1 - k * 0.14) * visible);
      }
    } else if (v.trade === 'acolyte') {
      const spark = at(pose[handwork.main], [0, -0.304, 0]);
      halo(stage, lens, spark, 0.352, edge, 0.61 * visible);
      if (d < 12) stage.light(spark, edge, 1.836, 0.803 * visible);
    } else if (v.trade === 'keeper') {
      const angle = p.yaw + 0.416 * sin(t * 1.16);
      const scout = at(root, [-0.832 + 0.143 * cos(t), 0, 0.46 + 0.175 * sin(t * 2.17)]);
      drawPet(
        stage,
        lens,
        e,
        scout,
        angle,
        { kind: v.coat === 9 ? 12 : 2 },
        { scale: 0.893, phase: p.id, speed: min(4, p.speed + 0.72), detail: d > 13 ? 0 : 1 },
      );
    }
  }
  finches(stage, lens, e, t);
}
