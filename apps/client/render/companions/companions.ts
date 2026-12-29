import { CompanionId } from '../../../../packages/content/ids';
import type { Environment, Stage } from '../core/pipeline';
import type { Director } from '../core/camera';
import {
  type V,
  type M,
  type Sculpt,
  PI,
  sides,
  at,
  pivot,
  multiply,
  sum,
  lerp,
  sin,
  cos,
  abs,
} from '../core/sculpt';
import { contact, mote, halo, band, line } from '../world/ambient';

import { type Companion, B, coat } from './companion-kit';
import { type PetPose, companionMotion } from './companion-motion';
export type { PetPose } from './companion-motion';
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
  const motion = companionMotion(e, point, yaw, spec, pose);
  const { root, joints, size, t, speed, walk, f, pulse, bounce, attention, air, beetle, legs, otter, jump } =
    motion;
  for (const d of sides) {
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
        const length = id === CompanionId.MossStag ? 0.488 : id === CompanionId.EmberLynx ? 0.435 : 0.506;
        const atHip = pivot([0.125 * d, 0.375, rear ? -0.131 : 0.129], 0, side * length * swing);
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
          ? 0.067 * f * cos(t * 1.917) + 0.078 * speed * sin(walk - 0.267) * d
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
