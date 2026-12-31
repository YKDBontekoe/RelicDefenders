import { BodyId } from '../../../../packages/progression/catalog';
import { FacilityId } from '../../../../packages/content/facilities';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import {
  type M,
  type V,
  T,
  abs,
  at,
  clamp,
  cos,
  hypot,
  lerp,
  max,
  mix,
  multiply,
  PI,
  point,
  position,
  segment,
  sides,
  sin,
  sub,
  sum,
  TAU,
} from '../core/sculpt';
import { staff, staffFloor, type CastMember } from '../actors/portraits';
import { J } from '../actors/costumes';
import { joint } from '../actors/actors';
import { blinkAt } from '../core/blink';
import { expressionKeys, speakingJoint, eyePose } from '../actors/faces';
import { staffModel, coatHem } from '../actors/uniforms';
import { handwork } from './instruments';
import { halo, contact, mote, line } from './ambient';
import { edge, ember, arc } from '../actors/weapons';

interface Routine {
  left: M;
  right: M;
  tool: M;
  motion: M;
  torso: number;
  turn: number;
  gaze: number;
  angle: number;
  accent?: V;
  impact?: number;
}
const smooth = (x: number) => {
  const f = clamp(x);
  return f * f * (3 - 2 * f);
};

function rowanRoutine(left: M, lift: number, wave: number, gesture: number, idle: number): Routine {
  const right = T(0.254 + 0.021 * wave, 1.128 + lift, 0.334, 0.076, 0.67 + 0.11 * wave, 0.49);
  return {
    left,
    right,
    tool: right,
    motion: multiply(right, T(0, 0.013, 0, 0.41 * gesture)),
    torso: 0.016,
    turn: -0.106,
    gaze: 0.212 * idle,
    angle: 0.134 * wave,
  };
}

/** The poses are defined in the worker's own space. The solver places shoulder,
 * elbow and wrist against the tool so the grips survive all the body variants. */
export function routine(id: number, t: number, attention: number): Routine {
  const lift = 0.021 * sin(t * 2.347 + id * 0.43);
  const wave = sin(t * 1.418);
  const gesture = sin(t * 2.961 + 0.14 * id);
  const cycle = (t % 4.6) / 4.6;
  const explain = attention * (0.318 + 0.682 * smooth(0.522 + 0.475 * gesture));
  const idle = 1 - attention;
  const gestureLeft = greeting(lift, explain, gesture);
  if (id === FacilityId.Outskirts) return rowanRoutine(gestureLeft, lift, wave, gesture, idle);
  if (id === FacilityId.CursedMerchant)
    return vesperRoutine(t, gestureLeft, lift, wave, gesture, idle, cycle);
  let left = T(-0.256, 1.001, 0.15),
    right = T(0.234, 1.14, 0.289);
  let tool = T(),
    motion = T();
  let torso = 0.016,
    turn = 0.103,
    gaze = 0,
    angle = 0.134 * wave;
  let accent: V | undefined, impact: number | undefined;
  switch (id) {
    case FacilityId.GreatHall: {
      left = T(
        ...lerp([-0.187, 1.133 + lift, 0.181], position(gestureLeft), attention),
        0.118 - 0.855 * attention,
        -0.226 + 0.063 * attention,
        -0.527 + 0.167 * attention,
      );
      right = T(
        0.212 + 0.037 * wave,
        1.167 + lift + 0.014 * gesture,
        0.319,
        0.117,
        0.459,
        0.62 + 0.27 * wave,
      );
      tool = right;
      torso = -0.048;
      turn = -0.192;
      break;
    }
    case FacilityId.Blacksmith: {
      // Hammer head face meets the iron at y=.954, z=.567 just as sparks launch.
      const tick = (t / 1.968) % 1;
      const load = smooth((tick - 0.136) / 0.514) * (1 - smooth((tick - 0.812) / 0.188));
      const rebound = 0.153 * sin(PI * clamp(tick / 0.106));
      const raised = mix(load + rebound, 0.265 + 0.047 * wave, attention);
      right = T(
        0.276 + 0.019 * raised,
        1.065 + 0.359 * raised,
        0.253 + 0.106 * raised,
        0,
        PI / 2 - raised * 1.317,
        -0.107 * raised,
      );
      tool = right;
      left = T(-0.199, 1.006, 0.41, 0.068, 1.342, -0.869);
      torso = 0.104 + 0.191 * (1 - raised) * idle;
      turn = 0.127 - 0.247 * raised;
      gaze = (0.476 - 0.18 * raised) * idle;
      angle = 0.199;
      if (tick < 0.259 && attention < 0.48) impact = tick / 0.259;
      break;
    }
    case FacilityId.ArcaneLibrary: {
      const p: V = [0.139 + 0.043 * wave, 1.234 + lift + 0.036 * gesture, 0.473];
      tool = T(...p, -0.211 + 0.13 * wave, -0.373 + 0.058 * gesture, 0.064 * wave);
      right = T(...sum(p, [0.049, -0.129, -0.092]), -0.73, -0.081, 0.268);
      const flip = smooth((cycle - 0.649) / 0.212);
      motion = multiply(tool, T(0, 0.008, 0, 0, 0, 0.224 + flip * (PI - 0.448)));
      const read = idle * smooth((cycle - 0.226) / 0.143) * (1 - smooth((cycle - 0.761) / 0.161));
      const follow: V = at(tool, [-0.112, 0.153, 0.102 * sin(10 * cycle)]);
      left = T(
        ...lerp(position(gestureLeft), follow, read),
        -0.971 + 0.681 * read,
        -0.091 + 0.21 * read,
        -0.411 + 0.751 * read,
      );
      torso = 0.011;
      turn = -0.185;
      gaze = 0.347 * idle * (1 - smooth((cycle - 0.71) / 0.21));
      angle = 0.142;
      accent = p;
      break;
    }
    case FacilityId.RuneLaboratory: {
      const p: V = [0.291 + 0.115 * wave, 1.399 + 0.079 * gesture, 0.409];
      tool = T(...p, t * 0.561, 0.039 * wave, -0.113 * wave);
      motion = T(...p, t * 1.111, 0.69 * wave, 0.511 * gesture);
      right = T(...sum(p, [0.012, -0.218, -0.044]), -0.718, -0.157, 0.247);
      left = T(-0.197 - 0.174 * explain, 1.273 + lift, 0.372 + 0.057 * gesture, 0.758, -0.397, -0.753);
      torso = -0.034;
      turn = 0.181;
      gaze = 0.122 * idle;
      angle = 0.232 * wave;
      accent = p;
      break;
    }
    case FacilityId.TrainingGrounds: {
      const rotate = smooth(0.478 + 0.522 * wave);
      const instruct = smooth(0.14 + sin(t * 0.849)) * idle;
      right = T(
        0.367 + 0.039 * gesture - 0.167 * instruct,
        1.093 + 0.107 * rotate + lift + 0.107 * instruct,
        0.417 + 0.088 * instruct,
        0.641 - rotate * 0.894 - 0.248 * instruct,
        0.71 - rotate * 0.497 + 0.649 * instruct,
        -0.641 + rotate * 0.51,
      );
      left = T(-0.272 - 0.084 * explain, 1.161 + 0.122 * explain + lift, 0.308, 0.426, -0.859, -0.827);
      tool = right;
      turn = 0.303 - 0.609 * instruct;
      torso = 0.082 + 0.141 * instruct;
      angle = 0.198;
      break;
    }
    case FacilityId.PetSanctuary: {
      const rock = sin(t * 1.791);
      const p: V = [0.029 + 0.112 * rock, 1.239 + lift + 0.032 * gesture, 0.355];
      tool = T(...p, 0.355 * wave, 0.084 * gesture, 0.127 * rock);
      right = T(...sum(p, [0.094, -0.119, -0.042]), -0.641, -0.026, 0.573);
      left = T(...sum(p, [-0.097, -0.119, -0.046]), 0.62, -0.081, -0.465);
      torso = 0.024;
      turn = 0.189 * rock;
      angle = rock * 0.196;
      gaze = idle * (0.256 + 0.189 * gesture);
      break;
    }
    case FacilityId.TrophyHall: {
      const toast = smooth(0.177 + 0.844 * sin(t * 1.177)) * idle;
      left = T(
        -0.222 + 0.047 * gesture,
        1.203 + lift + 0.03 * wave + 0.281 * toast,
        0.476 - 0.038 * toast,
        0.201,
        0.072,
        0.126 * gesture,
      );
      right = T(0.211 + 0.076 * explain, 1.046 + lift + 0.181 * explain, 0.372, -0.456, -0.143, 0.297);
      tool = left;
      turn = 0.251;
      torso = -0.034;
      gaze = (0.166 - 0.318 * toast) * idle;
      angle = -0.214;
      break;
    }
    case FacilityId.Armory: {
      const wipe = sin(t * 3.94) * idle;
      left = T(-0.145, 1.091 + lift, 0.317, 0.123, 0.096, 0.112 * wave);
      tool = multiply(left, T(0, 0, 0.042));
      const p = at(tool, [0.079 + 0.123 * wipe, 0.064 + 0.073 * cos(t * 3.94), 0.157]);
      right = T(...lerp(p, [0.327, 1.114 + lift + 0.124 * explain, 0.378], attention), -0.51, -0.66, 1.667);
      turn = 0.211;
      torso = 0.059;
      gaze = 0.213 * idle;
      angle = -0.213;
      break;
    }
    case FacilityId.PortalChamber: {
      const p: V = [0.316 + 0.043 * wave, 1.408 + 0.058 * gesture, 0.437];
      tool = T(...p, 0.629 * t, 0.319 * wave, 0.481 * gesture);
      motion = T(...p, -1.207 * t, 1.491 * wave, 0.843 * gesture);
      right = T(...sum(p, [-0.042, -0.249, -0.063]), -0.681, -0.081, 0.179);
      left = gestureLeft;
      torso = -0.017;
      turn = -0.153;
      gaze = -0.034;
      angle = 0.262;
      accent = p;
      break;
    }
    case FacilityId.Marketplace: {
      const pass = (t / 2.288) % 1;
      const wind = smooth((pass - 0.064) / 0.123);
      const toss = clamp((pass - 0.187) / 0.407);
      const follow = sin(toss * PI);
      const catchCoin = smooth((pass - 0.59) / 0.177);
      const pulse = wind - catchCoin;
      const p: V = [0.328 + 0.023 * wave + 0.038 * pulse, 1.071 + 0.176 * pulse + lift, 0.353];
      right = T(...p, 0.711 + 0.158 * pulse, -0.244 + 0.313 * follow, 0.084 + 0.163 * follow);
      left = T(-0.147 - 0.117 * explain, 1.113 + lift, 0.284, 0.476, -0.014, -0.183);
      tool = multiply(left, T(0, 0.095, 0.047));
      const gold: V = sum(p, [
        0.039 + 0.017 * follow,
        0.053 + 0.476 * 4 * toss * (1 - toss),
        0.044 + 0.039 * follow,
      ]);
      motion = T(...gold, 0, toss * TAU * 3, 0.091 + 0.314 * follow);
      if (follow > 0.01) accent = gold;
      turn = -0.173;
      torso = 0.021;
      gaze = (0.178 - 0.292 * follow) * idle;
      angle = 0.271 * follow;
      break;
    }
    case FacilityId.Vault: {
      right = T(
        0.318 + 0.053 * gesture,
        1.349 + 0.044 * wave + lift,
        0.374,
        0.624 * wave,
        -0.082 * gesture,
        0.217 * sin(t * 3.191),
      );
      tool = right;
      left = gestureLeft;
      turn = -0.161;
      gaze = 0.161 * idle;
      angle = 0.211;
      break;
    }
    case FacilityId.DefenseWorkshop: {
      const p: V = [0.162, 1.141 + lift, 0.384];
      left = T(-0.217, 1.176 + 0.087 * wave + lift, 0.439, 0.586, 0.187, -0.711 + 0.647 * wave);
      tool = left;
      right = T(...p, -0.427, -0.019, 0.237);
      motion = multiply(right, T(0, 0.061, 0.037, t * 0.732, 0.214, 0.029));
      turn = 0.227;
      torso = 0.064;
      gaze = 0.219 * idle;
      angle = 0.116;
      break;
    }
  }
  return { left, right, tool, motion, torso, turn, gaze, angle, accent, impact };
}

function poseLimbs(
  set: (idx: number, m: M) => void,
  member: CastMember,
  a: Routine,
  hips: M,
  torso: M,
  yaw: number,
) {
  const id = member.id;
  const spread =
    id === FacilityId.Blacksmith || id === FacilityId.TrainingGrounds
      ? 0.242
      : member.appearance.body === BodyId.Broad
        ? 0.196
        : 0.144;
  for (const d of sides) {
    const left = d < 0;
    const hip = at(hips, [d * 0.093, 0, 0]);
    const ankle: V = [
      d * spread,
      0.09,
      (id === FacilityId.TrainingGrounds ? 0.162 : id === FacilityId.GreatHall ? 0.016 : 0.068) *
        d *
        (id % 2 ? 1 : -1),
    ];
    const knee = joint(hip, ankle, [d * 0.328, 0, 1], 0.431, 0.422);
    set(left ? J.thighL : J.thighR, segment(hip, knee));
    set(left ? J.shinL : J.shinR, segment(knee, ankle));
    set(left ? J.footL : J.footR, T(...ankle, d * 0.296 + yaw * 0.6));
    const size =
      member.appearance.body === BodyId.Broad
        ? 0.217
        : member.appearance.body === BodyId.Slender
          ? 0.189
          : 0.203;
    const shoulder = at(torso, [d * size, 0.351, 0]);
    const hand = left ? a.left : a.right;
    const wrist = position(hand),
      elbow = joint(shoulder, wrist, [d * 0.736, -0.744, -0.512], 0.306, 0.302);
    set(left ? J.left : J.right, segment(shoulder, elbow));
    set(
      left ? J.armourL : J.armourR,
      multiply(torso, T(d * size, 0.374, 0, 0, 0, -d * (0.031 - 0.436 * max(0, wrist[1] - shoulder[1])))),
    );
    set(left ? J.foreL : J.foreR, segment(elbow, wrist));
    set(left ? J.handL : J.handR, hand);
  }
}

export function walkStaff(pose: M[], root: M, cycle: number, amount = 1) {
  const belt = pose[J.belt];
  for (const dir of sides) {
    const phase = cycle + (dir > 0 ? PI : 0);
    const hip = at(belt, [dir * 0.101, 0, 0]);
    const foot = at(root, [
      dir * 0.206,
      0.09 + Math.max(0, sin(phase)) * 0.17 * amount,
      -cos(phase) * 0.303 * amount,
    ]);
    const knee = joint(hip, foot, [root[2], 0, root[10]], 0.39, 0.38);
    pose[dir > 0 ? J.thighR : J.thighL] = segment(hip, knee);
    pose[dir > 0 ? J.shinR : J.shinL] = segment(knee, foot);
    const sole = pose[dir > 0 ? J.footR : J.footL];
    sole[3] = foot[0];
    sole[7] = foot[1];
    sole[11] = foot[2];
  }
}
function carryParcel(a: Routine, parcel: M) {
  a.left = multiply(parcel, T(-0.299, 0.015, 0, 1.26, -0.42, 0.3));
  a.right = multiply(parcel, T(0.299, 0.015, 0, -1.26, -0.42, -0.3));
  a.tool = parcel;
  a.torso = 0.052;
  a.turn = 0;
  a.gaze = 0.12;
  a.angle = 0.016;
}

function glanceAngle(id: number) {
  return id === FacilityId.Blacksmith
    ? 0.147
    : id === FacilityId.ArcaneLibrary
      ? 0.158
      : id === FacilityId.Marketplace
        ? 0.179
        : id === FacilityId.Armory
          ? -0.153
          : -0.086;
}
export function staffPose(
  root: M,
  member: CastMember,
  t: number,
  attention: number,
  still = false,
  guest?: { angle: number; near: number },
  parcel?: M,
) {
  const id = member.id,
    look = clamp(attention);
  const a = routine(id, t, look);
  if (parcel) carryParcel(a, parcel);
  const q = still ? 0 : 1,
    breath = sin(t * 2.181 + id) * q;
  const talk = smooth(0.47 + 0.57 * sin(1.946 * t)) * look * q;
  const sway = sin(1.161 * t + 0.351 * id) * q;
  const shift = (id % 2 ? 0.027 : -0.017) + 0.012 * sway;
  const h = 0.919 + 0.006 * breath;
  const glanceAtVisitor =
    (guest?.near ?? 0) *
    (1 - look) *
    q *
    smooth(0.514 + 0.627 * sin(t * 0.891 + id)) *
    (id === FacilityId.Blacksmith ? 0.347 : 0.753);
  const yaw = a.turn + 0.046 * sway + (guest?.angle ?? 0) * glanceAtVisitor * 0.221;
  const lean = a.torso + 0.018 * breath + 0.022 * talk;
  const hips = T(shift, h, 0, 0.437 * yaw, 0, shift * 0.674);
  const torso = multiply(hips, T(0, 0.098, 0, 0.563 * yaw, lean, -0.511 * shift));
  const intent = smooth(0.41 + 0.61 * sin(1.452 * t + 0.36 * id)) * q;
  const listen = smooth(0.47 + 0.546 * cos(1.709 * t + id * 0.706)) * q;
  const tilt = 0.026 * sway + 0.061 * look * intent * sin(t * 2.544) * q - 0.039 * listen;
  const glance = listen * glanceAngle(id);
  const focus = mix(
    mix(a.angle + 0.029 * breath, guest?.angle ?? 0, glanceAtVisitor),
    -0.094 + 0.062 * sway + glance,
    look,
  );
  const head = multiply(
    torso,
    T(
      0,
      0.629,
      0.04,
      focus - yaw,
      a.gaze * (1 - glanceAtVisitor) -
        0.916 * lean -
        0.023 * breath +
        0.031 * talk +
        0.038 * listen +
        0.032 * sin(t * 3.314) * intent,
      tilt,
      member.head / member.width,
      member.head / member.height,
      member.head / member.depth,
    ),
  );
  const matrices: M[] = [];
  function set(idx: number, m: M) {
    matrices[idx] = multiply(root, m);
  }
  set(J.torso, torso);
  set(J.head, head);
  const blink = q * blinkAt(id, t);
  // Rapid eye movements alternate between the visitor's face and the object
  // in the artisan's hand. Small head movements follow with a longer period.
  const saccade = smooth(2.4 * sin(t * 1.564) - 0.362) - smooth(2.831 * cos(t * 1.1) - 1.133);
  const dx = 0.00117 * saccade * q + 0.00168 * look * glance - 0.00053;
  const dy = 0.00084 * (intent - listen) - 0.00103 * look * listen;
  const eyes = eyePose(head, max(blink, 0.048 * listen), dx, dy);
  set(J.eyes, eyes.lower);
  set(expressionKeys.blink, eyes.upper);
  set(expressionKeys.pupils, eyes.gaze);
  const syllable = 0.571 + 0.283 * sin(t * 17.461) + 0.146 * cos(t * 24.719);
  const speech = look * q * syllable * smooth(0.72 + 0.688 * sin(1.617 * t));
  const blinkBrow = 0.0014 * blink;
  for (const d of sides) {
    const high = 0.0032 * intent + 0.0038 * look * speech + max(0, d * 0.0037 * listen) - blinkBrow;
    const roll = d * (0.012 * intent - 0.064 * listen);
    set(
      d < 0 ? expressionKeys.left : expressionKeys.right,
      multiply(head, T(0, high - roll * d * 0.034, 0.0007 * intent, 0, 0, roll)),
    );
  }
  set(
    speakingJoint,
    multiply(
      head,
      T(0, -0.067 * (1 - speech), -0.009 * (1 - speech), 0, 0, 0, 0.96 + 0.04 * speech, 0.005 + speech, 1),
    ),
  );
  const jaw =
    id === FacilityId.RuneLaboratory
      ? T(0, -0.071 * (1 - speech), -0.004 * (1 - speech), 0, 0, 0, 1, 0.025 + speech, 1)
      : T(0, -0.0067 * speech, 0.0021 * speech, 0, -0.017 * speech);
  set(expressionKeys.jaw, multiply(head, jaw));
  const unfurl =
    id === FacilityId.Marketplace
      ? smooth(0.61 + sin(2.746 * t - 0.71)) * q
      : 0.341 * intent + 0.316 * speech;
  for (const d of sides) {
    const hand = d < 0 ? a.left : a.right;
    const flex = d < 0 ? -0.029 - 0.11 * listen : 0.045 - 0.273 * unfurl;
    const pivot = T(0, 0.002, 0.048);
    const rotate = multiply(T(0, 0, 0, 0, flex), T(0, -0.002, -0.048));
    set(d < 0 ? 32 : 33, multiply(hand, multiply(pivot, rotate)));
  }
  set(J.belt, hips);
  set(coatHem, multiply(hips, T(0, 0, 0, -0.021 * sway, 0.009 * breath, -0.014 * sway)));
  set(J.tail, multiply(hips, T(0, 0, 0, 0.43 * sway, 0.111 * breath)));
  set(handwork.main, a.tool);
  set(handwork.moving, a.motion);
  set(handwork.fixed, T());
  poseLimbs(set, member, a, hips, torso, yaw);
  return { matrices, accent: a.accent ? at(root, a.accent) : undefined, impact: a.impact };
}
export function attendant(
  stage: Stage,
  lens: Director,
  e: Environment,
  id: number,
  overhead = false,
  visitor?: V,
) {
  const anchor = lens.layout.npcs[id];
  const person = staff[id];
  if (!anchor || !person) return;
  const p = point(anchor);
  p[1] += staffFloor;
  const d = hypot(...sub(lens.eye, p));
  const speaking = lens.speaker === id ? lens.dialogueBlend : 0;
  const root = T(...p, anchor.yaw, 0, 0, person.width, person.height, person.depth);
  const near = d < 11.318 || speaking > 0;
  const detail = !near || overhead ? 0 : speaking > 0.093 && !e.low ? 2 : 1;
  const t = e.time + id * 0.517;
  let guest;
  if (visitor && near && !overhead) {
    const [dx, , dz] = sub(visitor, p),
      angle = Math.atan2(dx, dz) - anchor.yaw;
    const facing = cos(angle);
    guest = {
      angle: clamp(Math.atan2(sin(angle), facing), -0.793, 0.793),
      near: clamp((5.5 - hypot(dx, dz)) * 0.457) * clamp((facing - 0.119) * 1.937),
    };
  }
  const { matrices, accent, impact } = staffPose(root, person, t, speaking, e.still, guest);
  contact(stage, p, 0.421 * person.width, 0.76, 0.296);
  // A visit can put the camera at the resident before a queued portrait is ready.
  // Never substitute the distant silhouette while facing the guest or speaking.
  const portrait = lens.speaker === id || (visitor && hypot(visitor[0] - p[0], visitor[2] - p[2]) <= 3.2);
  stage.draw(
    'stewards/' + id,
    (s) => staffModel(s, person),
    root,
    0xffffff,
    1,
    'opaque',
    matrices,
    detail,
    portrait
      ? undefined
      : {
          kind: 'steward',
          id,
        },
  );
  if (!near || overhead) return;
  if (speaking > 0.01) {
    stage.light(at(root, [0.773, 2.117, 0.949]), 0xffdbb1, 2.44, 1.081 * speaking);
    stage.light(at(root, [-0.875, 1.824, -0.492]), 0x87c9ff, 1.758, 1.189 * speaking);
  }
  if (accent) accentLight(stage, lens, e, id, t, accent);
  if (id === FacilityId.Blacksmith) {
    const hit = at(root, [0.276, 0.958, 0.567]);
    halo(stage, lens, hit, 0.344, ember, 0.497);
    if (impact !== undefined && !e.still) {
      const f = 1 - impact;
      stage.light(hit, ember, 2.084, 2.817 * f);
      halo(stage, lens, hit, 0.674 * f, edge, 0.682 * f);
      for (let i = 0; i < (e.low ? 6 : 23); i++) {
        const a = i * 2.399;
        const distance = 0.213 + 0.576 * abs(sin(1.71 * i));
        const boost = 0.127 + 0.361 * abs(cos(i * 2.73));
        const spark = (k: number) =>
          sum(hit, [distance * k * sin(a), boost * 4 * k * (1 - k), distance * k * cos(a)]);
        const end = spark(impact);
        mote(stage, end, 0.014, i % 2 ? edge : ember, f, 2.13);
        if (!e.low && impact > 0.057) line(stage, spark(impact - 0.052), end, 0.007, ember, f * 0.868);
      }
    }
  }
}

function greeting(lift: number, explain: number, gesture: number) {
  return T(
    -0.337 - 0.054 * explain,
    1.094 + lift + 0.233 * explain,
    0.299 + 0.112 * explain,
    -0.971 - 0.25 * explain,
    -0.091 - 0.38 * explain,
    -0.411 - 0.165 * gesture,
  );
}
// Vesper raises a suspended relic, then turns it back toward the player.
function vesperRoutine(
  t: number,
  left: M,
  lift: number,
  wave: number,
  gesture: number,
  idle: number,
  cycle: number,
): Routine {
  const offer = smooth((cycle - 0.33) / 0.24) * (1 - smooth((cycle - 0.65) / 0.28));
  const reach = 0.062 * wave + 0.143 * offer;
  const p: V = [0.329 + 0.041 * wave, 1.337 + reach + lift, 0.36 + 0.035 * gesture];
  return {
    left,
    right: T(p[0], p[1] - 0.183, p[2] - 0.049, -0.24, -0.26, 1.57),
    tool: T(...p, t * 0.789, 0.21 * gesture),
    motion: T(...p, -t * 1.491, 0.43 * wave),
    torso: 0.049 + 0.051 * offer,
    turn: -0.101,
    gaze: 0.259 * idle * (1 - offer),
    angle: 0.221,
    accent: p,
  };
}
function accentLight(stage: Stage, lens: Director, e: Environment, id: number, t: number, accent: V) {
  const color =
    id === FacilityId.Marketplace
      ? edge
      : id === FacilityId.ArcaneLibrary || id === FacilityId.CursedMerchant
        ? 0xc579ff
        : arc;
  halo(
    stage,
    lens,
    accent,
    id === FacilityId.Marketplace ? 0.149 : 0.47,
    color,
    id === FacilityId.Marketplace ? 0.479 : 0.247,
  );
  if (id !== FacilityId.Marketplace && !e.low)
    for (let i = 0; i < 8; i++) {
      const k = i * 2.399 + t * 0.93;
      const y = (i * 0.417 + t * 0.41) % 1;
      const a = sum(accent, [0.224 * cos(k), -0.093 + 0.319 * y, 0.183 * sin(k)] as V);
      mote(stage, a, 0.012, color, sin(PI * y));
    }
}
