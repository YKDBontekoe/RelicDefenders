import { AbilityId, ClassId, WeaponId } from '../../../../packages/content/ids';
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
import { heroBody, heroHands, J, hemLength, bodyScale, type HandPose } from './costumes';
import { classes, weapons } from '../../../../packages/content';
import { defaultAppearance } from '../../../../packages/progression/catalog';
import type { Hero } from '../../../../packages/sim/types';
import { drawWeapon, muzzle, elements, shield, magazineOffset, stringGrip } from './weapons';
import { Bearing, carriage } from './hero-motion';
import { expressionKeys, lowerLip, eyePose } from './faces';
import { footCycle, type Traversal } from './locomotion';
import { contact } from '../world/ambient';
import { type AttackPose, clearFloor, meleePose } from './melee-motion';

export function displayHero(hero: Hero): DisplayHero {
  return {
    classId: hero.classId,
    appearance: hero.appearance,
    prestige: hero.prestige,
    weapon: hero.weapons[hero.weapon],
    skin: hero.skins[hero.weapon],
    finish: hero.finishes?.[hero.weapon],
    element: hero.elements[hero.weapon],
    pet:
      hero.pet >= 0
        ? { kind: hero.pet, stage: hero.stage, rare: hero.rare, accessory: hero.accessory, form: hero.form }
        : undefined,
  };
}
export interface ActionPose extends AttackPose {
  /** Time and gait phase are independent so the feet can stop cleanly. */
  step?: number;
  speed?: number;
  sidestep?: number;
  battle?: boolean;
  riding?: number;
  /** The weapon of this hand is in the air. */
  empty?: 'main' | 'off';
  lowered?: number;
  pitch?: number;
  aim?: boolean;
  draw?: number;
  charge?: number;
  ready?: number;
  rotor?: number;
  ultimate?: { id: number; progress: number };
  cast?: { ability: number; progress: number };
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
/** Gather the top of the trouser leg under the belt when the knee rises.
 * The knee, boot and measured stride remain on the original IK solution. */
function trouserLeg(hip: V, knee: V) {
  const leg = segment(hip, knee);
  const flex = clamp((0.386 + leg[5]) * 4.12);
  const gather = 0.092 * flex * sqrt(flex);
  leg[7] -= gather;
  leg[5] += gather;
  leg[4] *= 1 - 0.363 * flex;
  leg[6] *= 1 - 0.363 * flex;
  return leg;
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
        weapon = T(0.255, 0.063 + 0.035 * lift, 0.323, -0.228 + 0.117 * lift, -0.258, PI + 0.106, 0.783);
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

// Keep each wrist inside the two-bone reach. The grip, staff and its muzzle
// share one pose. A shot keeps priority over the additive release gesture.
function castPose(pose: Pose, ability: number, k: number, shot: number, weapon: number) {
  const recover = 1 - clamp((k - 0.37) / 0.63);
  const drive = sin((PI / 2) * clamp(k * 4.83)) * recover * recover * (3 - 2 * recover);
  const recoil = sin(PI * clamp((k - 0.23) * 1.47)) * recover;
  const weight = drive * (1 - 0.72 * shot);
  const star = ability === AbilityId.FallingStar,
    pull = ability === AbilityId.Singularity,
    frost = ability === AbilityId.Hoarfrost,
    prism = ability === AbilityId.SunPrism;
  const sweep = sin(PI * k);
  const turn = (drive * (pull ? -0.17 : 0.21) - 0.16 * recoil + 0.06 * sweep) * (1 - 0.79 * shot);
  // An off-class weapon may occupy both hands. Keep both grips and their
  // sockets intact while the chest and shoulders carry the gesture.
  if (weapon !== WeaponId.Staff && weapon !== WeaponId.Wand) return turn * 0.81;
  const left: V = star
    ? [-0.29, 0.86, 0.23]
    : pull
      ? [-0.49 + 0.29 * recoil, 0.42, 0.47 - 0.27 * recoil]
      : frost
        ? [-0.61, 0.19, 0.34]
        : prism
          ? [-0.14, 0.39, 0.575]
          : [-0.38, 0.52, 0.53];
  pose.offhand = lerp(pose.offhand, left, drive * (1 - 0.31 * shot));
  const tilt = (star ? -0.42 : frost ? 0.76 : pull ? 0.28 : 0.61) * drive - 0.36 * recoil;
  const grip = pose.weapon;
  grip[3] += weight * (frost ? 0.11 : prism ? -0.14 : 0.035);
  grip[7] += weight * (star ? 0.49 : pull ? 0.23 : 0.17);
  grip[11] += weight * (star ? -0.12 : 0.16) - 0.073 * recoil;
  pose.weapon = multiply(grip, T(0, 0, 0, 0.33 * weight, tilt * (1 - shot), weight * (star ? 0.13 : -0.17)));
  return turn;
}

// Torso rotation, wrist pitch, counterturn and balance point. A small negative
// lobe after release transfers weight back to the feet and the supporting hand.
const gestures: Partial<Record<number, readonly [number, number, number, number]>> = {
  [AbilityId.ShieldRush]: [-0.38, 0.41, 0.05, 0.16],
  [AbilityId.IronOath]: [0.24, -0.54, 0.17, 0.32],
  [AbilityId.WarHorn]: [-0.16, -0.69, -0.05, 0.4],
  [AbilityId.Earthsplitter]: [0.39, 0.6, 0.4, 0.24],
  [AbilityId.ScatterCharge]: [-0.41, -0.38, -0.36, 0.21],
  [AbilityId.FieldRepair]: [0.19, 0.39, 0.03, 0.35],
  [AbilityId.Overclock]: [-0.23, -0.59, 0.15, 0.28],
  [AbilityId.Bombardment]: [0.35, -0.37, 0.1, 0.39],
  [AbilityId.SplitShot]: [0.28, -0.14, 0.21, 0.17],
  [AbilityId.BriarField]: [-0.26, 0.38, -0.09, 0.31],
  [AbilityId.Quarry]: [0.13, -0.39, 0.04, 0.28],
  [AbilityId.Vault]: [-0.38, -0.57, -0.24, 0.22],
  [AbilityId.BloodPrice]: [0.29, -0.49, -0.09, 0.33],
  [AbilityId.ShadeStep]: [-0.41, 0.24, -0.33, 0.17],
  [AbilityId.GraveChill]: [-0.28, -0.62, 0.01, 0.38],
  [AbilityId.Harvest]: [0.57, 0.27, 0.57, 0.32],
  [AbilityId.VenomFlask]: [-0.34, -0.34, -0.22, 0.25],
  [AbilityId.FlashFire]: [0.42, 0.23, 0.32, 0.19],
  [AbilityId.StormVial]: [-0.15, -0.71, 0.19, 0.27],
  [AbilityId.Elixir]: [0.29, -0.41, -0.14, 0.43],
};
function gesturePose(pose: Pose, id: number, k: number, busy: number) {
  const cue = gestures[id];
  if (!cue || k <= 0 || k >= 1 || busy >= 1) return 0;
  const [turn, pitch, returnTurn, peak] = cue;
  const release = clamp((k - peak) / (1 - peak));
  const weight = sin(PI * 0.5 * (k < peak ? k / peak : 1 - release)) ** 2 * (1 - busy);
  const trail = sin(PI * release) ** 2 * (1 - busy);
  swingGrips(pose, pitch * weight - 0.26 * trail * Math.sign(pitch));
  return turn * weight - returnTurn * trail;
}

function swingGrips(pose: Pose, angle: number) {
  const swing = around([0, 0.356, 0], 0, angle);
  pose.weapon = multiply(swing, pose.weapon);
  pose.offhand = at(swing, pose.offhand);
  if (pose.secondary) pose.secondary = multiply(swing, pose.secondary);
}

// Individual recovery travel in radians, in weapon catalog order.
const settle = [0.026, 0.066, 0.052, 0.012, 0.083, 0.038, 0.041, 0.051, 0.029, 0, 0, 0, 0, 0, 0.058];
const heavyMelee: readonly number[] = [WeaponId.Greatsword, WeaponId.Scythe, WeaponId.Hammer];
function gripFor(weapon: number, handle: boolean, battle: boolean | undefined, lowered: number): HandPose {
  if (handle) return 'gun';
  if (weapon === WeaponId.Staff || weapon === WeaponId.Wand) return 'spell';
  if (!battle && weapon === WeaponId.Bow) return 'free';
  if ((!battle || lowered > 0.382) && heavyMelee.includes(weapon)) return 'free';
  return 'grip';
}

type Outfit = ReturnType<typeof defaultAppearance>;

// Sample travel before combat so grounding and the displayed firing pitch use
// exactly the same blend, including a fall that interrupts a dodge.
class Gait {
  curl = 0;
  fall = false;
  dash = 0;
  slide = 0;
  air = 0;
  rise = 0;
  landing = 0;
  bank = 0;
  ground = 0;
  pace = 0;
  speed = 0;
  motion = 0;
  run = 0;
  gait = 0;
  stride = 0;
  still = 0;
  readonly bearing = new Bearing();
  breath = 0;
  bob = 0;
  across = 0;
  along = 0;
  pivot = 0;

  sample(id: number, action: ActionPose) {
    const t = action.time;
    this.fall = !!action.down;
    const travel = this.fall ? undefined : action.travel;
    this.curl = travel?.flip.tuck ?? 0;
    this.dash = travel?.dodge ?? Number(!!action.dodge);
    this.slide = travel?.slide ?? Number(!!action.slide);
    this.air = travel?.air ?? Number(!!action.jump);
    this.rise = travel?.rise ?? 0;
    this.landing = travel?.landing ?? 0;
    this.bank = travel?.bank ?? 0;
    this.ground = (1 - this.air) * (1 - this.slide) * (1 - this.dash);
    this.pace = action.speed ?? 0;
    this.speed = clamp(this.pace / 5.5);
    this.motion = clamp(this.pace / 1.351);
    this.run = clamp((this.pace - 5.5) / 4);
    this.gait = action.step ?? t * 8;
    this.stride = -sin(this.gait) * this.speed * this.ground;
    this.still = 1 - this.motion;
    this.bearing.sample(id, action, this.stride, this.ground, this.still);
    this.breath = this.bearing.breath;
    // Brief compression just after contact, followed by a longer rise.
    const beat = this.gait * 2 - 0.27;
    const step = carriage(id).step * (0.32 - cos(beat) - 0.19 * cos(beat * 2));
    this.bob = this.breath * 0.008 + step * this.speed * this.ground - this.bearing.drop;
    const turn = action.sidestep ?? 0;
    this.across = sin(turn);
    this.along = cos(turn);
    this.pivot = Math.asin(clamp(this.across, -1, 1)) * 0.643 * this.motion;
  }
}

class Equipment {
  weapon = 0;
  reload = 0;
  kick = 0;
  drawing = 0;
  handle = false;
  ranged = false;
  pitch = 0;
  aiming = false;
  handsDown = false;
  lowered = 0;
  cut?: ReturnType<typeof meleePose>;
  pose!: Pose;
  release?: number[];
  lift = 0;
  casting = 0;

  sample(
    hero: DisplayHero,
    action: ActionPose,
    id: number,
    idle: number,
    gesture: Gesture | undefined,
    steps: Gait,
  ) {
    const { fall, dash } = steps;
    const weapon = hero.weapon ?? classes[id]?.weapons[0] ?? 0;
    const attack = action.strike ?? 0,
      reload = action.reload ?? 0,
      kick = action.kick ?? 0;
    const drawing = clamp((action.draw ?? 0) / 22);
    const handle =
      weapon < WeaponId.Bow || weapon === WeaponId.Crossbow || weapon === WeaponId.GrenadeLauncher;
    const ranged = handle || weapon === WeaponId.Bow;
    // A kneeling shooter cannot point a full-length barrel as far down
    // as a standing hero. Only the displayed pose has this limit.
    const pitch = clamp(
      action.pitch ?? 0,
      ranged && fall ? -0.46 : ranged ? mix(-1.08, -0.81, dash) : -1.08,
      1.08,
    );

    this.weapon = weapon;
    this.reload = reload;
    this.kick = kick;
    this.drawing = drawing;
    this.handle = handle;
    this.ranged = ranged;
    this.pitch = pitch;
    this.grips(action, idle, gesture, attack, steps);
    this.casting = this.sampleCast(id, action, steps, attack);
  }
  private sampleCast(id: number, action: ActionPose, steps: Gait, attack: number) {
    const { weapon, reload, kick, drawing } = this;
    const { fall, dash } = steps;
    const cast = action.cast;
    if (!cast || abilities[cast.ability]?.classId !== id) return 0;
    const busy = clamp(attack + kick + drawing + (action.aim ? 0.86 : 0));
    return !action.reducedMotion &&
      !fall &&
      !steps.slide &&
      !reload &&
      !action.block &&
      !action.guard &&
      !action.parry &&
      !action.celebrate
      ? id === ClassId.Arcanist
        ? dash
          ? 0
          : castPose(this.pose, cast.ability, cast.progress, busy, weapon)
        : gesturePose(this.pose, cast.ability, cast.progress, max(busy, dash * 0.46))
      : 0;
  }
  private grips(action: ActionPose, idle: number, gesture: Gesture | undefined, attack: number, steps: Gait) {
    const { fall } = steps;
    const { weapon, pitch, reload, drawing } = this;
    const aiming = !!action.aim || attack > 0 || drawing > 0;
    const handsDown = fall && !aiming && !action.block && !reload && (action.shotAge ?? 2) > 0.648;
    const melee = action.battle && weapons[weapon]?.melee;
    const lowered = melee || (!aiming && !action.block && !reload) ? (action.lowered ?? 0) : 0;
    const cut = melee ? meleePose(weapon, action, pitch, lowered) : undefined;
    const pose = cut ?? hold(weapon, action, pitch, idle, lowered, gesture);
    this.aiming = aiming;
    this.handsDown = handsDown || !!action.riding;
    this.lowered = lowered;
    this.cut = cut;
    this.pose = pose;

    if (!action.reducedMotion && !fall && !reload && !melee && action.shotAge != null)
      this.followThrough(action.shotAge);
    this.ultimate(action, steps);
  }
  private followThrough(age: number) {
    const { weapon, pose } = this;
    // Both wrists share the transform as the barrel settles.
    const weight = settle[weapon] ?? 0;
    const k = clamp((age - 0.066) / (weight > 0.045 ? 0.246 : 0.147));
    if (weight && k > 0 && k < 1) swingGrips(pose, weight * sin(k * PI) ** 2);
  }
  private ultimate(action: ActionPose, steps: Gait) {
    const { fall, dash, slide } = steps;
    const { aiming, reload, pose } = this;
    const release = releasePose(action, aiming, fall, dash, slide, reload);
    const phase = action.ultimate?.progress ?? 0;
    const peak = 0.27;
    const lift = release ? sin((PI / 2) * (phase < peak ? phase / peak : (1 - phase) / (1 - peak))) ** 2 : 0;
    if (release && lift > 0) swingGrips(pose, release[0] * lift);
    this.release = release;
    this.lift = lift;
  }
  adjustGrip(torso: M, steps: Gait) {
    const { lowered, pose, weapon, cut, ranged } = this;
    const { motion, stride, along, fall, slide } = steps;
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
  }
}

class HeroRig {
  private root!: M;
  private base!: M;
  private width = 1;
  private height = 1;
  private matrices!: M[];

  private set(index: number, transform: M) {
    this.matrices[index] = multiply(this.base, transform);
  }

  private readonly steps = new Gait();
  private readonly equipment = new Equipment();
  private readonly posture = {
    stanceWeight: 0,
    poseShift: 0,
    lean: 0,
    hipY: 0,
    cheer: 0,
    raiseHand: false,
    yaw: 0,
  };
  private readonly hands = new Hands();

  draw(stage: Stage, root: M, hero: DisplayHero, action: ActionPose) {
    const id = hero.classId;
    const a = { ...defaultAppearance(id), ...hero.appearance, cape: 0 };
    const { height, width, head: headScale } = bodyScale(a, id);
    this.root = root;
    this.width = width;
    this.height = height;
    const flip = action.travel?.flip;
    // Rotate outside the body scale so a stocky hero stays stocky
    // through a side flip. The actor origin and collider stay put.
    const pose =
      !action.down && flip?.active
        ? multiply(root, around([0, 1.024 * height, 0.061], 0, flip.pitch, flip.roll))
        : root;
    this.base = multiply(pose, T(0, 0, 0, 0, 0, 0, width, height, 1));
    const t = action.time,
      idle = a.idle;
    const gesture = action.battle ? undefined : action.gesture;

    this.steps.sample(id, action);
    this.equipment.sample(hero, action, id, idle, gesture, this.steps);
    this.balance(id, idle, action, gesture);
    const hips = this.pelvis(id, t, action, gesture);
    const torso = this.chest(id, t, a, action, gesture, hips);
    const head = this.face(id, gesture, torso, headScale);
    this.matrices = [];
    this.set(J.torso, torso);
    this.set(J.head, head);

    this.costume(id, t, action, gesture, hips, torso, head);
    this.equipment.adjustGrip(torso, this.steps);
    this.hands.place(id, a, action, this.steps, this.equipment, this.posture);
    let lift = 0;
    for (const side of sides) {
      const l = side < 0;
      const knee = this.leg(id, action, stage, hips, side, l);
      if (hemLength[id] || id === ClassId.Vanguard) {
        lift = max(lift, this.panel(id, hips, side, knee));
      }
      this.arm(id, t, action, torso, side, l);
    }
    if (id === ClassId.Arcanist || id === ClassId.Reaper) {
      const fold = min(1, (this.posture.hipY - 0.046) / 0.52);
      const swing = around([0, 0, 0.146], 0, -min(1.23, lift));
      this.set(J.tabard, multiply(hips, multiply(swing, T(0, 0, 0, 0, 0, 0, 1, fold, 1))));
    }
    return this.submit(stage, hero, action, id, t, a, torso);
  }
  private balance(id: number, idle: number, action: ActionPose, gesture: Gesture | undefined) {
    const { dash, slide, air, rise, landing, speed, run, still, across, along } = this.steps;
    const { kick, pitch, handsDown, lowered, cut, release, lift } = this.equipment;
    const bend = stance[id][5];
    const stanceWeight = action.battle ? 0.574 * still : still;
    const poseShift = action.battle ? 0 : ([0, -0.041, 0.051, 0.097][idle] ?? 0);
    const readyLean =
      (release?.[2] ?? 0) * lift +
      this.steps.bearing.lean +
      0.155 * air * rise +
      0.224 * landing -
      0.063 * (action.travel?.rebound ?? 0) +
      0.052 * speed +
      0.108 * run +
      (cut?.lean ?? -kick * 0.034) -
      0.276 * pitch * (1 - 0.84 * lowered) +
      bend * stanceWeight +
      poseShift * 0.47 +
      (gesture?.nod ?? 0) * 0.041 +
      (action.battle ? 0.071 * (1 - lowered) : 0);
    const lean = handsDown
      ? 0.58
      : mix(mix(readyLean, 0.47 * along, dash), -0.38 + 0.15 * abs(across), slide);
    this.posture.stanceWeight = stanceWeight * (1 - (action.riding ?? 0));
    this.posture.poseShift = poseShift;
    this.posture.lean = mix(mix(lean, 0.49, this.steps.curl), 0.086, action.riding ?? 0);
  }
  private pelvis(id: number, t: number, action: ActionPose, gesture: Gesture | undefined) {
    const { fall, dash, slide, air, landing, bank, ground, speed, motion, gait, stride, bob, pivot } =
      this.steps;
    const { lowered, cut, release, lift } = this.equipment;
    const { stanceWeight } = this.posture;
    const [, , hipTurn, , hipShift] = stance[id];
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
        this.steps.bearing.shift +
        hipShift * stanceWeight +
        (gesture?.lean ?? 0);
    const drive =
      cut && !fall ? cut.advance * (1 - dash) * (1 - slide) * mix(1 - 0.42 * motion, 0.28, air) : 0;
    const hips = T(
      x,
      hipY,
      drive,
      pivot - 0.123 * stride + hipTurn * stanceWeight + (cut?.hips ?? 0),
      0,
      hipShift * stanceWeight,
    );
    if (action.riding) hips[7] = mix(hips[7], 0.914 / this.height, action.riding);
    this.posture.hipY = hips[7];
    return hips;
  }
  private chest(id: number, t: number, a: Outfit, action: ActionPose, gesture: Gesture | undefined, hips: M) {
    const { fall, dash, slide, bank, breath, across, pivot } = this.steps;
    const { weapon, handle, ranged, lowered, cut, release, lift } = this.equipment;
    const { stanceWeight, poseShift, lean } = this.posture;
    const [, , hipTurn, spine, hipShift] = stance[id];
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
      this.equipment.casting +
      this.steps.bearing.twist +
      twist * (1 - lowered * 0.84) +
      (cut ? cut.chest - cut.hips : 0);
    const torso = multiply(
      hips,
      T(
        0,
        0.098,
        0,
        yaw - pivot,
        lean + 0.43 * this.equipment.casting + (a.celebration === 2 ? 0.35 * cheer : 0),
        fall
          ? 0.271
          : -0.16 * bank -
              0.31 * across * dash +
              0.204 * across * slide +
              this.steps.bearing.roll -
              1.36 * hipShift * stanceWeight +
              (cut?.roll ?? 0),
      ),
    );
    this.posture.cheer = cheer;
    this.posture.raiseHand = raiseHand;
    this.posture.yaw = yaw;
    return torso;
  }
  private face(id: number, gesture: Gesture | undefined, torso: M, headScale: number) {
    const { width, height } = this;
    const { fall, breath } = this.steps;
    const { pitch, aiming, cut } = this.equipment;
    const { stanceWeight, lean, yaw } = this.posture;
    const hipTurn = stance[id][2];
    const head = multiply(
      torso,
      T(
        0,
        0.626,
        0.04,
        -yaw * 0.859 -
          hipTurn * stanceWeight -
          (cut?.hips ?? 0) +
          this.steps.bearing.look * (aiming ? 0.22 : 1) +
          (gesture?.look ?? 0),
        mix(
          -0.43 * pitch - 0.018 * breath - 0.674 * lean + (gesture?.dip ?? 0) + (gesture?.nod ?? 0) * 0.137,
          0.233,
          this.steps.curl,
        ),
        fall ? 0.15 : this.steps.bearing.follow + (gesture?.look ?? 0) * 0.15 - (cut?.roll ?? 0) * 0.62,
        headScale / width,
        headScale / (0.5 + 0.5 * height),
        headScale,
      ),
    );
    return head;
  }
  private expression(action: ActionPose, gesture: Gesture | undefined, head: M) {
    const { blink, dart, effort, breath } = this.steps.bearing;
    const close = max(blink, effort * 0.23);
    const dx = 0.00152 * (gesture?.glance ?? 0) + 0.00139 * dart;
    const dy = -0.00152 * (gesture?.dip ?? 0) + 0.00027 * breath;
    const eyes = eyePose(head, close, dx, dy);
    this.set(J.eyes, eyes.lower);
    this.set(expressionKeys.blink, eyes.upper);
    this.set(J.pupils, eyes.gaze);
    if (action.detail === 0) return;
    const lift = (gesture?.lift ?? 0) + 0.67 * (gesture?.nod ?? 0);
    for (const side of sides) {
      const roll = side * (0.124 * effort - 0.055 * lift);
      const high =
        0.004 * lift + 0.0011 * breath - 0.0026 * effort - 0.0014 * blink + max(0, side * dart) * 0.0019;
      const brow = T(0, high - roll * side * 0.034, 0.00048 * lift, 0, 0, roll);
      this.set(side < 0 ? expressionKeys.left : expressionKeys.right, multiply(head, brow));
    }
    this.set(lowerLip, multiply(head, T(0, -0.0017 * effort + 0.00038 * breath, 0.00038 * effort)));
  }
  private costume(
    id: number,
    t: number,
    action: ActionPose,
    gesture: Gesture | undefined,
    hips: M,
    torso: M,
    head: M,
  ) {
    const { speed, stride, breath } = this.steps;
    const { hipY } = this.posture;
    this.expression(action, gesture, head);
    this.set(J.belt, hips);
    const hem = hemLength[id];
    if (hem) {
      const fold = min(1, (hipY - 0.054) / hem);
      this.set(
        J.skirt,
        multiply(
          hips,
          T(
            0,
            0,
            0,
            0.064 * stride - 0.163 * this.steps.bank,
            0.138 * speed,
            0.029 * stride,
            1,
            fold,
            1 + 0.32 * (1 - fold),
          ),
        ),
      );
    }
    // A shoulder-height orbit repeatedly occludes the face in the roster. Keep
    // the stones below the collarbone in portraits, including the still pose.
    const device =
      id === ClassId.Engineer
        ? T(0, 0.212, -0.265, 0, 0, -t * 0.96)
        : gesture
          ? T(0, 0.146, -0.032, t * 1.09 + 0.723)
          : T(0, 0.461, 0, t * 1.09);
    this.set(J.device, multiply(torso, device));
    const tailSwing =
      0.334 * sin(t * 2.47) + 0.116 * sin(t * 3.114 + 0.421) - 0.241 * stride + 0.337 * this.steps.bank;
    this.set(J.tail, multiply(hips, T(0, 0, 0, tailSwing, 0.092 * breath + 0.14 * speed)));
  }
  private panel(id: number, hips: M, side: number, knee: V) {
    // Resolve the bend in the belt's frame. Only the leading leg lifts
    // the tabard, while the coat can drape around each leg independently.
    const leg = sub(knee, at(hips, [side * 0.091, 0, 0]));
    const forward = dot(leg, vector(hips, [0, 0, 1]));
    const out = side * dot(leg, vector(hips, [1, 0, 0]));
    const drop = max(0.08, -dot(leg, vector(hips, [0, 1, 0])));
    const key = side < 0 ? J.panelL : J.panelR;
    if (id === ClassId.Vanguard) {
      // Pivot at the leading corner of the hip plate. Its upper lip
      // slides under the belt instead of crossing the buckle on high steps.
      const swing = around(
        [side * 0.159, 0, 0.101 * clamp(forward * 4.2, -1, 1)],
        0,
        -0.691 * Math.atan2(forward, drop),
        side * clamp(Math.atan2(out, drop), -0.08, 0.43),
      );
      this.set(key, multiply(hips, swing));
    } else {
      const spread = 1 + clamp(0.83 * out + 0.227 * abs(forward) - 0.036, 0, 0.266);
      // Scaling from the centre keeps both rows along the back seam
      // coincident, even while one side billows around a leading knee.
      this.matrices[key] = multiply(this.matrices[J.skirt], T(0, 0, 0, 0, 0, 0, spread, 1, 1));
    }
    return Math.atan2(forward - 0.052, drop);
  }
  private leg(id: number, action: ActionPose, stage: Stage, hips: M, side: number, l: boolean) {
    const { width } = this;
    const { fall, dash, slide, air, rise, landing, ground, pace, gait, across, along, pivot } = this.steps;
    const { lowered, cut } = this.equipment;
    const { stanceWeight } = this.posture;
    const [spread, lead, hipTurn] = stance[id];
    const tuck = air * clamp(0.58 + 0.63 * rise);
    const slideYaw = 0.9 * across;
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
    const tucked = this.steps.curl
      ? lerp(ankle, [side * 0.141, hip[1] - 0.323, -0.097], this.steps.curl)
      : ankle;
    const stirrup: V = [(side * 0.415) / width, hip[1] - 0.637 / this.height, 0.154];
    const resting = action.riding ? lerp(tucked, stirrup, action.riding) : tucked;
    return this.foot(action, stage, side, hip, resting, foot, lift, tuck, hipTurn);
  }
  private foot(
    action: ActionPose,
    stage: Stage,
    side: number,
    hip: V,
    ankle: V,
    foot: ReturnType<typeof footCycle>,
    lift: number,
    tuck: number,
    hipTurn: number,
  ) {
    const { root, base, matrices, width, height } = this;
    const l = side < 0;
    const { fall, slide, landing, ground, motion, along, pivot } = this.steps;
    const { stanceWeight } = this.posture;
    const footYaw = side * (0.244 - 0.182 * motion) + pivot + hipTurn * stanceWeight;
    const worldYaw = Math.atan2(root[2], root[10]) + footYaw;
    let terrainPitch = 0,
      terrainRoll = 0;
    const planted = !action.jump && !fall && !this.steps.curl && !action.riding;
    if (action.surface && planted) {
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
    const knee = joint(
      hip,
      ankle,
      [sin(pivot) + side * (0.267 + (action.riding ?? 0) * 0.62), 0, cos(pivot)],
      0.432,
      0.421,
    );
    this.set(l ? J.thighL : J.thighR, trouserLeg(hip, knee));
    this.set(l ? J.shinL : J.shinR, segment(knee, ankle));
    const socket = l ? J.footL : J.footR;
    this.set(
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
    if (planted && action.detail !== 0 && lift < 0.148 && slide < 0.95) {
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
    return knee;
  }
  private arm(id: number, t: number, action: ActionPose, torso: M, side: number, l: boolean) {
    const { weapon, handle } = this.equipment;
    const { left, right, shoulderSpan } = this.hands;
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
    this.set(l ? J.left : J.right, segment(shoulder, elbow));
    this.set(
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
    this.set(
      l ? J.foreL : J.foreR,
      segment(elbow, hand, id === ClassId.Engineer || id === ClassId.Huntress ? 0.846 : 1),
    );
    this.hand(t, action, torso, side, l, hand);
  }
  private hand(t: number, action: ActionPose, torso: M, side: number, l: boolean, hand: V) {
    const { weapon, handle, handsDown, pose } = this.equipment;
    const { cheer, raiseHand } = this.posture;
    const { handPose, bowInLeft } = this.hands;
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
      this.set(l ? J.handL : J.handR, grip);
    } else if (l && handPose === 'free' && !cheer)
      this.set(J.handL, T(...hand, -0.038, 0.947 + 0.054 * sin(t * 1.78), 0.171));
    else this.set(l ? J.handL : J.handR, T(...hand, side * 0.174, -0.113));
  }
  private submit(
    stage: Stage,
    hero: DisplayHero,
    action: ActionPose,
    id: number,
    t: number,
    a: Outfit,
    torso: M,
  ) {
    const { base, matrices } = this;
    const { weapon, reload, drawing, ranged, handsDown, pose } = this.equipment;
    const { cheer, raiseHand } = this.posture;
    const { handPose } = this.hands;
    const opacity = action.opacity ?? 1;
    const layer = opacity < 1 ? 'translucent' : 'opaque';
    const outfit = id + JSON.stringify(a);
    stage.draw(
      'hero' + outfit,
      (s) => heroBody(s, a, id),
      base,
      0xffffff,
      opacity,
      layer,
      matrices,
      action.detail,
      action.resident ? { kind: 'hero', id, appearance: a } : undefined,
    );
    stage.draw(
      'hands/' + handPose + outfit,
      (s) => heroHands(s, a, id, handPose),
      base,
      0xffffff,
      opacity,
      layer,
      [matrices[J.handL], matrices[J.handR]],
      action.detail,
    );
    const main = multiply(multiply(base, torso), pose.weapon);
    const mechanism =
      ranged && action.battle
        ? { draw: drawing, age: action.shotAge ?? 2, rotor: action.rotor ?? 0, reload }
        : undefined;
    let secondary: M | undefined;
    if (!handsDown) {
      const element = hero.element ?? weapons[weapon]?.element ?? 0;
      if (action.empty !== 'main')
        drawWeapon(
          stage,
          main,
          weapon,
          element,
          hero.skin ?? 0,
          opacity,
          action.detail,
          mechanism,
          hero.finish,
        );
      if (pose.secondary && !raiseHand && action.empty !== 'off') {
        secondary = multiply(multiply(base, torso), pose.secondary);
        if (weapon === WeaponId.SwordAndShield)
          stage.draw(
            'guard/' + [a.dye, a.trim, element, hero.finish ?? 0].join('/'),
            (s) =>
              shield(
                s,
                color(a.dye),
                color(a.trim),
                elements[element] ?? elements[0],
                0.84,
                false,
                hero.finish,
              ),
            secondary,
            0xffffff,
            opacity,
            layer,
          );
        else
          drawWeapon(
            stage,
            secondary,
            weapon,
            element,
            hero.skin,
            opacity,
            action.detail,
            undefined,
            hero.finish,
          );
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
      palm: at(matrices[J.handL], [0, 0.048, 0.093]),
    };
  }
}
class Hands {
  left!: V;
  right!: V;
  handPose!: HandPose;
  bowInLeft?: boolean;
  shoulderSpan = 0;

  place(
    id: number,
    a: Outfit,
    action: ActionPose,
    steps: Gait,
    equipment: Equipment,
    { raiseHand, cheer }: { raiseHand: boolean; cheer: number },
  ) {
    const t = action.time;
    const { weapon, pose, handle, lowered, drawing, ranged, cut, handsDown } = equipment;
    const { idle } = a;
    const { breath } = steps;
    let right = position(pose.weapon),
      left = pose.offhand;
    const handPose = gripFor(weapon, handle, action.battle, lowered);
    if (handPose === 'free')
      left = sum(left, [-0.011 * sin(t * 1.351), 0.009 * breath, 0.012 * sin(t * 1.37)]);
    const bowInLeft = weapon === WeaponId.Bow && action.battle;
    if (bowInLeft) {
      // The string snaps forward before the fingers leave the cheek.
      const follow = clamp((action.charge ?? 0) / 22) * clamp(1 - (action.shotAge ?? 2) / 0.172);
      right = at(pose.weapon, stringGrip(max(drawing, follow)));
    }
    const shoulderSpan = id === ClassId.Vanguard ? 0.228 : id === ClassId.Alchemist ? 0.223 : 0.192;
    if (action.battle && (ranged || (cut && !cut.secondary))) fitGrip(pose.weapon, left, right, shoulderSpan);
    if (!action.battle && idle === 1 && weapon === WeaponId.Staff) left = sum(left, [-0.021, 0.067, 0.042]);
    if (action.riding) {
      right = [0.151, 0.007, 0.41];
      left = [-0.151, 0.007, 0.41];
    } else if (handsDown) {
      right = [0.273, -0.231, 0.287];
      left = [-0.345, -0.25, 0.285];
    } else if (raiseHand) {
      // The archer grips the bow on the left in battle and on the right
      // in the roster. Only the free hand leaves the equipment.
      const salute = a.celebration === 0;
      const pump = sin(t * 4 - 0.4);
      const raise: V = salute
        ? [0.131, 0.686, 0.136]
        : a.celebration === 1
          ? [0.346 + 0.083 * pump, 0.829 + 0.131 * pump, 0.214]
          : [0.519, 0.865, 0.091];
      if (bowInLeft) right = lerp(right, raise, cheer);
      else left = lerp(left, [-raise[0], raise[1], raise[2]], cheer);
    }
    this.left = left;
    this.right = right;
    this.handPose = action.riding ? 'grip' : handPose;
    this.bowInLeft = bowInLeft;
    this.shoulderSpan = shoulderSpan;
  }
}

// A stage can synchronously ask for another pose while drawing a model.
// Keep one scratch rig per nesting level. Returned transforms and draw
// callbacks only reference the current actor's matrices and appearance.
const rigs: HeroRig[] = [new HeroRig()];
export function actor(stage: Stage, root: M, hero: DisplayHero, action: ActionPose) {
  const rig = rigs.pop() ?? new HeroRig();
  try {
    return rig.draw(stage, root, hero, action);
  } finally {
    rigs.push(rig);
  }
}
