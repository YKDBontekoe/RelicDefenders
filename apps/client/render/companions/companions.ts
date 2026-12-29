import { CompanionId } from '../../../../packages/content/ids';
import type { Environment, Stage } from '../core/pipeline';
import type { Director } from '../core/camera';
import {
  type V,
  type M,
  type Sculpt,
  T,
  PI,
  sides,
  at,
  pivot,
  multiply,
  sum,
  lerp,
  clamp,
  sin,
  cos,
  abs,
} from '../core/sculpt';
import { contact, mote, halo, band, line } from '../world/ambient';

import { type Companion, B, H, wingOrigin, rump, flying, coat, eyeLine, quadruped } from './companion-kit';
import { body, face } from './companion-beasts';
import { wings, bird, spirit } from './companion-fliers';
import { golem, slime, mimic, beetle } from './companion-constructs';
export type { Companion } from './companion-kit';

/** All fifteen species share a small set of moving attachment points.
 * Coordinates are in the bind pose, with the ground at y=0. */
export function petModel(s: Sculpt, spec: Companion) {
  const p = coat(spec),
    i = p.id,
    acc = spec.accessory ?? 0;
  if (i === CompanionId.MechanicalOwl || i === CompanionId.Phoenix || i === CompanionId.FrostFinch)
    bird(s, p, acc);
  else if (i === CompanionId.StoneGolem) golem(s, p, acc);
  else if (i === CompanionId.Slime) slime(s, p, acc);
  else if (i === CompanionId.Mimic) mimic(s, p, acc);
  else if (i === CompanionId.ClockworkBeetle) beetle(s, p, acc);
  else if (i === CompanionId.GlassMoth || i === CompanionId.RiftRay) spirit(s, p, acc);
  else {
    body(s, p);
    face(s, p, acc);
    if (i === CompanionId.BabyDragon) wings(s, p);
  }
}
export interface PetPose {
  scale?: number;
  speed?: number;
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
  const x = clamp(1 - abs(delta) / (delta < 0 ? 0.079 : 0.129));
  return x * x * (3 - 2 * x);
}

function wingJoints(p: M, bones: M[], id: number, d: number, t: number, activity: number, pulse: number) {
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
  const flap = (sin(t * rate) * 0.338 - 0.046 * sin(2 * t * rate) + 0.068) * activity;
  const roll = beetle ? 0.17 + flap * 0.35 : ray ? flap * 0.69 - 0.064 : flap + 0.062 + pulse * 0.5;
  const yaw = id === CompanionId.GlassMoth ? 0.413 - 0.4 * flap : beetle ? 0.012 : 0.242 + flap * 0.24;
  bones[wing] = multiply(p, pivot(base, yaw * d, flap * 0.333, d * roll));
}
/** Keep the lowest support point on the ground through the stance phase.
 * A hoof has a flat sole while rounded paw pads sit just below the toes. */
function alignSole(leg: M, paw: number, hoof: boolean, bounce: number, lift: number) {
  const heel = (paw + (hoof ? -0.028 : 0.026)) * leg[6] - (hoof ? 0 : 0.024 * abs(leg[6]));
  const toe = (paw + 0.102) * leg[6] + (hoof ? 0 : 0.009);
  leg[7] = 0.077 * Math.max(0, lift) - bounce - Math.min(heel, toe);
}

function drawCompanionEffects(
  stage: Stage,
  lens: Director,
  e: Environment,
  spec: Companion,
  root: M,
  joints: M[],
  shadow: V,
  size: number,
  pulse: number,
  t: number,
) {
  const { kind: id, rare } = spec;
  const focus = at(root, [0, 0.422, 0.063]);
  if (
    rare ||
    id === CompanionId.SpiritFox ||
    id === CompanionId.Phoenix ||
    id === CompanionId.RiftRay ||
    pulse > 0.01
  ) {
    const c = coat(spec).accent;
    halo(stage, lens, focus, size * (0.542 + pulse * 0.5), c, 0.136 + 0.472 * pulse);
    for (let i = 0; i < (e.low ? 3 : 8); i++) {
      const a = t * 1.264 + i * 3.648;
      const q = (i * 0.842 + t * 0.746) % 1;
      mote(
        stage,
        at(root, [cos(a) * (0.34 + pulse * 0.236), 0.232 + q * 0.695, sin(a) * 0.484]),
        size * 0.022,
        c,
        sin(q * PI) * 0.741,
        1.49,
      );
    }
    if (pulse > 0.09) {
      band(
        stage,
        [shadow[0], shadow[1] + 0.079, shadow[2]],
        size * (0.517 + 0.38 * pulse),
        c,
        pulse,
        true,
        true,
      );
      stage.light(focus, c, 3, pulse);
      if (id === CompanionId.BabyDragon || id === CompanionId.ThunderWolf || id === CompanionId.FrostFinch) {
        const from = at(joints[B.head], [0, 0.555, 0.437]),
          dist = 3 + pulse * 5;
        const target = at(root, [0, 0.94, dist]);
        line(stage, from, target, size * 0.042, c, 0.733 * pulse);
        for (let i = 0; i < 11; i++) {
          const v = i / 11;
          const a = lerp(from, target, v);
          mote(
            stage,
            sum(a, [sin(i * 4.3 + t * 14) * v * 0.421, 0.347 * v * cos(i * 2.4 + t * 19), 0]),
            size * (0.097 + v * 0.338),
            c,
            0.675 * pulse,
            1.55,
            i,
            t * 8,
          );
        }
      }
    }
  }
}

export function drawPet(
  stage: Stage,
  lens: Director,
  e: Environment,
  point: V,
  yaw: number,
  spec: Companion,
  pose: PetPose = {},
) {
  const id = spec.kind,
    age = spec.stage ?? 0,
    rare = !!spec.rare;
  const t = e.still ? 0 : e.time + (pose.phase ?? 0),
    speed = e.still ? 0 : clamp((pose.speed ?? 0) / 4.3);
  const air = flying(id),
    flight = pose.hover ?? 0.42;
  const f = e.still ? 0 : 1;
  const pulse = sin(PI * (pose.cast ?? 0)) ** 2;
  const size = (pose.scale ?? 1) * (0.909 + 0.061 * age);
  const walk =
    t * (id === CompanionId.StoneGolem ? 8.21 : id === CompanionId.ClockworkBeetle ? 17.43 : 11.37);
  const legs = quadruped(id);
  const otter = id === CompanionId.TideOtter;
  const beetle = id === CompanionId.ClockworkBeetle;
  const jump = id === CompanionId.Mimic || id === CompanionId.Slime;
  const stride = abs(cos(walk));
  const bounce = jump
    ? (0.009 + speed * 0.111) * abs(sin(t * (id === CompanionId.Slime ? 4.7 : 3.64)))
    : beetle
      ? 0.012 * speed * stride
      : (legs ? 0.038 : 0.034) * stride * speed;
  // The moth's long hindwing streamers sweep below its body on a downstroke.
  const clearance = id === CompanionId.GlassMoth ? Math.max(flight, 0.337) : flight;
  const hover = air ? clearance + 0.046 * f * sin(3.9 * t) + 0.024 * f * cos(2.2 * t) : bounce * f;
  const pitch =
    (air ? 0.054 * f * sin(2.4 * t) + 0.089 * speed : jump ? 0.066 * f * cos(t * 3.1) : 0) - 0.071 * pulse;
  const rise = (hover + (jump ? abs(pitch) * 0.238 : 0) + 0.127 * pulse) * size;
  const breath =
    f *
    (jump
      ? (id === CompanionId.Slime ? 0.068 : 0.027) * cos(t * 5)
      : (beetle || id === CompanionId.StoneGolem ? 0.003 : 0.012) * sin(t * (2.91 + id * 0.052)));
  const width = size * (1 + 0.5 * breath);
  const tall = size * (1 - breath);
  const root = T(
    point[0],
    point[1] + rise,
    point[2],
    yaw,
    pitch,
    air ? 0.071 * f * sin(2.91 * t) : 0,
    width,
    tall,
    width,
  );
  const joints: M[] = [];
  const attention = (pose.attention ?? 0) * f;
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
        : 0.044 * f * sin(t * 2.35) - 0.24 * pulse - 0.297 * Math.abs(attention),
      id === CompanionId.Mimic ? 0 : 0.095 * f * cos(t * 1.83) - 0.158 * attention,
    ),
  );
  const face = id === CompanionId.Slime || id === CompanionId.RiftRay ? root : joints[B.head];
  const blink = f * blinkAt(t, id);
  const shut = 1 - blink * (owl ? 0.853 : 0.949);
  joints[B.iris] = multiply(face, T(0, (eyeLine[id] ?? H[1]) * (1 - shut), 0, 0, 0, 0, 1, shut, 1));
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
        0.247 * attention,
      f * (id === CompanionId.Mimic ? 0.049 : 0.108) * sin(t * 2.58) + 0.28 * pulse,
    ),
  );
  joints[B.crest] = multiply(
    root,
    pivot([0, 0.234, 0], f * sin(2.734 * t) * 0.116, f * 0.176 * sin(2.329 * t), f * 0.121 * cos(2.6 * t)),
  );
  for (const d of sides) {
    if (air || beetle) wingJoints(root, joints, id, d, t, f, pulse);
    if (legs || otter || id === CompanionId.GlassMoth) {
      const ear = d > 0 ? B.rightEar : B.leftEar;
      const base: V = id === CompanionId.GlassMoth ? [d * 0.046, 0.758, 0.181] : [0.147 * d, 0.731, 0.177];
      const twitch = sin(21.3 * t) * clamp((cos(1.81 * t + d * 0.579 + id) - 0.886) / 0.114);
      joints[ear] = multiply(
        face,
        pivot(
          base,
          0,
          0.038 * f * sin(t * 3.47 + d) - 0.13 * abs(attention),
          d * (0.215 * f * twitch + 0.056 * speed * sin(walk) + 0.128 * abs(attention)),
        ),
      );
    }
    const hip = d > 0 ? B.rightHip : B.leftHip;
    const arm = d > 0 ? B.rightArm : B.leftArm;
    const swing = sin(walk) * speed * d;
    const lift = speed * d * cos(walk);
    if (beetle) {
      // Alternating tripods support the body with three feet throughout a stride.
      for (const row of [-1, 0, 1]) {
        const joint = row < 0 ? hip : row > 0 ? arm : d > 0 ? B.rightMiddle : B.leftMiddle;
        const sign = row === 0 ? -1 : 1;
        const move = pivot(
          [d * 0.172, 0.322, row * 0.137],
          d * sign * 0.219 * swing,
          0,
          d * 0.19 * Math.max(0, -sign * lift),
        );
        move[7] -= bounce;
        joints[joint] = multiply(root, move);
      }
    } else if (legs) {
      // Lift each diagonal pair on the return stroke. The other pair meets the floor.
      for (const rear of [false, true]) {
        const side = rear ? 1 : -1;
        const atHip = pivot([0.125 * d, 0.375, rear ? -0.131 : 0.129], 0, side * 0.497 * swing);
        const paw = rear ? -0.157 : 0.188;
        alignSole(atHip, paw, id === CompanionId.MossStag, bounce, -lift * side);
        joints[rear ? hip : arm] = multiply(root, atHip);
      }
    } else {
      const legMotion = air ? d * 0.173 * f * sin(t * 2.4) : jump ? 0 : 0.479 * swing;
      const leg = pivot(
        [0.117 * d, 0.294, id === CompanionId.StoneGolem ? 0 : -0.106],
        0,
        legMotion - 0.12 * pulse,
      );
      if (otter) alignSole(leg, -0.157, false, bounce, -lift);
      if (id === CompanionId.StoneGolem) {
        const heel = -0.087 * leg[6];
        const toe = 0.161 * leg[6];
        leg[7] = 0.068 * Math.max(0, -lift) - bounce - Math.min(heel, toe);
      }
      joints[hip] = multiply(root, leg);
      const reach = otter
        ? f * 0.146 * sin(3.116 * t) + 0.29 * abs(attention)
        : id === CompanionId.StoneGolem
          ? 0.067 * f * cos(t * 1.917)
          : 0;
      joints[arm] = multiply(
        root,
        pivot(
          [0.136 * d, 0.417, 0.108],
          0,
          -legMotion -
            reach -
            (id === CompanionId.StoneGolem || id === CompanionId.BabyDragon || otter ? pulse * 1.144 : 0),
          d * (id === CompanionId.StoneGolem ? 0.115 * sin(t * 2.319) * f : otter ? -0.049 * f : 0),
        ),
      );
    }
  }
  const detail = pose.detail ?? (e.low ? 0 : 1);
  const key = 'pet/' + id + '/' + age + '/' + Number(rare) + '/' + (spec.accessory ?? 0);
  stage.draw(key, (s) => petModel(s, spec), root, 0xffffff, 1, 'opaque', joints, detail);
  const shadow = pose.floor ?? point;
  contact(
    stage,
    [shadow[0], shadow[1] + 0.029, shadow[2]],
    size * (air ? 0.529 : 0.429),
    air ? 0.267 : 0.619,
    size * 0.434,
  );
  drawCompanionEffects(stage, lens, e, spec, root, joints, shadow, size, pulse, t);
}
