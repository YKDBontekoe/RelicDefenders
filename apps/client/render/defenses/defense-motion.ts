import { DefenseId } from '../../../../packages/content/ids';
import type { Tower } from '../../../../packages/sim/types';
import {
  PI,
  TAU,
  T,
  at,
  clamp,
  cos,
  multiply,
  pivot,
  segment,
  sides,
  sin,
  type M,
  type V,
} from '../core/sculpt';
import { gunSettings } from './turret-forge';

// Bind-pose coordinates. Slots are reused across mutually exclusive recipes.
// Joint 0 stays locked to the mounting surface for the whole attack.
export const Aim = 1,
  Barrel = 2,
  Rotary = 3,
  Arm = 4,
  Trigger = 6,
  Orb = 7,
  Drone = 8,
  Gear = 12,
  Cloth = 13;
export const rows = [Arm, Barrel, Arm + 1] as const;
export const bowstring = 8;
export function bowTip(tier: number, d: number): V {
  return [d * (tier >= 4 ? 0.957 : 0.838), 1.164, -0.113];
}

/** The renderer can finish a reload after a short-lived tracer expires. A
 * new activation pre-empts the old one. Never replay a hit when damage over
 * time, a delayed shell, a chain or a reconnect changes a score counter. */
export const cycleTicks = [
  13, 18, 17, 25, 20, 16, 10, 24, 8, 17, 23, 26, 22, 24, 20, 27, 21, 19, 32, 14, 23, 13, 22, 25,
] as const;
export function activationPhase(t: Tower, tick: number) {
  if (t.activated == null || t.disabled) return 0;
  const age = tick - t.activated;
  const duration = cycleTicks[t.kind];
  return age >= 0 && age < duration ? age / duration : 0;
}
export function demonstration(kind: number, time: number, replayAge?: number) {
  // Leave two or three frames at rest so a changed model is visible first.
  const age = replayAge == null ? (time % 3.8) - 1.08 : (replayAge % 3.8) - 0.055;
  return age > 0 && age * 30 < cycleTicks[kind] ? (age * 30) / cycleTicks[kind] : 0;
}
function ease(u: number) {
  const p = clamp(u);
  return p * p * (3 - 2 * p);
}
function action(p: number, peak: number, hold: number, end = 1) {
  return ease(p / peak) * (1 - ease((p - hold) / (end - hold)));
}
function staggered(p: number, offset: number) {
  return clamp((p - offset) / (1 - offset));
}

type PoseJoint = (index: number, pose: M, parent?: M) => void;
function wallPose(p: number, set: PoseJoint) {
  // The shield and stakes thrust out and recoil into their sleepers.
  const drive = action(p, 0.14, 0.29);
  for (const [i, d] of sides.entries())
    set(
      Arm + i,
      multiply(T(0, 0.044 * drive, d * 0.176 * drive), pivot([0, 0.801, 0], 0, -d * 0.116 * drive)),
    );
  set(Barrel, T(0, 0.236 * action(p, 0.261, 0.443), 0));
}
function trapPose(k: number, p: number, set: PoseJoint) {
  // Ground triggers travel from the front row to the rear. The overhead
  // cartridge drops centre first, then its two flanking volleys.
  for (const [i, joint] of rows.entries()) {
    const u = staggered(p, k === DefenseId.SpikeTrench ? (2 - i) * 0.077 : [0.12, 0, 0.24][i]);
    const y = k === DefenseId.SpikeTrench ? 0.456 * action(u, 0.142, 0.54) : 0.494 * action(u, 0.182, 0.264);
    set(joint, T(0, y, 0));
    if (k === DefenseId.SpikeTrench) set(Drone + i, T(0, 0.176, 0, 0, 0, 0, 1, 0.194 + y, 1));
  }
}
function bannerPose(p: number, breath: number, swell: number, set: PoseJoint) {
  // Banner unfurls away from the pole as the rally reaches its allies.
  const flare = action(p, 0.263, 0.34);
  set(
    Cloth,
    pivot(
      [0, 1.77, 0],
      0.065 * breath + 0.197 * sin(4 * PI * p) * swell,
      -0.096 + 0.082 * breath - 0.52 * flare,
      0.077 * flare,
    ),
  );
}
export function animateTower(
  tower: Tower,
  root: M,
  phase: number,
  clock: number,
  inspect: boolean,
  still: boolean,
) {
  const k = tower.kind;
  const p = still || tower.disabled ? 0 : clamp(phase);
  const time = still || tower.disabled ? 0 : clock + tower.id * 0.193;
  const breath = sin(time * 2.347);
  const swell = sin(PI * p);
  const diff = tower.aim - tower.yaw;
  const yaw = tower.surface === 'ceiling' ? -diff : diff;
  const aim = multiply(root, T(0, 0, 0, yaw));
  const split = tower.tier >= 3 && tower.branch === 1;
  const joints: (M | undefined)[] = [];
  const set = (i: number, pose: M, parent = root) => {
    joints[i] = multiply(parent, pose);
  };
  joints[Aim] = aim;
  switch (k) {
    case DefenseId.IronWall: {
      wallPose(p, set);
      break;
    }
    case DefenseId.SpikeTrench:
    case DefenseId.CeilingVolley: {
      trapPose(k, p, set);
      break;
    }
    case DefenseId.SiegeCannon:
    case DefenseId.BoltTurret:
    case DefenseId.Mortar:
    case DefenseId.FlameJet: {
      const { height, angle } = gunSettings({ id: k, tier: tower.tier, branch: tower.branch });
      const artillery = k === DefenseId.SiegeCannon || k === DefenseId.Mortar;
      const kick = action(
        p,
        k === DefenseId.BoltTurret ? 0.198 : 0.134,
        k === DefenseId.Mortar ? 0.223 : 0.202,
      );
      const rebound = sin(TAU * p) * swell;
      // The cannon kicks up against its heavy carriage, the bolt slide
      // snaps straight back, and the mortar beds down on its trunnions.
      const stroke =
        (k === DefenseId.SiegeCannon
          ? 0.29
          : k === DefenseId.Mortar
            ? 0.217
            : k === DefenseId.BoltTurret
              ? 0.156
              : 0.087) * kick;
      const lift =
        k === DefenseId.SiegeCannon
          ? -0.187 * kick + 0.043 * rebound
          : k === DefenseId.Mortar
            ? 0.212 * kick - 0.069 * rebound
            : k === DefenseId.BoltTurret
              ? -0.042 * kick
              : 0.079 * rebound;
      const sweep = k === DefenseId.FlameJet ? 0.234 * rebound : 0;
      const turn = pivot([0, height, -0.134], sweep, lift);
      const bed = artillery
        ? T(0, -(k === DefenseId.Mortar ? 0.096 : 0.034) * kick, -0.031 * kick)
        : T(0, 0, 0, sweep * 0.32);
      joints[Aim] = multiply(aim, bed);
      set(Barrel, multiply(T(0, -stroke * sin(angle), -stroke * cos(angle)), turn), joints[Aim]);
      if (k === DefenseId.BoltTurret)
        set(Gear, pivot([0, 1.304, 0], 0, 0, PI * 0.49 * swell), joints[Barrel]);
      if (k === DefenseId.FlameJet) set(Trigger, T(0, 0.141 * action(p, 0.25, 0.57), 0), joints[Aim]);
      break;
    }
    case DefenseId.RallyStandard: {
      bannerPose(p, breath, swell, set);
      break;
    }
    case DefenseId.FrostAura: {
      const surge = action(p, 0.248, 0.456);
      set(
        Rotary,
        T(
          0,
          0.096 * breath + 0.29 * surge,
          0,
          time * 0.831 + 1.821 * swell,
          0,
          0,
          1 + 0.375 * surge,
          1,
          1 + 0.375 * surge,
        ),
      );
      set(Trigger, T(0, 0.153 * surge, 0));
      break;
    }
    case DefenseId.LightningSpire: {
      const charge = action(p, 0.169, 0.299);
      set(Orb, T(0, 0.053 * breath + 0.26 * charge, 0, time * 0.687 + 1.06 * swell));
      set(
        Rotary,
        T(
          0,
          0.056 * charge,
          0,
          time * 0.977 + 1.883 * swell,
          0,
          0,
          1 + 0.473 * charge,
          1,
          1 + 0.473 * charge,
        ),
      );
      break;
    }
    case DefenseId.PrismBeam: {
      const travel = action(p, 0.193, 0.476);
      set(
        Barrel,
        multiply(T(0, 0, -0.124 * travel), pivot([0, 0.98, 0], 0, -0.14 * travel, -0.118 * travel)),
        aim,
      );
      set(Orb, T(0, 0.076 * breath + 0.143 * travel, 0, -time), aim);
      break;
    }
    case DefenseId.GravityWell: {
      const fold = action(p, 0.191, 0.518);
      set(Rotary, pivot([0, 1.021, 0], 0.449 * fold, 0.222 * swell, time * 0.742 - 1.291 * swell));
      set(Orb, pivot([0, 1.021, 0], -0.296, 0.217 + 1.052 * fold, -time * 2.267 + 1.821 * swell));
      break;
    }
    case DefenseId.DroneNest: {
      // Bank on approach and dive away from the hatch on launch.
      const count = split ? 4 : tower.tier >= 3 ? 3 : 2;
      for (let j = 0; j < count; j++) {
        const a = (j * TAU) / count + time * 1.529 + 0.42;
        const pass = sin(PI * staggered(p, 0.043 * j));
        const r = inspect ? 0.634 + 0.043 * pass : 1.438 + 0.327 * pass;
        const y = inspect
          ? 1.394 + 0.161 * sin(a) - 0.237 * pass
          : 2.16 + 0.193 * sin(a * 2.3) - 0.608 * pass;
        set(
          Drone + j,
          T(
            sin(a) * r,
            y,
            cos(a) * r,
            a + 0.966 + 0.496 * pass,
            -0.137 + 0.392 * pass,
            0.143 * sin(time * 9.39 + j) + 0.479 * pass,
          ),
        );
      }
      set(Trigger, T(0, 0.121 * swell, 0, time * 0.213 + 0.372 * swell));
      break;
    }
    case DefenseId.RepairStation: {
      const pump = action(p, 0.27, 0.39);
      set(Gear, pivot([0, 0.464, 0.42], 0, 0, time * 0.894 + 1.849 * swell));
      for (const i of [0, 1]) set(Arm + i, T(0, 0.148 * action(staggered(p, i * 0.256), 0.217, 0.492), 0));
      set(Orb, T(0, 0.124 * pump, 0));
      break;
    }
    case DefenseId.Ballista: {
      // Draw a real string between each moving bow tip and the shared nock.
      // Splitting the string into rigid arm geometry leaves a visible gap.
      const recoil = action(p, 0.139, 0.208);
      const nock = 0.501 * action(p, 0.15, 0.348);
      set(Barrel, T(0, 0, nock), aim);
      for (const [i, d] of sides.entries()) {
        const limb = pivot([0, 1.05, 0.48], -d * 0.281 * recoil);
        set(Arm + i, limb, aim);
        const tip = at(limb, bowTip(tower.tier, d));
        set(bowstring + i, segment(tip, [0, 1.168, -0.379 + nock]), aim);
      }
      break;
    }
    case DefenseId.Snare: {
      const snap = action(p, 0.153, 0.544);
      set(Trigger, T(0, -0.091 * action(p, 0.112, 0.607), 0));
      for (const [i, d] of sides.entries()) set(Arm + i, pivot([0, 0.229, 0], 0, -d * 1.092 * snap));
      break;
    }
    case DefenseId.Decoy: {
      // A sharp bow followed by a damped side-to-side wobble.
      const wobble = sin(p * 3.5 * PI) * swell;
      set(
        Aim,
        pivot([0, 0.506, 0], 0.25 * wobble, 0.235 * action(p, 0.234, 0.287), 0.061 * breath + 0.237 * wobble),
      );
      break;
    }
    case DefenseId.BoneGuard: {
      // The guard follows through with its sword and lifts its off-hand shield.
      for (const [i, d] of sides.entries()) {
        const swing = action(staggered(p, i * 0.092), 0.24, 0.354);
        const guard = !split && i === 0;
        set(
          Arm + i,
          pivot(
            [d * 0.34, 1.326, 0],
            -d * (guard ? 0.264 : 0.818) * swing,
            guard ? -0.416 * swing : 0.968 * swing - 0.361 * swell,
            d * 0.148 * swing,
          ),
          aim,
        );
      }
      break;
    }
    case DefenseId.SoulLantern: {
      const draw = action(p, 0.329, 0.618);
      // The lanterns have separate hang points. Each chain swings inwards.
      for (const [i, d] of sides.entries()) {
        const x = split ? 0.337 * d : 0.18;
        set(
          Arm + i,
          pivot(
            [x, 1.599, 0],
            0.21 * breath,
            0.421 * draw + 0.063 * breath,
            -d * 0.292 * draw + 0.078 * breath,
          ),
        );
      }
      break;
    }
    case DefenseId.GraveGate: {
      // Stagger the portcullis and its suspended soul seal.
      const raised = action(p, 0.251, 0.621);
      set(Trigger, T(0, 0.428 * raised, 0));
      set(
        Orb,
        T(0, 0.037 * breath + 0.546 * action(p, 0.213, 0.673), 0.23 * raised, time * 0.428 + 2.56 * swell),
      );
      break;
    }
    case DefenseId.SpectralBlades: {
      const throwOut = action(p, 0.18, 0.38);
      set(Orb, T(0, 0.047 * breath + 0.241 * throwOut, 0, -time * 1.27));
      const count = split ? 6 : tower.tier >= 3 ? 4 : 3;
      for (let j = 0; j < count; j++) {
        const a = (TAU * j) / count;
        const pass = action(staggered(p, j * 0.034), 0.258, 0.37);
        const dist = pass * (inspect ? 0.21 : 0.765);
        const flight = T(0, 0.109 * pass, 0, time * 3.824 + 1.958 * swell);
        set(Drone + j, multiply(flight, T(sin(a) * dist, 0, cos(a) * dist)));
      }
      break;
    }
    case DefenseId.PoisonVent: {
      // Each louvre turns around its own long axis.
      for (let j = -3; j <= 3; j++) {
        const lift = action(staggered(p, (j + 3) * 0.035), 0.171, 0.54);
        set(1 + j + 3, multiply(T(0, 0.109 * lift, 0), pivot([j * 0.147, 0.273, 0], 0, 0, 1.29 * lift)));
      }
      set(Drone, T(0, 0.052 * breath + 0.493 * swell, 0, -time * 0.837 + 0.417 * swell));
      break;
    }
    case DefenseId.AcidBath: {
      const boil = action(p, 0.396, 0.424);
      set(Orb, T(0, 0.054 * breath + 0.297 * boil, 0, time * 0.993 + 1.164 * swell));
      set(Trigger, T(0, 0.056 * boil, 0, 0, 0.074 * sin(TAU * p) * swell));
      break;
    }
    case DefenseId.VolatileMine: {
      const press = action(p, 0.121, 0.389);
      set(Trigger, T(0, -0.125 * press + 0.113 * sin(TAU * p * 2) * swell, 0));
      set(Rotary, T(0, 0.043 * press, 0, 0.419 * action(p, 0.279, 0.55)));
      break;
    }
  }
  return joints;
}
