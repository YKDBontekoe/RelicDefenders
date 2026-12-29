import { CompanionId } from '../../../../packages/content/ids';
import {
  type V,
  type M,
  T,
  TAU,
  PI,
  pivot,
  multiply,
  sides,
  max,
  abs,
  sin,
  cos,
  clamp,
} from '../core/sculpt';
import type { Environment } from '../core/pipeline';
import { type Companion, B, H, wingOrigin, rump, flying, eyeLine, quadruped } from './companion-kit';

export interface PetPose {
  scale?: number;
  speed?: number;
  /** Accumulated planar travel in metres, independent of oscillating idles. */
  distance?: number;
  phase?: number;
  /** Signed response to a nearby hero, in a menu tableau only. */
  attention?: number;
  cast?: number;
  detail?: number;
  /** Fraction of life-size flight height. */
  hover?: number;
  floor?: V;
}
/** Blinks land between looks, with a different period and phase per species. */
function blinkAt(t: number, id: number) {
  const period = 3.09 + ((id * 1.194) % 1.93);
  const mid = (t + ((id * 0.481) % 1.6)) % period;
  const delta = mid - (period - 0.38);
  const x = clamp(1 - (abs(delta) - 0.034) / (delta < 0 ? 0.089 : 0.142));
  return x * x * (3 - 2 * x);
}

function wingJoints(
  p: M,
  bones: M[],
  id: number,
  d: number,
  t: number,
  activity: number,
  pulse: number,
  speed: number,
) {
  const wing = d > 0 ? B.rightWing : B.leftWing;
  const beetle = id === CompanionId.ClockworkBeetle,
    ray = id === CompanionId.RiftRay;
  const base: V = [d * wingOrigin[0], wingOrigin[1], wingOrigin[2]];
  const rate = ray
    ? 3.9
    : id === CompanionId.GlassMoth
      ? 12.52
      : id === CompanionId.Phoenix
        ? 5.2
        : id === CompanionId.FrostFinch
          ? 10.1
          : id === CompanionId.MechanicalOwl
            ? 6.43
            : 7.6;
  // A fast downstroke, then a short pause while the wings collect air.
  const phase = t * rate + d * 0.045 * sin(t * 1.63);
  const glide = ray ? 0.36 : id === CompanionId.Phoenix ? 0.63 : 0.17;
  const collect = beetle ? 1 : 1 - glide * (1 - 0.47 * speed) * clamp(2.5 * (cos(t * 1.9) - 0.46));
  const flap = (sin(phase) * 0.338 - 0.046 * sin(2 * phase)) * activity * collect + 0.068 * activity;
  const roll = beetle ? 0.17 + flap * 0.35 : ray ? flap * 0.69 - 0.064 : flap + 0.062 + pulse * 0.5;
  const yaw = id === CompanionId.GlassMoth ? 0.413 - 0.4 * flap : beetle ? 0.012 : 0.242 + flap * 0.24;
  bones[wing] = multiply(p, pivot(base, yaw * d, flap * 0.333, d * roll));
}

// The mission follower supplies distance after smoothing and catch-up.
// Isolated turntables can still scrub one cycle from time alone.
function phaseFor(id: number, t: number, scale: number, distance?: number) {
  const golem = id === CompanionId.StoneGolem;
  const beetle = id === CompanionId.ClockworkBeetle;
  if (distance === undefined) return t * (golem ? 8.21 : beetle ? 17.43 : 11.37);
  const length = golem
    ? 1.86
    : beetle
      ? 1.18
      : id === CompanionId.TideOtter
        ? 1.38
        : id === CompanionId.MossStag
          ? 1.71
          : 1.55;
  return ((distance / (scale * length)) % 1) * TAU;
}

function hopHeight(id: number, t: number, walk: number, speed: number) {
  const arc = abs(sin(walk * 0.5));
  const idle = 0.009 * abs(sin(t * (id === CompanionId.Slime ? 4.7 : 3.64)));
  return idle + speed * 0.128 * arc * (2 - arc);
}

export function companionMotion(e: Environment, point: V, yaw: number, spec: Companion, pose: PetPose) {
  const id = spec.kind,
    age = spec.stage ?? 0;
  const t = e.still ? 0 : e.time + (pose.phase ?? 0),
    speed = e.still ? 0 : clamp((pose.speed ?? 0) / 4.3);
  const air = flying(id),
    flight = pose.hover ?? 0.42;
  const f = e.still ? 0 : 1;
  const cast = clamp(pose.cast ?? 0);
  const pulse = sin(PI * cast) ** 2;
  const crouch = sin(PI * clamp(cast / 0.293)) ** 2 * f;
  const settle = sin(PI * clamp((cast - 0.671) / 0.329)) ** 2 * f;
  const size = (pose.scale ?? 1) * (0.909 + 0.061 * age);
  const walk = e.still ? 0 : phaseFor(id, t, size, pose.distance);
  const legs = quadruped(id);
  const otter = id === CompanionId.TideOtter;
  const beetle = id === CompanionId.ClockworkBeetle;
  const jump = id === CompanionId.Mimic || id === CompanionId.Slime;
  const stride = abs(cos(walk));
  const bounce = jump
    ? hopHeight(id, t, walk, speed)
    : beetle
      ? 0.012 * speed * stride
      : (legs ? 0.038 : 0.034) * stride * speed;
  // The moth's long hindwing streamers sweep below its body on a downstroke.
  const clearance = id === CompanionId.GlassMoth ? max(flight, 0.35) : flight;
  const hover = air
    ? clearance + 0.044 * f * sin((3.21 + 0.138 * id) * t) + 0.023 * f * cos(2.2 * t)
    : bounce * f;
  const pitch =
    (air ? 0.054 * f * sin(2.4 * t) + 0.089 * speed : jump ? 0.066 * f * cos(t * 3.1) : 0) +
    0.058 * crouch -
    0.071 * pulse;
  const rise = (hover + (jump ? abs(pitch) * 0.238 : 0) + 0.127 * pulse) * size;
  const compression = compressionAt(id, t, walk, speed, f, crouch, settle);
  const width = size / Math.sqrt(1 - compression);
  const tall = size * (1 - compression);
  const root = T(
    point[0],
    point[1] + rise,
    point[2],
    yaw,
    pitch,
    air ? 0.054 * f * sin(2.91 * t) + 0.042 * f * sin(1.462 * t + id) : 0,
    width,
    tall,
    width,
  );
  const joints: M[] = [];
  const motion = {
    root,
    joints,
    size,
    t,
    speed,
    walk,
    f,
    pulse,
    bounce,
    air,
    beetle,
    legs,
    otter,
    jump,
    attention: (pose.attention ?? 0) * f,
  };
  expression(motion, id, crouch, settle);
  return motion;
}

function expression(motion: ReturnType<typeof companionMotion>, id: number, crouch: number, settle: number) {
  const { attention } = motion;
  const { root, joints, t, speed, f, pulse, legs, otter } = motion;
  const rest = f * (1 - speed) * (1 - pulse);
  const listen = rest * clamp(3.8 * (cos(t * 1.392 + id) - 0.722));
  const snuffle = legs || otter ? 0.151 * listen * (0.814 + 0.186 * sin(t * 18.6)) : 0;
  const nod = f * 0.037 * sin(t * (1.97 + id * 0.093)) + snuffle + 0.119 * crouch + 0.051 * settle;
  const owl = id === CompanionId.MechanicalOwl;
  const glance = owl
    ? 0.419 * Math.tanh(3.2 * sin(1.217 * t)) * cos(0.78 * t)
    : 0.215 * sin(t * 0.97) * cos(t * 0.65);
  const headAngle =
    (glance * f * (1 - speed * 0.64) + attention * 0.51) * (id === CompanionId.StoneGolem ? 0.815 : 1);
  const neck: V =
    id === CompanionId.StoneGolem
      ? [0, 0.546, 0]
      : id === CompanionId.Mimic
        ? [0, 0.447, -0.212]
        : id === CompanionId.ClockworkBeetle
          ? [0, 0.372, 0.171]
          : H;
  joints[B.head] = multiply(
    root,
    pivot(
      neck,
      id === CompanionId.Mimic ? 0 : headAngle,
      id === CompanionId.Mimic
        ? -0.247 - f * 0.109 * sin(t * 3.91) - pulse * 0.229
        : nod - 0.24 * pulse - 0.297 * Math.abs(attention),
      id === CompanionId.Mimic
        ? 0
        : 0.073 * f * cos(t * 1.83) - 0.158 * attention + (owl ? 0.137 : 0.067) * listen,
    ),
  );
  const face = id === CompanionId.Slime || id === CompanionId.RiftRay ? root : joints[B.head];
  const blink = f * blinkAt(t, id);
  const shut = 1 - blink * (owl || id === CompanionId.StoneGolem ? 0.893 : 1.024);
  joints[B.iris] = multiply(face, T(0, (eyeLine[id] ?? H[1]) * (1 - shut), 0, 0, 0, 0, 1, shut, 1));
  secondaryMotion(motion, id, crouch, listen, face);
}

function secondaryMotion(
  motion: ReturnType<typeof companionMotion>,
  id: number,
  crouch: number,
  listen: number,
  face: M,
) {
  const { attention, root, joints, t, speed, walk, f, pulse, air, beetle, legs, otter } = motion;
  const tail =
    id === CompanionId.Mimic
      ? 0.066
      : id === CompanionId.SpiritFox || id === CompanionId.MossStag
        ? 0.411
        : id === CompanionId.ThunderWolf
          ? 0.289
          : 0.224;
  joints[B.tail] = multiply(
    root,
    pivot(
      id === CompanionId.Mimic ? [0, 0.397, 0] : rump,
      tail * f * sin(t * (otter ? 4.93 : id === CompanionId.EmberLynx ? 2.963 : 3.52)) * (1 + 0.54 * speed) -
        0.247 * attention +
        0.144 * speed * sin(walk - 0.68),
      f * (id === CompanionId.Mimic ? 0.049 : 0.108) * sin(t * 2.58) + 0.28 * pulse,
    ),
  );
  joints[B.crest] = multiply(
    root,
    pivot([0, 0.234, 0], f * sin(2.734 * t) * 0.116, f * 0.176 * sin(2.329 * t), f * 0.121 * cos(2.6 * t)),
  );
  for (const d of sides) {
    if (air || beetle) wingJoints(root, joints, id, d, t, f, pulse, speed);
    if (legs || otter || id === CompanionId.GlassMoth) {
      const ear = d > 0 ? B.rightEar : B.leftEar;
      const base: V = id === CompanionId.GlassMoth ? [d * 0.046, 0.758, 0.181] : [0.147 * d, 0.731, 0.177];
      const twitch = sin(21.3 * t) * clamp((cos(1.81 * t + d * 0.579 + id) - 0.886) / 0.114);
      joints[ear] = multiply(
        face,
        pivot(
          base,
          0,
          0.038 * f * sin(t * 3.47 + d) - 0.13 * abs(attention) + 0.152 * crouch - 0.217 * pulse,
          d *
            (0.215 * f * twitch + 0.073 * speed * sin(walk - 0.31) + 0.128 * abs(attention) + 0.143 * listen),
        ),
      );
    }
  }
}

function compressionAt(
  id: number,
  t: number,
  walk: number,
  speed: number,
  f: number,
  crouch: number,
  settle: number,
) {
  const jump = id === CompanionId.Mimic || id === CompanionId.Slime;
  const beetle = id === CompanionId.ClockworkBeetle;
  const breath =
    f *
    (jump
      ? (id === CompanionId.Slime ? 0.068 : 0.027) * cos(t * 5)
      : (beetle || id === CompanionId.StoneGolem ? 0.003 : 0.012) * sin(t * (2.91 + id * 0.052)));
  // Compress on contact, stretch on takeoff. Work around the floor
  // origin so the feet and the base of the gel keep their contact points.
  const recoil = (id === CompanionId.StoneGolem || beetle ? 0.014 : 0.065) * (crouch + 0.42 * settle);
  const squash = id === CompanionId.Slime ? speed * 0.137 * cos(walk) + 0.089 * crouch : 0;
  return breath + recoil + squash;
}
