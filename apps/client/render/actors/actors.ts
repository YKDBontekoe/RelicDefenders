import { ClassId, WeaponId } from '../../../../packages/content/ids';
import { abilities } from '../../../../packages/content/abilities';
import type { DisplayHero } from '../core/api';
import type { Gesture } from '../core/showcase';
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
  vector,
  pivot as around,
} from '../core/sculpt';
import type { Stage } from '../core/pipeline';
import { heroModel, J, hemLength, bodyScale, type HandPose } from './costumes';
import { classes, weapons } from '../../../../packages/content';
import { defaultAppearance } from '../../../../packages/progression/catalog';
import type { Hero } from '../../../../packages/sim/types';
import { drawWeapon, muzzle, arc, shield, magazineOffset, stringGrip } from './weapons';
import { footCycle, type Traversal } from './locomotion';
import { contact } from '../world/ambient';
import { type AttackPose, clearFloor, meleePose } from './melee-motion';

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
export interface ActionPose extends AttackPose {
  /** Time and gait phase are independent so the feet can stop cleanly. */
  step?: number;
  speed?: number;
  sidestep?: number;
  battle?: boolean;
  lowered?: number;
  pitch?: number;
  aim?: boolean;
  draw?: number;
  charge?: number;
  ready?: number;
  rotor?: number;
  ultimate?: { id: number; progress: number };
  kick?: number;
  shotAge?: number;
  /** Reload progress, 0 to 1. */
  reload?: number;
  travel?: Readonly<Traversal>;
  jump?: boolean;
  slide?: boolean;
  dodge?: boolean;
  down?: boolean;
  celebrate?: boolean;
  opacity?: number;
  detail?: number;
  resident?: boolean;
  /** Menu-only body language, separate from fixed-step combat actions. */
  gesture?: Gesture;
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
/** Shift a two-handed grip as a unit when the far wrist would straighten
 * the elbow. Work before body scaling so short and tall rigs bend alike. */
function fitGrip(m: M, left: V, right: V, span: number) {
  for (const d of sides) {
    const wrist = d < 0 ? left : right;
    const v: V = [wrist[0] - d * span, wrist[1] - 0.356, wrist[2]];
    const reach = sqrt(dot(v, v));
    if (reach <= 0.604) continue;
    for (let j = 0; j < 3; j++) {
      const shift = (0.604 / reach - 1) * v[j];
      m[4 * j + 3] += shift;
      left[j] += shift;
      right[j] += shift;
    }
  }
}
function hold(
  id: number,
  action: ActionPose,
  pitch: number,
  pose: number,
  lowered: number,
  gesture?: Gesture,
): Pose {
  const { time: t, battle, alt, strike = 0, reload = 0, kick = 0 } = action;
  const ready = action.ready ?? Number(!!action.aim);
  const lift = gesture?.lift ?? 0;
  const inset = gesture?.inset ?? 0;
  const gun = id < WeaponId.Bow || id === WeaponId.Crossbow || id === WeaponId.GrenadeLauncher;
  const bow = id === WeaponId.Bow;
  const magic = id === WeaponId.Staff || id === WeaponId.Wand;
  const moving = sin(t * 1.77);
  let weapon: M, offhand: V;
  let secondary: M | undefined;
  if (gun) {
    const loader = sin(reload * PI) ** 2;
    const yaw = battle ? mix(-0.299 - 0.065 * ready - loader * 0.31, -1.301, lowered) : -1.187;
    const resting = [0.39, -0.07, 0.221, 0.51][pose] ?? 0;
    const p =
      (battle ? mix(-0.724 * pitch + 0.013 - 0.112 * ready, 0.436, lowered) : resting - 0.18 * lift) +
      moving * 0.016 +
      loader * (0.411 + pitch * 0.623) -
      kick * (id === WeaponId.Shotgun ? 0.139 : id === WeaponId.RocketLauncher ? 0.071 : 0.091);
    const grip: V = battle
      ? [
          0.172 + 0.026 * ready,
          0.245 + 0.092 * ready + pitch * 0.095 + kick * 0.017 + (action.down ? 0.115 : 0),
          0.219 - 0.063 * kick + 0.051 * loader,
        ]
      : [0.176 - 0.032 * lift, 0.073 + 0.086 * lift, 0.261 + 0.043 * lift];
    const size = id === WeaponId.RocketLauncher ? 0.802 : battle ? 0.898 : 0.807;
    weapon = T(...lerp(grip, [0.171, 0.119, 0.289], lowered), yaw, p, -0.298 * loader, size);
    offhand = at(weapon, [0, -0.009, 0.401]);
    if (reload > 0) {
      const seat: V =
        id === WeaponId.AssaultRifle || id === WeaponId.SniperRifle
          ? sum([0, -0.099, 0.19], magazineOffset(reload))
          : id === WeaponId.Crossbow
            ? [-0.081, 0.171, 0.169]
            : id === WeaponId.GrenadeLauncher || id === WeaponId.Minigun
              ? [-0.157, 0.023, 0.227]
              : id === WeaponId.RocketLauncher
                ? [-0.154, 0.112, 0.023]
                : [0, -0.127, 0.19];
      const grasp = clamp(min(reload, 1 - reload) / 0.255);
      offhand = lerp(offhand, at(weapon, seat), grasp * grasp * (3 - 2 * grasp));
    }
  } else if (bow) {
    weapon = battle
      ? T(
          -0.137 - 0.148 * lowered,
          mix(0.219 + 0.214 * ready + pitch * 0.246, 0.031, lowered),
          0.593 - 0.226 * lowered - 0.065 * kick,
          -0.55 - 0.503 * lowered,
          (0.13 - 0.204 * ready - pitch * 0.704) * (1 - lowered),
          0.513 - 0.616 * ready + 0.693 * lowered - (action.down ? 0.935 : 0),
          0.963,
        )
      : T(0.343, 0.029 + 0.073 * lift, 0.226 + 0.03 * lift, -0.538 + 0.172 * lift, 0.126, -0.374, 0.883);
    offhand = battle ? position(weapon) : [-0.258, -0.146, 0.174];
  } else if (magic) {
    const wand = id === WeaponId.Wand;
    const flick = sin(PI * (1 - (1 - strike) ** (wand ? 2.26 : 1.53)));
    const attacking = wand ? 0.38 * ready + 0.62 * flick : alt ? ready : max(ready * 0.39, flick);
    weapon = T(
      0.397 - (wand ? 0.221 : 0.101) * attacking + 0.031 * lowered,
      0.102 + 0.151 * attacking + 0.021 * moving - (id === WeaponId.Wand ? 0.204 : 0.123) * lowered,
      0.268 + (wand ? 0.279 : 0.183) * attacking - 0.128 * lowered,
      battle ? -0.34 : 0.34,
      battle
        ? mix(
            0.22 + (wand ? 1.145 : alt ? 0.861 : 0.698) * attacking - pitch * 0.42 - kick * 0.17,
            id === WeaponId.Wand ? -2.24 : -0.151,
            lowered,
          )
        : 0.014 + moving * 0.051,
      battle ? mix(-0.29 + (wand ? 0.147 * flick : 0), -0.04, lowered) : -0.11,
      0.843,
    );
    offhand = lerp(
      [
        -0.392 + (wand ? 0.075 : 0.21) * attacking,
        0.204 + 0.217 * attacking + 0.026 * moving + 0.182 * lift,
        0.278 + (wand ? 0.089 : 0.26) * attacking,
      ],
      [-0.319, -0.139 + 0.016 * moving, 0.095],
      lowered,
    );
  } else {
    // The title, camp and portrait have a separate, one-handed carry.
    weapon = T(0.38, 0.092, 0.221, -0.13, id === WeaponId.Hammer ? 0.36 : 0.52, -0.47, 0.812);
    if (heavyMelee.includes(id)) {
      if (id === WeaponId.Greatsword)
        weapon = T(0.282, 0.063 + 0.035 * lift, 0.323, -0.228 + 0.117 * lift, -0.258, PI + 0.148, 0.783);
      if (id === WeaponId.Scythe)
        weapon = T(
          0.386 - 0.021 * lift,
          0.046 + 0.041 * lift,
          0.289,
          0.925 - 0.476 * inset + 0.123 * lift,
          0.143 - 0.066 * inset,
          -0.279 + 0.235 * inset,
          0.817,
        );
      offhand = id === WeaponId.Greatsword ? [-0.236, -0.078, 0.124] : [-0.277, -0.14, 0.153];
    } else if (id === WeaponId.SwordAndShield) {
      offhand = [-0.374, 0.085, 0.276];
      secondary = T(...offhand, -0.417, -0.19, 0.12 * moving, 0.921);
    } else {
      offhand = [-0.326, 0.029, 0.257];
      secondary = T(...offhand, 0.171, 0.413, 0.51, 0.816);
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
// Shoulder pitch, torso turn, lean and knee compression at release.
// Move both grips in one frame so the hands stay attached on hybrid builds.
const releases = [
  [0.23, -0.31, 0.26, 0.14], // Citadel braces into the shock
  [-0.98, 0.28, -0.16, 0.02], // Falling star calls overhead
  [-0.42, -0.29, 0.09, 0.06], // Sky battery points downrange
  [-0.82, -0.21, -0.12, 0.04], // Wild hunt bends back
  [-0.55, 0.46, -0.11, 0.1], // Night parade draws inward
  [-0.21, -0.48, 0.19, 0.08], // Transmutation sweeps across
];
function releasePose(
  action: ActionPose,
  aiming: boolean,
  fall: boolean,
  dash: number,
  slide: number,
  reload: number,
) {
  const cast = action.ultimate;
  return cast &&
    !aiming &&
    !fall &&
    !dash &&
    !slide &&
    !reload &&
    !action.block &&
    !action.guard &&
    !action.parry &&
    !action.celebrate &&
    !action.reducedMotion
    ? releases[abilities[cast.id].classId]
    : undefined;
}

function swingGrips(pose: Pose, angle: number) {
  const swing = around([0, 0.356, 0], 0, angle);
  pose.weapon = multiply(swing, pose.weapon);
  pose.offhand = at(swing, pose.offhand);
  if (pose.secondary) pose.secondary = multiply(swing, pose.secondary);
}

const heavyMelee: readonly number[] = [WeaponId.Greatsword, WeaponId.Scythe, WeaponId.Hammer];
function gripFor(weapon: number, handle: boolean, battle: boolean | undefined, lowered: number): HandPose {
  if (handle) return 'gun';
  if (weapon === WeaponId.Staff || weapon === WeaponId.Wand) return 'spell';
  if (!battle && weapon === WeaponId.Bow) return 'free';
  if ((!battle || lowered > 0.382) && heavyMelee.includes(weapon)) return 'free';
  return 'grip';
}

export function actor(stage: Stage, root: M, hero: DisplayHero, action: ActionPose) {
  const id = hero.classId;
  const a = { ...defaultAppearance(id), ...hero.appearance, cape: 0 };
  const { height, width, head: headScale } = bodyScale(a, id);
  const base = multiply(root, T(0, 0, 0, 0, 0, 0, width, height, 1));
  const t = action.time,
    idle = a.idle;
  const fall = !!action.down;
  const travel = fall ? undefined : action.travel;
  const dash = travel?.dodge ?? Number(!!action.dodge),
    slide = travel?.slide ?? Number(!!action.slide),
    air = travel?.air ?? Number(!!action.jump),
    rise = travel?.rise ?? 0,
    landing = travel?.landing ?? 0,
    bank = travel?.bank ?? 0;
  const ground = (1 - air) * (1 - slide) * (1 - dash);
  const pace = action.speed ?? 0;
  const speed = clamp(pace / 5.5),
    motion = clamp(pace / 1.351),
    run = clamp(((action.speed ?? 0) - 5.5) / 4);
  const gait = action.step ?? t * 8;
  const stride = -sin(gait) * speed * ground;
  const still = 1 - motion;
  const breath = sin(t * 2.39 + id * 0.349) * still;
  const bob = breath * 0.007 + (0.012 - 0.028 * cos(gait * 2)) * speed * ground;
  const turn = action.sidestep ?? 0;
  const across = sin(turn),
    along = cos(turn);
  const pivot = Math.asin(clamp(across, -1, 1)) * 0.643 * motion;
  const weapon = hero.weapon ?? classes[id]?.weapons[0] ?? 0;
  const attack = action.strike ?? 0,
    reload = action.reload ?? 0,
    kick = action.kick ?? 0;
  const drawing = clamp((action.draw ?? 0) / 22);
  const handle = weapon < WeaponId.Bow || weapon === WeaponId.Crossbow || weapon === WeaponId.GrenadeLauncher;
  const ranged = handle || weapon === WeaponId.Bow;
  // A kneeling shooter cannot point a full-length barrel as far down
  // as a standing hero. Only the displayed pose has this limit.
  const pitch = clamp(
    action.pitch ?? 0,
    ranged && fall ? -0.46 : ranged ? mix(-1.08, -0.81, dash) : -1.08,
    1.08,
  );
  const aiming = !!action.aim || attack > 0 || drawing > 0;
  const handsDown = fall && !aiming && !action.block && !reload && (action.shotAge ?? 2) > 0.648;
  const melee = action.battle && weapons[weapon]?.melee;
  const lowered = melee || (!aiming && !action.block && !reload) ? (action.lowered ?? 0) : 0;
  const gesture = action.battle ? undefined : action.gesture;
  const cut = melee ? meleePose(weapon, action, pitch, lowered) : undefined;
  const pose = cut ?? hold(weapon, action, pitch, idle, lowered, gesture);
  const release = releasePose(action, aiming, fall, dash, slide, reload);
  const phase = action.ultimate?.progress ?? 0;
  const peak = 0.27;
  const lift = release ? sin((PI / 2) * (phase < peak ? phase / peak : (1 - phase) / (1 - peak))) ** 2 : 0;
  if (release && lift > 0) swingGrips(pose, release[0] * lift);
  const [spread, lead, hipTurn, spine, hipShift, bend] = stance[id];
  const stanceWeight = action.battle ? 0.574 * still : still;
  const poseShift = action.battle ? 0 : ([0, -0.041, 0.051, 0.097][idle] ?? 0);
  const readyLean =
    (release?.[2] ?? 0) * lift +
    0.121 * air * rise +
    0.188 * landing +
    0.052 * speed +
    0.108 * run +
    (cut?.lean ?? -kick * 0.034) -
    0.276 * pitch * (1 - 0.84 * lowered) +
    bend * stanceWeight +
    poseShift * 0.47 +
    (gesture?.nod ?? 0) * 0.041 +
    (action.battle ? 0.071 * (1 - lowered) : 0);
  const lean = handsDown ? 0.58 : mix(mix(readyLean, 0.47 * along, dash), -0.38 + 0.15 * abs(across), slide);
  const standing =
    0.918 +
    bob -
    (cut?.sink ?? 0) -
    (release?.[3] ?? 0) * lift -
    (id === ClassId.Reaper ? 0.04 : 0) -
    (action.battle ? 0.061 * (1 - lowered) : 0) +
    0.006 * sin(t * 1.57);
  const hipY = fall ? 0.469 : mix(mix(standing - 0.158 * landing, 0.659, dash), 0.377, slide);
  const x = fall
    ? 0
    : cos(gait) * speed * ground * 0.038 +
      0.039 * bank +
      0.017 * still * sin(1.76 * t) +
      hipShift * stanceWeight +
      (gesture?.lean ?? 0);
  const drive = cut && !fall ? cut.advance * (1 - dash) * (1 - slide) * mix(1 - 0.42 * motion, 0.28, air) : 0;
  const hips = T(
    x,
    hipY,
    drive,
    pivot - 0.123 * stride + hipTurn * stanceWeight + (cut?.hips ?? 0),
    0,
    hipShift * stanceWeight,
  );
  const cheer = action.celebrate ? clamp(0.65 + 0.43 * sin(t * 4)) : 0;
  const raiseHand = cheer > 0 && a.celebration !== 2;
  const twist = action.battle
    ? weapon === WeaponId.Bow
      ? 0.563
      : handle
        ? 0.364
        : -0.014
    : 0.037 * breath + poseShift + (gesture?.turn ?? 0);
  const yaw =
    (ranged && action.battle ? -hipTurn : spine) * stanceWeight +
    (release?.[1] ?? 0) * lift +
    0.177 * stride +
    twist * (1 - lowered * 0.84) +
    (cut ? cut.chest - cut.hips : 0);
  const torso = multiply(
    hips,
    T(
      0,
      0.098,
      0,
      yaw - pivot,
      lean + (a.celebration === 2 ? 0.35 * cheer : 0),
      fall
        ? 0.271
        : -0.11 * bank -
            0.31 * across * dash +
            0.204 * across * slide -
            0.054 * stride -
            1.36 * hipShift * stanceWeight +
            (cut?.roll ?? 0),
    ),
  );
  const head = multiply(
    torso,
    T(
      0,
      0.626,
      0.04,
      -yaw * 0.859 -
        hipTurn * stanceWeight -
        (cut?.hips ?? 0) +
        mix(0.098, 0.023, action.ready ?? Number(aiming)) * sin(t * 0.838 + id) +
        (gesture?.look ?? 0),
      -0.43 * pitch - 0.018 * breath - 0.674 * lean + (gesture?.dip ?? 0) + (gesture?.nod ?? 0) * 0.137,
      fall ? 0.15 : -0.017 * sin(t * 1.84) + (gesture?.look ?? 0) * 0.15 - (cut?.roll ?? 0) * 0.62,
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
  const blink = gesture?.still ? 0 : clamp(1 - abs(((t + id * 0.441) % 4.457) - 3.63) / 0.113);
  const eyelids = multiply(head, T(0, 0.001 * blink, 0, 0, 0, 0, 1, 1 - 0.944 * blink, 1));
  set(J.eyes, eyelids);
  if (action.detail === 2) {
    const dx = 0.0028 * (gesture?.glance ?? 0);
    const dy = -0.0023 * (gesture?.dip ?? 0);
    set(J.pupils, multiply(eyelids, T(dx, dy, 0)));
  }
  set(J.belt, hips);
  const hem = hemLength[id];
  if (hem) {
    const fold = min(1, (hipY - 0.054) / hem);
    set(
      J.skirt,
      multiply(hips, T(0, 0, 0, 0.074 * stride, 0.093 * speed, 0, 1, fold, 1 + 0.32 * (1 - fold))),
    );
  }
  // A shoulder-height orbit repeatedly occludes the face in the roster. Keep
  // the stones below the collarbone in portraits, including the still pose.
  const device =
    id === ClassId.Engineer
      ? T(0, 0.212, -0.302, 0, 0, -t * 0.96)
      : gesture
        ? T(0, 0.146, -0.032, t * 1.09 + 0.723)
        : T(0, 0.461, 0, t * 1.09);
  set(J.device, multiply(torso, device));
  const tailSwing = 0.334 * sin(t * 2.47) + 0.116 * sin(t * 3.114 + 0.421) - 0.135 * stride;
  set(J.tail, multiply(hips, T(0, 0, 0, tailSwing, 0.092 * breath + 0.14 * speed)));
  // Let a lowered weapon swing opposite the leading foot. Move a shared
  // grip as one piece and give a free hand or second weapon its own arc.
  if (lowered && motion) {
    const swing = stride * lowered * along;
    const lift = swing * swing * 0.041;
    const reach = 0.119 * swing;
    pose.weapon[7] += lift;
    pose.weapon[11] -= reach;
    pose.offhand[1] += lift;
    pose.offhand[2] += ranged ? -reach : reach;
    if (pose.secondary) {
      pose.secondary[7] += lift;
      pose.secondary[11] += reach;
    }
  }
  if ((fall || slide) && (weapon === WeaponId.Scythe || weapon === WeaponId.Staff)) {
    // Lift a long haft just enough for the ferrule to clear the floor.
    const heel = at(torso, at(pose.weapon, [0, -1.009, 0]));
    const lift = max(0, 0.035 - heel[1]) / torso[5];
    pose.weapon[7] += lift;
    if (cut) cut.offhand[1] += lift;
  }
  if (cut && !lowered) clearFloor(cut, torso, weapon);
  let right = position(pose.weapon),
    left = pose.offhand;
  const handPose = gripFor(weapon, handle, action.battle, lowered);
  if (handPose === 'free') left = sum(left, [-0.011 * sin(t * 1.351), 0.009 * breath, 0.012 * sin(t * 1.37)]);
  const bowInLeft = weapon === WeaponId.Bow && action.battle;
  if (bowInLeft) {
    // The string snaps forward before the fingers leave the cheek.
    const follow = clamp((action.charge ?? 0) / 22) * clamp(1 - (action.shotAge ?? 2) / 0.172);
    right = at(pose.weapon, stringGrip(max(drawing, follow)));
  }
  const shoulderSpan = id === ClassId.Vanguard ? 0.228 : id === ClassId.Alchemist ? 0.223 : 0.192;
  if (action.battle && (ranged || (cut && !cut.secondary))) fitGrip(pose.weapon, left, right, shoulderSpan);
  if (!action.battle && idle === 1 && weapon === WeaponId.Staff) left = sum(left, [-0.021, 0.067, 0.042]);
  if (handsDown) {
    right = [0.273, -0.231, 0.287];
    left = [-0.345, -0.25, 0.285];
  } else if (raiseHand) {
    // The archer grips the bow on the left in battle and on the right
    // in the roster. Only the free hand leaves the equipment.
    const salute = a.celebration === 0;
    const raise: V = salute ? [0.14, 0.694, 0.121] : [0.416, 0.902, 0.13];
    if (bowInLeft) right = lerp(right, raise, cheer);
    else left = lerp(left, [-raise[0], raise[1], raise[2]], cheer);
  }
  const tuck = air * clamp(0.58 + 0.63 * rise);
  const slideYaw = 0.9 * across;
  for (const side of sides) {
    const l = side < 0;
    const hip = at(hips, [side * 0.091, 0, 0]);
    const foot = footCycle(gait % TAU, side, pace);
    const braced = cut ? 1 - lowered : 0;
    const lateral = mix(0.102, action.battle ? 0.237 + 0.064 * braced : spread, stanceWeight);
    // Fold the trailing leg on takeoff. Extend the leading boot as the
    // body descends, then let the hips absorb the landing over planted feet.
    const forward = foot.forward * ground;
    const reach = (l ? 0.271 : -0.234) * air + (l ? 0.325 : -0.301) * dash * (1 - air);
    // Keep the outside leg on its own side in lateral jumps and dodges.
    const lateralReach = side * abs(across) * (0.127 * air + 0.235 * dash * (1 - air));
    const slideReach = l ? 0.658 : 0.433;
    const lift = foot.lift * ground * (1 - landing) + (l ? 0.195 : 0.332) * tuck + (l ? 0 : 0.094) * dash;
    const ankle: V = fall
      ? [side * 0.181, 0.102, l ? -0.411 : 0.32]
      : [
          mix(
            side * lateral * cos(pivot) + (forward * across + lateralReach) / width,
            side * 0.156 * cos(slideYaw) + slideReach * sin(slideYaw),
            slide,
          ),
          mix(0.091 + lift, 0.116, slide),
          mix(
            -side * ((lead + 0.169 * braced) * stanceWeight + lateral * sin(pivot)) +
              along * (forward + reach),
            slideReach * cos(slideYaw) - side * 0.156 * sin(slideYaw),
            slide,
          ),
        ];
    const footYaw = side * (0.244 - 0.182 * motion) + pivot + hipTurn * stanceWeight;
    const worldYaw = Math.atan2(root[2], root[10]) + footYaw;
    let terrainPitch = 0,
      terrainRoll = 0;
    if (action.surface && !action.jump && !fall) {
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
    set(
      socket,
      T(
        ...ankle,
        footYaw,
        terrainPitch +
          foot.pitch * along * ground * (1 - landing) +
          (l ? 0.124 : 0.48) * tuck -
          0.192 * slide,
        terrainRoll,
      ),
    );
    if (!action.jump && !fall && action.detail !== 0 && lift < 0.148 && slide < 0.95) {
      const anchor = at(matrices[socket], [0, -0.085, 0.047]);
      contact(
        stage,
        anchor,
        0.136 * width,
        0.794 * (1 - min(1, lift * 6.66)) * (1 - slide),
        0.218,
        worldYaw,
        terrainPitch,
        terrainRoll,
      );
    }
    const shoulder = at(torso, [side * shoulderSpan, 0.356, 0]);
    const hand = at(torso, l ? left : right);
    const pole: V =
      weapon === WeaponId.Bow && action.battle
        ? l
          ? [-1, 0.048, -0.742]
          : [1, -0.15, -0.26]
        : action.battle && handle && !l
          ? [0.898, -0.684, -0.67]
          : [side * 0.77, -0.69, -0.418];
    // Keep the bend plane with the shoulder. A fixed world-space pole
    // can flip the elbow through the body during a low backhand.
    const elbow = joint(shoulder, hand, action.battle ? vector(torso, pole) : pole, 0.309, 0.303);
    set(l ? J.left : J.right, segment(shoulder, elbow));
    set(
      l ? J.armourL : J.armourR,
      multiply(
        torso,
        T(
          side * (id === ClassId.Vanguard ? 0.224 : id === ClassId.Alchemist ? 0.221 : 0.197),
          0.38,
          0,
          0,
          0,
          -side * (0.064 - 0.46 * max(0, hand[1] - shoulder[1])),
        ),
      ),
    );
    set(
      l ? J.foreL : J.foreR,
      segment(elbow, hand, id === ClassId.Engineer || id === ClassId.Huntress ? 0.846 : 1),
    );
    const raised = raiseHand && (bowInLeft ? !l : l);
    if (!handsDown && !raised && (!l || (handPose !== 'free' && handPose !== 'spell'))) {
      const socket = l && pose.secondary ? pose.secondary : pose.weapon;
      const norm = Math.hypot(socket[1], socket[5], socket[9]);
      const inverted = weapon === WeaponId.Greatsword && !action.battle;
      const offset = handle ? (l ? -0.081 : 0.116) : 0;
      const grip = multiply(
        multiply(torso, socket),
        T(0, 0, 0, 0, offset, inverted ? PI : 0, (handle ? 1.029 : 1) / norm),
      );
      grip[3] = hand[0];
      grip[7] = hand[1];
      grip[11] = hand[2];
      set(l ? J.handL : J.handR, grip);
    } else if (handPose === 'free' && !cheer)
      set(J.handL, T(...hand, -0.038, 0.947 + 0.054 * sin(t * 1.78), 0.171));
    else set(l ? J.handL : J.handR, T(...hand, side * 0.174, -0.113));
  }
  const opacity = action.opacity ?? 1;
  const layer = opacity < 1 ? 'translucent' : 'opaque';
  const key = 'hero' + id + handPose + JSON.stringify(a);
  stage.draw(
    key,
    (s) => heroModel(s, a, id, handPose),
    base,
    0xffffff,
    opacity,
    layer,
    matrices,
    action.detail,
    action.resident ? { kind: 'hero', id, hand: handPose, appearance: a } : undefined,
  );
  const main = multiply(multiply(base, torso), pose.weapon);
  const mechanism =
    ranged && action.battle
      ? { draw: drawing, age: action.shotAge ?? 2, rotor: action.rotor ?? 0, reload }
      : undefined;
  let secondary: M | undefined;
  if (!handsDown) {
    drawWeapon(
      stage,
      main,
      weapon,
      hero.element ?? weapons[weapon]?.element ?? 0,
      hero.skin ?? 0,
      opacity,
      action.detail,
      mechanism,
    );
    if (pose.secondary && !raiseHand) {
      secondary = multiply(multiply(base, torso), pose.secondary);
      if (weapon === WeaponId.SwordAndShield)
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
    if (id === ClassId.Arcanist && !action.battle && !cheer) {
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
    muzzle: at(main, muzzle(weapon, 0, mechanism)),
    weaponPose: main,
    secondaryPose: secondary,
    head: position(matrices[J.head]),
    hand: position(matrices[J.handR]),
  };
}
