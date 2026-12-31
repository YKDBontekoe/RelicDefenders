import type { Player } from '../../../../packages/sim/types';
import {
  type V,
  type M,
  T,
  TAU,
  at,
  clamp,
  sin,
  cos,
  mix,
  multiply,
  pivot,
  segment,
  hypot,
  atan2,
} from '../core/sculpt';
import type { Stage, Environment } from '../core/pipeline';
import { joint } from './actors';
import { steed } from './steed';
import { Hoofprints } from './hoofprints';
import { hoofPhase, MountStride } from './mountStride';

type Surface = (x: number, z: number) => number;
interface Stride {
  phase: number;
  pace: number;
  air: number;
  time: number;
  still: boolean;
  bank?: number;
  settle?: number;
}

const position = (root: M, x: number, z: number, surface: Surface) => {
  const p = at(root, [x, 0, z]);
  return clamp(surface(p[0], p[2]) - root[7], -0.26, 0.26);
};

function limb(rig: M[], i: number, root: M, s: Stride, surface: Surface) {
  const fore = i < 2,
    d = fore ? 1 : -1,
    side = i % 2 ? 1 : -1;
  const { pace, air } = s;
  // A trot moves diagonal pairs. The hind feet lead the forefeet as the gait lengthens into a canter.
  const t = hoofPhase(i, s.phase, pace);
  const stance = 0.54 - 0.23 * pace;
  const progress = clamp((t - stance) / (1 - stance));
  const lift = sin(progress * Math.PI);
  const stride = t < stance ? 1 - (2 * t) / stance : -cos(progress * Math.PI);
  const swing = pace * (0.4 * stride + 0.082 * lift);
  const x = side * (fore ? 0.219 : 0.237);
  const z = d * 0.522 + swing - 0.187 * air * d;
  const ground = position(root, x, z, surface);
  const y = mix(ground + lift * pace * (0.235 + (fore ? 0.062 : 0)), fore ? 0.47 : 0.325, air);
  const hoof: V = [x, y, z];
  const hip = at(rig[0], [x, 1.283, d * 0.46]);
  const ankle: V = [x, y + 0.224, z - 0.059 - 0.096 * lift * pace];
  const knee = joint(hip, ankle, [0, 0, d], fore ? 0.549 : 0.578, fore ? 0.527 : 0.56);
  const first = 3 + i * 4;
  rig[first] = segment(hip, knee);
  rig[first + 1] = segment(knee, ankle);
  rig[first + 2] = segment(ankle, [x, y + 0.085, z]);
  rig[first + 3] = T(...hoof, 0, 0.51 * pace * lift * cos(progress * Math.PI) + 0.41 * air);
}

/** Shared gait for player mounts and caravan animals. Return the saddle transform and the bit
 * anchors so a rider's hands can stay connected without creating new mesh data per frame. */
export function mountPose(root: M, s: Stride, surface: Surface) {
  const { phase, pace, time, air, still } = s;
  const beat = TAU * phase;
  const breath = still ? 0 : 0.007 * sin(time * 2.7);
  const lift = still ? 0 : pace * (0.062 * sin(beat * 2 - 0.25) + 0.028);
  const front = position(root, 0, 0.52, surface),
    back = position(root, 0, -0.52, surface);
  const pitch = clamp(atan2(back - front, 1.04), -0.26, 0.26) * (1 - air);
  const tilt = pitch + (still ? 0 : pace * 0.035 * cos(beat));
  const sway = still ? 0 : (s.bank ?? 0);
  const height = (front + back) * 0.5 * (1 - air) + breath + lift * (1 - air) - (s.settle ?? 0);
  const rig: M[] = [T(0, height, 0, 0, tilt, sway)];
  rig[1] = multiply(
    rig[0],
    pivot(
      [0, 1.35, 0.49],
      0,
      still ? 0 : -0.049 * pace * cos(2 * beat) - 0.045 * sin(time * 1.6) + 0.13 * air,
    ),
  );
  rig[2] = multiply(
    rig[0],
    pivot(
      [0, 1.392, -0.833],
      0,
      0.56 * pace + 0.15 * air,
      still ? 0 : 0.14 * sin(time * 4) + 0.065 * pace * sin(beat),
    ),
  );
  for (let i = 0; i < 4; i++) limb(rig, i, root, s, surface);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    rig[19 + i] = segment(at(rig[1], [0.137 * side, 1.808, 1.327]), at(rig[0], [0.151 * side, 1.812, 0.41]));
  }
  return rig.map((m) => multiply(root, m));
}

export function drawMount(stage: Stage, id: number, rig: M[], near: boolean, alpha = 1) {
  stage.draw(
    'frontier/steed/' + id,
    (s) => steed(s, id),
    rig[0],
    0xffffff,
    alpha,
    alpha < 1 ? 'translucent' : 'opaque',
    rig,
    Number(near),
  );
}

/** Presentation state belongs to this visible actor. The server alone sets riding and speed. */
export class Riding {
  private gait = new MountStride();
  get weight() {
    return this.gait.weight;
  }
  private heading?: number;
  private id = 0;
  private bank = 0;
  private airborne = 0;
  private recovery = 0;
  private jumping = false;
  private prints?: Hoofprints;
  private steer(p: Player, yaw: number, speed: number, env: Environment) {
    const { dt, still } = env;
    const moving = speed > 0.55 && hypot(p.vx, p.vz) > 0.5;
    const angle = moving ? atan2(p.vx, p.vz) : yaw;
    const base = this.heading ?? angle;
    const delta = atan2(sin(angle - base), cos(angle - base));
    // Wrap the heading through ±π. The rider leans with the saddle and straightens as the turn ends.
    this.heading = base + delta * (still ? 1 : 1 - Math.exp(-dt * 13));
    const turn = this.heading - yaw;
    const lean = moving && p.grounded ? clamp(-0.26 * delta, -0.144, 0.144) * clamp(speed / 9) : 0;
    this.bank = still ? 0 : mix(this.bank, lean, 1 - Math.exp(-dt * 10.6));
    if (p.grounded && this.jumping) this.recovery = 0.24;
    if (!p.grounded || still) this.recovery = 0;
    this.jumping = !p.grounded;
    this.airborne = still
      ? Number(this.jumping)
      : mix(this.airborne, Number(this.jumping), 1 - Math.exp(-dt * (p.grounded ? 34 : 16)));
    this.recovery = Math.max(0, this.recovery - dt);
    return yaw + atan2(sin(turn), cos(turn)) * this.weight;
  }
  private groundMarks(stage: Stage, rig: M[], env: Environment, facing: number, seed?: number) {
    if (seed == null || env.still) {
      this.prints = undefined;
      return;
    }
    const stride = this.gait.moving && this.airborne < 0.08 && !this.jumping;
    if (stride) this.prints ??= new Hoofprints();
    this.prints?.contact(seed, rig, facing, stride ? this.gait.contacts() : 0);
    this.prints?.draw(stage, env.dt, env.low);
  }
  sample(
    stage: Stage,
    p: Player,
    yaw: number,
    feet: number,
    speed: number,
    env: Environment,
    surface: Surface,
    near: boolean,
    seed?: number,
  ) {
    const { dt, still } = env;
    if (p.riding != null) this.id = p.riding;
    this.gait.advance(speed, dt, p.riding != null, still);
    const { weight, pace, phase } = this.gait;
    const facing = this.steer(p, yaw, speed, env);
    const step = sin(Math.PI * weight);
    const ground = T(p.x, p.y + feet, p.z, facing);
    const root = multiply(ground, T(0.62 * (1 - weight), 0, 0));
    const settle = 0.083 * sin((Math.PI * this.recovery) / 0.24);
    const stride = {
      phase,
      pace,
      time: env.time,
      air: this.airborne,
      still: !!still,
      bank: this.bank,
      settle,
    };
    const rig = mountPose(root, stride, surface);
    if (!weight) return T(p.x, p.y + feet, p.z, yaw);
    this.groundMarks(stage, rig, env, facing, near ? seed : undefined);
    drawMount(stage, this.id, rig, near, clamp(weight * 2.6));
    const saddle = at(rig[0], [0, 0.798, -0.043]);
    return T(
      mix(p.x, saddle[0], weight) - 0.345 * step * cos(facing),
      mix(p.y + feet, saddle[1], weight) + 0.29 * step,
      mix(p.z, saddle[2], weight) + 0.345 * step * sin(facing),
      facing,
      (0.073 * pace + settle * 0.66) * weight,
      -0.15 * step + this.bank * weight * 0.82,
    );
  }
}
