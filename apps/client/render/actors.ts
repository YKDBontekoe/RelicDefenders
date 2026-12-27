import type { DisplayHero } from './api';
import {
  type V,
  type M,
  at,
  T,
  O,
  Mat,
  PI,
  TAU,
  sin,
  cos,
  sides,
  color,
  sum,
  scale,
  lerp,
  mix,
  sub,
  dot,
  unit,
  clamp,
  sqrt,
  max,
  min,
  abs,
  multiply,
  segment,
  position,
} from './sculpt';
import type { Stage } from './pipeline';
import { heroModel, J, bodyScale } from './costumes';
import { classes, weapons } from '../../../packages/content';
import { defaultAppearance } from '../../../packages/progression/catalog';
import type { Hero } from '../../../packages/sim/types';
import { drawWeapon, muzzle, arc, shield } from './weapons';
import { footCycle } from './locomotion';
import { contact } from './ambient';

export function displayHero(hero: Hero): DisplayHero {
  return {
    classId: hero.classId,
    appearance: hero.appearance,
    weapon: hero.weapons[hero.weapon],
    skin: hero.skins[hero.weapon],
    element: hero.elements[hero.weapon],
    pet:
      hero.pet >= 0
        ? { kind: hero.pet, stage: hero.stage, rare: hero.rare, accessory: hero.accessory }
        : undefined,
  };
}
export interface ActionPose {
  /** Time and gait phase are independent so the feet can stop cleanly. */
  time: number;
  step?: number;
  speed?: number;
  sidestep?: number;
  battle?: boolean;
  pitch?: number;
  aim?: boolean;
  block?: boolean;
  draw?: number;
  /** Attack or reload progress, 0 to 1. */
  strike?: number;
  reload?: number;
  slide?: boolean;
  jump?: boolean;
  dodge?: boolean;
  down?: boolean;
  celebrate?: boolean;
  opacity?: number;
  detail?: number;
  surface?: (x: number, z: number) => number;
}
/** Two-bone IK with a stable bend pole. Allow tiny stretch for extreme poses. */
export function joint(a: V, b: V, pole: V, l1: number, l2: number): V {
  const d = sub(b, a),
    axis = unit(d);
  const dist = max(0.001, sqrt(dot(d, d)));
  const offset = (dist * dist + l1 * l1 - l2 * l2) / (2 * dist);
  const bend = unit(sub(pole, scale(axis, dot(pole, axis))));
  return sum(sum(a, scale(axis, offset)), scale(bend, sqrt(max(0.0021, l1 * l1 - offset * offset))));
}
interface Pose {
  weapon: M;
  offhand: V;
  secondary?: M;
}
function hold(
  id: number,
  t: number,
  pitch: number,
  aim: boolean,
  hit: number,
  reload: number,
  block: boolean,
  battle: boolean,
  pose: number,
  _hero: number,
): Pose {
  const gun = id < 5 || id === 6 || id === 14;
  const bow = id === 5;
  const magic = id === 7 || id === 8;
  const moving = sin(t * 1.77);
  const reloadSwing = sin(reload * PI);
  const kick = sin(max(0, 1 - hit * 1.59) * PI) * Number(hit > 0);
  const attacking = hit > 0 ? sin(PI * hit) : 0;
  let weapon: M, offhand: V;
  let secondary: M | undefined;
  if (gun) {
    const yaw = battle ? (aim ? -0.342 : -0.172) : -1.187;
    const resting = [0.39, -0.07, 0.221, 0.51][pose] ?? 0;
    const p =
      (battle ? -0.726 * pitch + (aim ? -0.039 : -0.164) : resting) +
      moving * 0.016 +
      reloadSwing * 0.785 -
      kick * 0.106;
    const grip: V = battle
      ? [aim ? 0.213 : 0.235, 0.328 + pitch * 0.092 - (aim ? 0 : 0.149), 0.263 - 0.102 * kick]
      : [0.176, 0.073, 0.261];
    const size = id === 4 ? 0.802 : battle ? 0.898 : 0.807;
    weapon = T(...grip, yaw, p, -0.11 * reloadSwing, size);
    offhand = at(weapon, [0, -0.009, 0.401]);
    if (reload > 0) offhand = lerp(offhand, at(weapon, [0, -0.191, 0.19]), reloadSwing);
  } else if (bow) {
    weapon = battle
      ? T(-0.135, 0.268 + pitch * 0.236, 0.574, -0.438, -pitch * 0.704, 0.513 - 0.277 * Number(aim), 0.963)
      : T(0.343, 0.029, 0.226, -0.538, 0.126, -0.374, 0.883);
    offhand = battle ? at(weapon, [0, 0, -0.489]) : [-0.219, -0.095, 0.278];
  } else if (magic) {
    weapon = T(
      0.397 - 0.232 * attacking,
      0.102 + 0.151 * attacking + 0.021 * moving,
      0.268 + 0.192 * attacking,
      battle ? -0.34 : 0.34,
      battle ? 0.22 + 0.58 * attacking - pitch * 0.42 : 0.014 + moving * 0.051,
      battle ? -0.29 : -0.11,
      0.843,
    );
    offhand = [
      -0.392 + 0.21 * attacking,
      0.204 + 0.217 * attacking + 0.026 * moving,
      0.278 + 0.26 * attacking,
    ];
  } else {
    const side = id === 10 ? 1.39 : 1.04;
    const a = hit > 0 ? (hit - 0.5) * PI : 0;
    const swing = sin(a) * attacking;
    const center = block ? 0.171 : 0.38;
    const turn = attacking * side;
    const right: V = [center - 0.32 * swing, 0.092 + 0.224 * turn, 0.221 + 0.265 * attacking];
    const restAngle = id === 11 ? 0.16 : id === 12 ? 0.36 : 0.52;
    weapon = T(
      ...right,
      -0.13 - 0.92 * swing,
      restAngle + 0.95 * turn - 0.35 * pitch,
      -0.47 + 1.75 * swing,
      0.812,
    );
    if (id === 9 || id === 12 || id === 11) {
      if (battle) {
        const crescent = id === 11;
        const yaw = crescent ? 0.97 - 1.921 * swing : -0.019 - 1.813 * swing;
        const pitchAttack = (crescent ? 0.05 : 0.234) + 1.4 * attacking - 0.41 * pitch;
        const grip = block ? 0.122 : 0.263;
        weapon = T(
          grip - 0.403 * swing,
          right[1] + 0.093 * attacking,
          right[2] + 0.086,
          yaw,
          pitchAttack,
          -0.586 + 1.814 * swing,
          0.856,
        );
        offhand = at(weapon, [0, -0.154, 0]);
      } else {
        if (id === 9) weapon = T(0.282, 0.063, 0.323, -0.228, -0.258, PI + 0.148, 0.783);
        if (id === 11) weapon = T(0.386, 0.046, 0.289, 0.925, 0.143, -0.279, 0.817);
        offhand = [-0.223, 0.009, 0.125];
      }
    } else if (id === 13) {
      offhand = block ? [-0.046, 0.236, 0.53] : [-0.374, 0.085, 0.276];
      secondary = T(...offhand, block ? 0.023 : -0.417, block ? 0 : -0.19, 0.12 * moving, 0.921);
    } else {
      offhand = [-0.326 + 0.27 * swing, 0.029 + 0.179 * turn, 0.257 + 0.22 * turn];
      secondary = T(...offhand, 0.171 + 0.88 * swing, 0.413 + 0.83 * turn, 0.51 - 1.46 * swing, 0.816);
    }
  }
  return { weapon, offhand, secondary };
}
const stance = [
  // separation, left foot lead, hip angle, shoulder angle, spine tilt, lean.
  [0.192, 0.099, -0.221, 0.171, -0.027, -0.036],
  [0.111, 0.162, 0.286, -0.128, 0.074, -0.028],
  [0.177, 0.107, 0.342, -0.275, -0.086, 0.053],
  [0.174, 0.157, -0.224, 0.379, 0.049, 0.043],
  [0.199, 0.207, -0.379, 0.234, -0.048, 0.159],
  [0.212, 0.083, 0.176, -0.266, 0.034, 0.079],
];
export function actor(stage: Stage, root: M, hero: DisplayHero, action: ActionPose) {
  const id = hero.classId;
  const a = { ...defaultAppearance(id), ...hero.appearance };
  const { height, width, head: headScale } = bodyScale(a, id);
  const base = multiply(root, T(0, 0, 0, 0, 0, 0, width, height, 1));
  const t = action.time,
    idle = a.idle;
  const dash = !!action.dodge,
    fall = !!action.down,
    slide = !!action.slide;
  const pace = action.speed ?? 0;
  const speed = clamp(pace / 5.5),
    motion = clamp(pace / 1.351),
    run = clamp(((action.speed ?? 0) - 5.5) / 4);
  const gait = action.step ?? t * 8;
  const stride = -sin(gait) * speed;
  const still = 1 - motion;
  const breath = sin(t * 2.39 + id * 0.349) * still;
  const bob = breath * 0.007 + (0.012 - 0.028 * cos(gait * 2)) * speed;
  const turn = action.sidestep ?? 0,
    pitch = clamp(action.pitch ?? 0, -1.08, 1.08);
  const pivot = Math.asin(clamp(sin(turn), -1, 1)) * 0.643 * motion;
  const attack = action.strike ?? 0,
    reload = action.reload ?? 0;
  const weapon = hero.weapon ?? classes[id]?.weapons[0] ?? 0;
  const drawing = clamp((action.draw ?? 0) / 22);
  const handle = weapon < 5 || weapon === 6 || weapon === 14;
  const ranged = handle || weapon === 5;
  const aiming = !!action.aim || attack > 0 || drawing > 0;
  const pose = hold(weapon, t, pitch, aiming, attack, reload, !!action.block, !!action.battle, idle, id);
  const [spread, lead, hipTurn, spine, hipShift, bend] = stance[id];
  const stanceWeight = action.battle ? 0.574 * still : still;
  const poseShift = action.battle ? 0 : ([0, -0.041, 0.051, 0.097][idle] ?? 0);
  const lean = fall
    ? 0.58
    : slide
      ? -0.38
      : dash
        ? 0.47
        : 0.052 * speed +
          0.108 * run -
          0.276 * pitch +
          bend * stanceWeight +
          poseShift * 0.47 +
          (action.battle ? 0.071 : 0);
  const hipY = fall
    ? 0.469
    : slide
      ? 0.377
      : dash
        ? 0.697
        : 0.918 + bob - (id === 4 ? 0.04 : 0) - (action.battle ? 0.061 : 0) + 0.006 * sin(t * 1.57);
  const x = fall ? 0 : cos(gait) * speed * 0.038 + 0.017 * still * sin(1.76 * t) + hipShift * stanceWeight;
  const hips = T(x, hipY, 0, pivot - 0.123 * stride + hipTurn * stanceWeight, 0, hipShift * stanceWeight);
  const cheer = action.celebrate ? clamp(0.65 + 0.43 * sin(t * 4)) : 0;
  const sway = weapons[weapon]?.melee && attack > 0 ? sin((attack - 0.5) * PI * 2) * 0.34 : 0;
  const twist = action.battle
    ? weapon === 5
      ? 0.511
      : handle
        ? 0.364
        : weapon === 11
          ? -0.219
          : weapon === 9
            ? 0.181
            : -0.014
    : 0.037 * breath + poseShift;
  const yaw = (ranged && action.battle ? -hipTurn : spine) * stanceWeight + 0.177 * stride + twist - sway;
  const torso = multiply(
    hips,
    T(
      0,
      0.098,
      0,
      yaw - pivot,
      lean + (a.celebration === 2 ? 0.35 * cheer : 0),
      fall ? 0.271 : -0.054 * stride - 1.36 * hipShift * stanceWeight,
    ),
  );
  const head = multiply(
    torso,
    T(
      0,
      0.626,
      0.04,
      -yaw * 0.859 - hipTurn * stanceWeight + (aiming ? 0.023 : 0.098) * sin(t * 0.838 + id),
      -0.43 * pitch - 0.018 * breath - 0.674 * lean,
      fall ? 0.15 : -0.017 * sin(t * 1.84),
      headScale / width,
      headScale / (0.5 + 0.5 * height),
      headScale,
    ),
  );
  const matrices: M[] = [];
  function set(idx: number, m: M) {
    matrices[idx] = multiply(base, m);
  }
  set(J.torso, torso);
  set(J.head, head);
  const blink = clamp(1 - abs(((t + id * 0.441) % 4.457) - 3.63) / 0.113);
  set(J.eyes, multiply(head, T(0, 0.001 * blink, 0, 0, 0, 0, 1, 1 - 0.944 * blink, 1)));
  set(J.belt, hips);
  set(J.device, multiply(torso, id === 2 ? T(0, 0.212, -0.302, 0, 0, -t * 0.96) : T(0, 0.461, 0, t * 1.09)));
  set(
    J.mantle,
    multiply(
      torso,
      T(
        0,
        0.437,
        0,
        0.074 * sin(t * 2.9),
        0.05 + 0.417 * speed + 0.033 * breath + 0.163 * run,
        0.021 * sin(t * 3.1),
      ),
    ),
  );
  const tailSwing = 0.334 * sin(t * 2.47) + 0.116 * sin(t * 3.114 + 0.421) - 0.135 * stride;
  set(
    J.tail,
    multiply(
      hips,
      T(0, 0, 0, a.cape ? -0.489 + 0.315 * tailSwing : tailSwing, 0.092 * breath + 0.14 * speed),
    ),
  );
  let right = position(pose.weapon),
    left = pose.offhand;
  if (weapon === 5 && action.battle) {
    left = position(pose.weapon);
    right = at(pose.weapon, [0, 0, -0.491 - 0.135 * drawing]);
  }
  if (!action.battle && idle === 1 && weapon === 7) left = sum(left, [-0.021, 0.067, 0.042]);
  if (fall) {
    right = [0.273, -0.231, 0.287];
    left = [-0.345, -0.25, 0.285];
  } else if (cheer > 0) {
    if (a.celebration === 0) left = lerp(left, [-0.14, 0.694, 0.121], cheer);
    if (a.celebration === 1 || a.celebration === 3) left = lerp(left, [-0.428, 0.973, 0.13], cheer);
  }
  for (const side of sides) {
    const l = side < 0;
    const hip = at(hips, [side * 0.091, 0, 0]);
    const foot = footCycle(gait % TAU, side, pace);
    const land = action.jump ? (l ? 0.177 : 0.321) : 0;
    const lateral = mix(0.102, action.battle ? 0.237 : spread, stanceWeight);
    const ankle: V = slide
      ? [side * 0.156, 0.116, l ? 0.658 : 0.433]
      : fall
        ? [side * 0.181, 0.102, l ? -0.411 : 0.32]
        : [
            side * lateral * cos(pivot) + (foot.forward * sin(turn)) / width,
            0.091 + foot.lift + land,
            -side * (lead * stanceWeight + lateral * sin(pivot)) +
              cos(turn) * foot.forward +
              (action.jump ? (l ? 0.319 : -0.195) : 0),
          ];
    const footYaw = side * (0.244 - 0.182 * motion) + pivot + hipTurn * stanceWeight;
    const worldYaw = Math.atan2(root[2], root[10]) + footYaw;
    let terrainPitch = 0,
      terrainRoll = 0;
    if (action.surface && !action.jump && !slide && !fall) {
      const step = at(base, ankle);
      const support = (f: number, d: number) => {
        const x = step[0] + sin(worldYaw) * f + cos(worldYaw) * d;
        const z = step[2] + cos(worldYaw) * f - sin(worldYaw) * d;
        return clamp((action.surface!(x, z) - root[7]) / height, -0.229, 0.304);
      };
      const back = support(-0.055, 0),
        front = support(0.149, 0);
      const dy = front - back;
      terrainPitch = -clamp(Math.atan2(dy, 0.204), -0.624, 0.624);
      terrainRoll = clamp(Math.atan2(support(0.035, 0.045) - support(0.035, -0.045), 0.09), -0.28, 0.28);
      ankle[1] += back + dy * (0.055 / 0.204) + abs(dy) * 0.089;
    }
    const knee = joint(hip, ankle, [sin(pivot) + side * 0.267, 0, cos(pivot)], 0.432, 0.421);
    set(l ? J.thighL : J.thighR, segment(hip, knee));
    set(l ? J.shinL : J.shinR, segment(knee, ankle));
    const socket = l ? J.footL : J.footR;
    set(socket, T(...ankle, footYaw, terrainPitch + foot.pitch * cos(turn), terrainRoll));
    if (!action.jump && !slide && !fall && action.detail !== 0 && foot.lift < 0.148) {
      const anchor = at(matrices[socket], [0, -0.085, 0.047]);
      contact(
        stage,
        anchor,
        0.136 * width,
        0.794 * (1 - min(1, foot.lift * 6.66)),
        0.218,
        worldYaw,
        terrainPitch,
        terrainRoll,
      );
    }
    const shoulder = at(torso, [side * (id === 0 ? 0.228 : id === 5 ? 0.223 : 0.192), 0.356, 0]);
    const hand = at(torso, l ? left : right);
    const pole: V =
      weapon === 5 && action.battle
        ? [side, 0.048, -0.742]
        : action.battle && handle && !l
          ? [0.898, -0.684, -0.67]
          : [side * 0.77, -0.69, -0.418];
    const elbow = joint(shoulder, hand, pole, 0.309, 0.303);
    set(l ? J.left : J.right, segment(shoulder, elbow));
    set(
      l ? J.armourL : J.armourR,
      multiply(
        torso,
        T(
          side * (id === 0 ? 0.224 : id === 5 ? 0.221 : 0.197),
          0.38,
          0,
          0,
          0,
          -side * (0.064 - 0.46 * max(0, hand[1] - shoulder[1])),
        ),
      ),
    );
    set(l ? J.foreL : J.foreR, segment(elbow, hand, id === 2 || id === 3 ? 0.846 : 1));
    if ((weapon < 5 || weapon === 6 || weapon === 14) && !fall && !cheer) {
      const grip = multiply(multiply(torso, pose.weapon), T(0, 0, 0, 0, l ? -0.081 : 0.116, 0, 1.235));
      grip[3] = hand[0];
      grip[7] = hand[1];
      grip[11] = hand[2];
      set(l ? J.handL : J.handR, grip);
    } else set(l ? J.handL : J.handR, T(...hand, side * 0.174, -0.113));
  }
  const opacity = action.opacity ?? 1;
  const layer = opacity < 1 ? 'translucent' : 'opaque';
  const key = 'hero' + id + JSON.stringify(a);
  stage.draw(key, (s) => heroModel(s, a, id), base, 0xffffff, opacity, layer, matrices, action.detail);
  const main = multiply(multiply(base, torso), pose.weapon);
  if (!fall) {
    drawWeapon(
      stage,
      main,
      weapon,
      hero.element ?? weapons[weapon]?.element ?? 0,
      hero.skin ?? 0,
      opacity,
      action.detail,
      drawing,
    );
    if (pose.secondary && cheer === 0) {
      const secondary = multiply(multiply(base, torso), pose.secondary);
      if (weapon === 13)
        stage.draw(
          'guard' + a.dye + a.trim,
          (s) => shield(s, color(a.dye), color(a.trim), arc, 0.84),
          secondary,
          0xffffff,
          opacity,
          layer,
        );
      else drawWeapon(stage, secondary, weapon, hero.element, hero.skin, opacity, action.detail);
    }
    if (id === 1 && !action.battle && !cheer) {
      const p = at(matrices[J.handL], [0, 0.126 + 0.016 * sin(t * 2), 0]);
      stage.draw(
        'orison',
        (s) => {
          s.crystal(O, 0.052, 0.149, 0x55c7ff);
          s.group(T(0, 0, 0, 0, -0.47), () => s.hoop(O, 0.081, 0.003, 0x63d6ff, Mat.Light));
        },
        T(...p, t * 1.27),
      );
      stage.light(p, 0x4ab4ff, 0.52, 0.79);
    }
  }
  return {
    muzzle: at(main, muzzle(weapon)),
    head: position(matrices[J.head]),
    hand: position(matrices[J.handR]),
  };
}
