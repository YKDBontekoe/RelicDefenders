import { WeaponId } from '../../../../packages/content/ids';
import {
  type M,
  type V,
  PI,
  T,
  at,
  clamp,
  cos,
  dot,
  lerp,
  mix,
  multiply,
  position,
  scale,
  sin,
  sub,
  unit,
  vector,
} from '../core/sculpt';
import { cuttingEdge } from './weapons';

export interface AttackPose {
  time: number;
  /** Progress through this attack, 0 to 1. */
  strike?: number;
  alt?: boolean;
  combo?: number;
  carry?: number;
  block?: boolean;
  guard?: number;
  parry?: number;
  reducedMotion?: boolean;
}

/** Offsets in the hero's own frame. The root and planted feet never follow
 * the lunge. Both wrists are solved from the same moving hilt. */
interface MeleePose {
  weapon: M;
  offhand: V;
  secondary?: M;
  hips: number;
  chest: number;
  lean: number;
  roll: number;
  follow: number;
  sink: number;
  advance: number;
}

function ease(x: number) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

/** A blade runs up the local Y axis. Turn the edge into the cut about
 * that axis independently of where the tip is pointing. */
function grip(p: V, yaw: number, tilt: number, edge: number, size: number) {
  const m = T(...p, yaw, tilt, 0, size);
  return edge ? multiply(m, T(0, 0, 0, edge)) : m;
}

/** A downhill aim or a kneeling stance can put the point below the feet.
 * Rotate the whole hilt in its vertical plane before solving either arm.
 * The hero's stance, aim ray and simulation position are unaffected. */
export function clearFloor(pose: MeleePose, torso: M, id: number) {
  const m = pose.weapon;
  const up: V = [torso[4], torso[5], torso[6]];
  const limit = 0.042 - at(torso, position(m))[1];
  // Raise the lowest part of the silhouette. At a steep pitch the
  // spine of a scythe can be well below the tip that draws its trail.
  let along: V | undefined;
  let angle = 0;
  for (const edge of cuttingEdge(id)) {
    const reach = vector(m, edge);
    const height = dot(up, reach);
    if (height >= limit) continue;
    if (!along) {
      const axis = vector(m, [0, 1, id === WeaponId.Scythe ? 0.35 : 0]);
      along = unit(sub(axis, scale(up, dot(up, axis))));
    }
    const forward = dot(along, reach);
    const target = Math.asin(limit / Math.hypot(forward, height));
    angle = Math.max(angle, target - Math.atan2(height, forward));
  }
  if (!along) return;
  const c = cos(angle) - 1,
    s = sin(angle);
  for (let i = 0; i < 3; i++) {
    const axis: V = [m[i], m[i + 4], m[i + 8]];
    const u = dot(axis, along),
      v = dot(axis, up);
    for (let j = 0; j < 3; j++) m[i + j * 4] += along[j] * (c * u - s * v) + up[j] * (c * v + s * u);
  }
  if (!pose.secondary) pose.offhand = support(m, id);
}

function support(m: M, id: number): V {
  return at(m, [0, id === WeaponId.Scythe ? -0.283 : -0.164, 0]);
}

function shieldPose(
  time: number,
  weight: number,
  ready: number,
  parry: number,
  brace: number,
  lowered: number,
) {
  // Pull the shield clear of the sword's return path, then meet the
  // block with the plate square to the incoming blow.
  const shield = lerp(
    [-0.353 - 0.056 * weight, 0.154 + 0.053 * weight, 0.305 - 0.143 * weight - 0.119 * ready],
    [-0.398 + 0.082 * parry, 0.426 + 0.071 * parry, 0.507 - 0.075 * parry],
    brace,
  );
  const offhand = lerp(shield, [-0.447, -0.036, 0.079], lowered);
  const secondary = T(
    ...offhand,
    -0.487 - 0.428 * weight - 0.86 * lowered + 0.284 * brace - 0.331 * parry,
    -0.169 + 0.064 * brace - 0.164 * parry,
    0.042 * sin(time * 1.77) - 0.197 * weight,
    0.921,
  );
  return { offhand, secondary };
}

export function meleePose(id: number, action: AttackPose, pitch: number, lowered: number): MeleePose {
  const { strike: phase = 0, combo = 1, alt, guard = Number(!!action.block), time, carry = 0 } = action;
  const sword = id === WeaponId.SwordAndShield,
    daggers = id === WeaponId.DualDaggers,
    hook = id === WeaponId.Scythe,
    hammer = id === WeaponId.Hammer;
  const backhand = !alt && combo === 2;
  const finish = !alt && combo === 3;
  const chop = (id === WeaponId.Greatsword || hammer) && (finish || alt);
  const thrust = sword && finish;
  const side = backhand ? -1 : 1;
  // The hips break first, followed by the shoulders, the pommel, then
  // the point. Keep the end of the cut for a beat before lifting back.
  const load = ease(phase / (chop ? 0.19 : 0.14));
  const recover = ease((phase - (chop ? 0.55 : 0.49)) / (chop ? 0.45 : 0.51));
  const effort = action.reducedMotion ? 0.53 : 1;
  const weight = load * (1 - recover) * (1 - guard) * effort;
  const lead = (start: number, span: number) => 1 - 2 * ease((phase - start) / span);
  const hips = lead(0.055, 0.314);
  const chest = lead(0.089, 0.322);
  const hand = lead(0.12, 0.334);
  const edge = lead(chop ? 0.19 : 0.158, chop ? 0.249 : 0.313);
  const extension = (1 - hand * hand) * weight;
  const drive = ease((phase - 0.105) / 0.259) * weight;
  const pull = thrust ? ease((0.291 - phase) / 0.146) * weight : 0;
  const heave = chop ? (alt ? 1.24 : 1) : hammer ? 0.84 : daggers ? 0.45 : 0.67;
  const rotation = (chop ? 0.246 : thrust ? 0.26 : hook ? 0.984 : daggers ? 0.53 : 0.69) * side;
  const brace = sword ? guard : 0;
  const parry = sword && !action.reducedMotion ? (action.parry ?? 0) : 0;
  const ready = daggers ? 0 : ease(carry) * (effort - weight) * (1 - brace) * (1 - lowered);
  // Compress before the cut and let the shoulders settle just after the
  // blade passes its low point. Never advance the simulation strike.
  const anticipation = sin(PI * clamp(phase / 0.207)) ** 2 * weight;
  const settle = sin(PI * clamp((phase - 0.43) / 0.37)) ** 2 * weight;
  const body = {
    hips: 0.32 * rotation * hips * weight + brace * 0.065 - 0.105 * ready,
    chest: rotation * chest * weight + brace * 0.174 - 0.357 * ready + 0.216 * pull - 0.162 * parry,
    lean:
      heave * (0.32 * drive - 0.107 * weight - 0.066 * anticipation + 0.057 * settle) +
      0.052 * brace -
      0.097 * parry,
    // Drop the opposite shoulder to clear the high cut. The cloak
    // follows the turn a little later, as the point catches up.
    roll:
      (chop ? 0.196 * weight - 0.137 * drive : thrust ? 0.153 * extension : 0.14 * side * chest * weight) -
      0.087 * brace,
    follow: rotation * (edge - chest) * weight,
    sink:
      heave * (0.024 * weight + 0.093 * drive + 0.033 * anticipation + 0.014 * settle) +
      0.048 * brace +
      0.052 * parry,
    advance: heave * (0.157 * drive - 0.044 * weight) + (thrust ? 0.117 * extension : 0) - 0.048 * parry,
  };
  const aim = -0.417 * pitch * (1 - 0.8 * drive);
  // Carry the point around the outside of the shoulder as the hand
  // comes up from the hip, clear of the head even when looking up.
  const outside = lowered ? 0.988 * sin(PI * lowered) : 0;
  if (daggers) {
    // Alternate the leading hand. The paired finish crosses at two
    // different heights, while Shadow dash drives both points forward.
    const knife = (d: number) => {
      const active = alt || finish || d === side;
      const strike = active ? weight : 0;
      const reach = active ? extension : -0.45 * weight;
      const x = d * (0.328 - 0.143 * strike + (alt ? 0 : 0.15 * hand * strike));
      const y = 0.129 + d * 0.037 + (finish ? d * 0.119 : 0.121 * hand) * strike + reach * 0.119;
      const z = 0.273 + 0.124 * strike + reach * (finish ? 0.139 : 0.166);
      const angle = alt ? 0.049 : 1.054 * edge;
      return grip(
        lerp([x, y, z], [d * 0.391, -0.11, 0.119], lowered),
        d * (mix(0.584, angle, strike) - outside),
        mix(mix(0.748, 1.368 - 0.279 * edge, strike) + aim, -2.163, lowered),
        d * 0.326 * strike,
        0.816,
      );
    };
    const secondary = knife(-1);
    return { ...body, weapon: knife(1), secondary, offhand: at(secondary, [0, 0, 0]) };
  }
  if (sword) {
    const arc = side * edge;
    const x = mix(0.358, thrust ? 0.356 : 0.189 + side * hand * 0.183, weight) - 0.236 * ready + 0.128 * pull;
    const y = 0.127 + 0.15 * extension + weight * (thrust ? 0.134 : 0.107 * side * hand) + 0.114 * pull;
    const z = 0.254 + 0.109 * weight + (thrust ? 0.211 : 0.164) * extension + 0.111 * ready - 0.227 * pull;
    const blade = grip(
      lerp([x - 0.072 * brace, y + 0.072 * brace, z + 0.012 * brace], [0.403, -0.091, 0.102], lowered),
      mix(
        mix(0.624, thrust ? 0.176 : 0.966 * arc - 0.106, weight) - 1.402 * ready + 0.317 * pull,
        -0.168,
        lowered,
      ) - outside,
      mix(
        mix(0.719, thrust ? 1.313 : 1.408 - 0.54 * side * hand, weight) + 0.591 * ready + aim,
        -2.28,
        lowered,
      ),
      0.439 * weight,
      0.812,
    );
    const { offhand, secondary } = shieldPose(time, weight, ready, parry, brace, lowered);
    return { ...body, weapon: blade, offhand, secondary };
  }

  const slam = chop && alt;
  const lift = chop ? 0.231 * (1 + hand) : 0.111 * side * hand;
  const x = mix(0.126, (chop ? 0.109 : 0.156) * side * hand + 0.048, weight) - 0.174 * ready;
  const y = 0.162 + 0.126 * extension + (lift + (hook ? 0.06 : 0)) * weight;
  const z =
    0.333 + 0.052 * weight + 0.154 * extension + 0.03 * ready + (chop ? 0.086 * drive * hand * hand : 0);
  const sweep = side * edge;
  let yaw = 0.914 * sweep,
    tilt = 1.401 - 0.574 * sweep,
    bank = 0.481;
  if (chop) {
    yaw = 0.319 + 0.603 * edge;
    const rebound = sin(PI * clamp((phase - 0.439) / 0.214));
    tilt =
      mix(slam ? 0.069 : 0.277, (slam ? 1.961 : 1.815) + (hammer ? 0.128 : 0), (1 - edge) * 0.5) -
      0.13 * rebound;
    bank = hammer ? 0 : 1.236;
  } else if (hook) {
    // The crescent reaches a metre across the haft. Lead with its hook
    // through the entire wide sweep, including the draining alternate.
    yaw = 1.118 + (alt || finish ? 0.673 : 0.573) * sweep;
    tilt = 1.506 - (alt ? -0.553 : finish ? 0.065 : 0.287) * edge;
    bank = -1.519;
  } else if (hammer) {
    yaw = 0.601 * sweep;
    tilt = 1.127 - 0.908 * edge;
    bank = -0.453 * side;
  }
  const weapon = grip(
    lerp([x, y, z], hook ? [0.475, 0.071, 0.096] : [0.436, -0.043, 0.096], lowered),
    mix(
      mix(hook ? 1.148 : 0.686, yaw, weight) - (hook ? 0.497 : 1.369) * ready,
      hook ? PI - 0.164 : -0.179,
      lowered,
    ) - (hook ? 0 : outside),
    mix(mix(hook ? 0.248 : 0.671, tilt, weight) + 0.652 * ready + aim, hook ? 0.311 : -2.09, lowered),
    mix(hook ? -0.162 : 0, bank, weight) - (hook ? 1.041 : 0) * ready,
    0.856,
  );
  const offhand = lerp(support(weapon, id), [-0.321, -0.131 + 0.013 * sin(time * 1.77), 0.151], lowered);
  return { ...body, weapon, offhand };
}
