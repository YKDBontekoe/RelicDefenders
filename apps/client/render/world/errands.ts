import {
  type M,
  type V,
  T,
  abs,
  at,
  atan2,
  clamp,
  cos,
  hypot,
  lerp,
  max,
  mix,
  multiply,
  PI,
  position,
  segment,
  sides,
  sin,
  TAU,
} from '../core/sculpt';
import { coatHem } from '../actors/uniforms';
import { J } from '../actors/costumes';
import { blinkAt } from '../core/blink';
import { joint } from '../actors/actors';
import { eyePose, expressionKeys, speakingJoint } from '../actors/faces';
import { handwork } from './instruments';
import { angleTo, visitors, type Passerby } from './square';
import { cast } from './trades';
import { footCycle, strideLength } from '../actors/locomotion';

/** The three lights have staggered ballistic arcs. Wrist positions converge
 * on each catch, dip, and accelerate up again for the next throw. */
export function cascade(t: number, i: number): V {
  const beat = (t * 1.17 + (i * 2) / 3) % 2;
  const dir = beat < 1 ? 1 : -1;
  const u = beat % 1;
  return [dir * (0.25 - 0.5 * u), 1.132 + 4 * u * (1 - u) * 0.966, 0.385 + 0.094 * sin(u * PI)];
}
function carry(p: Passerby, t: number, bob: number, swing: number, weight: number, attention: number) {
  const job = visitors[p.id].trade;
  const breath = 0.017 * sin(t * 2.39 + p.id);
  const h = bob + breath;
  let left = T(-0.299, 0.831 + h + 0.079 * abs(swing), 0.103 + swing, 0.48, 1.14);
  let right = T(0.299, 0.831 + h + 0.079 * abs(swing), 0.103 - swing, -0.48, 1.14);
  let tool = T();
  switch (job) {
    case 'guard': {
      right = T(0.321, 1.111 + h, 0.253 - swing * 0.42, 0, 0.31);
      left = T(-0.37, 1.117 + h, 0.317 + swing * 0.35, 0, 0.44);
      tool = multiply(right, T(0, 0, 0.047, -0.17, -0.614 + 0.1 * swing, 0.041));
      break;
    }
    case 'runner': {
      left = T(-0.259, 1.119 + h + 0.4 * swing, 0.286 + swing * 0.53, 0.467, 0.363);
      right = T(0.283, 1.108 + h - 0.4 * swing, 0.264 - swing * 0.61, -0.317, 0.318);
      tool = multiply(left, T(0, 0, 0.042, -0.37, -0.63, -0.281));
      break;
    }
    case 'scholar': {
      tool = T(0, 1.218 + h, 0.361, 0, -0.57 + breath, 0.056 * sin(t));
      left = multiply(tool, T(-0.176, -0.023, 0.018, 0.541, 0.21, 0.63));
      right = multiply(tool, T(0.172, -0.018, 0.021, -0.541, 0.218, -0.66));
      break;
    }
    case 'baker':
    case 'herbalist':
    case 'porter': {
      const box = job === 'porter';
      tool = T(0, 1.11 + h, box ? 0.39 : 0.36, 0.039 * sin(t * 1.737), 0.012, 0.031 * cos(t * 1.78));
      for (const d of sides) {
        const hand = multiply(tool, T(d * (box ? 0.24 : 0.216), -0.038, -0.043, -d * 0.38, 0, -d * 0.652));
        if (d > 0) right = hand;
        else left = hand;
      }
      break;
    }
    case 'acolyte': {
      right = T(0.362, 1.192 + h, 0.362 - swing * 0.47, -0.32, 0.24);
      tool = T(0.362, 1.192 + h, 0.397 - swing * 0.47, 0, 0.357 * swing, 0.055 * cos(t * 2.7));
      break;
    }
    case 'player': {
      for (const d of sides) {
        const beat = t * 1.17 * 1.5 + (d < 0 ? 0.5 : 0);
        const hand = T(
          d * (0.264 + 0.043 * sin(TAU * beat)),
          1.116 + 0.105 * sin(beat * TAU),
          0.365 + 0.027 * sin(beat * TAU + 1),
          -d * 0.19,
          -0.176,
          d * 0.86,
        );
        if (d < 0) left = hand;
        else right = hand;
      }
      break;
    }
    case 'pupil': {
      const gap = 0.042 + 0.164 * (0.5 + 0.5 * sin(t * 11.54)) ** 2;
      left = T(-gap, 1.209 + h, 0.37, 0.71, -0.318);
      right = T(gap, 1.207 + h, 0.37, -0.71, -0.318);
      break;
    }
    case 'keeper': {
      const hello = attention;
      const wave = 0.103 * sin(t * 9.39);
      const p: V = lerp(
        [0.304, 0.942 + 0.216 * weight + h, 0.247 - swing * 0.71],
        [0.374 + wave, 1.637 + h, 0.217],
        hello,
      );
      right = T(...p, -0.137, mix(-0.31, -1.301, hello), wave * 3 + 0.245);
      break;
    }
  }
  return { left, right, tool };
}
function focusPitch(job: (typeof visitors)[number]['trade']) {
  switch (job) {
    case 'player':
      return -0.18;
    case 'pupil':
      return -0.49;
    case 'scholar':
      return 0.42;
    case 'keeper':
      return 0.071;
    default:
      return 0;
  }
}
export function visitorPose(
  p: Passerby,
  root: M,
  time: number,
  viewer?: { x: number; z: number },
  still = false,
) {
  const { id, speed } = p;
  const a = cast[id],
    job = visitors[id].trade;
  const t = (still ? 0 : time) + (job === 'player' ? 0 : id * 1.222);
  const near = viewer ? clamp((3.45 - hypot(viewer.x - p.x, viewer.z - p.z)) * 0.72) : 0;
  const toward = viewer ? angleTo(p.yaw, atan2(viewer.x - p.x, viewer.z - p.z)) : 0;
  const attention = near * clamp((2.61 - abs(toward)) * 1.33);
  const glance = clamp(toward, -1.31, 1.31) * attention;
  const motion = clamp(speed);
  const phase = (p.distance * TAU) / (a.depth * strideLength(visitors[id].speed)) + id * 1.698;
  const bob = 0.027 * cos(2 * phase) * motion - 0.021 * motion;
  const swing = cos(phase) * motion * (0.158 + 0.041 * speed);
  const breath = sin(t * 2.231);
  const shift = 0.021 * sin(phase) * motion + 0.013 * sin(t * 1.49);
  const twist = 0.13 * sin(phase) * motion + 0.067 * cos(t * 1.731) + 0.293 * glance;
  const forward =
    0.036 * speed + 0.012 * breath + (job === 'scholar' ? 0.076 : job === 'porter' ? -0.069 : 0);
  const hips = T(shift, 0.916 + bob + 0.007 * breath, 0, -0.071 * sin(phase) * motion, 0, shift);
  const torso = multiply(hips, T(0, 0.096, 0, twist, forward, -shift));
  const interest = focusPitch(job);
  const gaze = mix(interest + 0.047 * sin(t * 3.71), 0.031 + 0.077 * sin(t * 6.37), attention);
  const head = multiply(
    torso,
    T(
      0,
      0.633,
      0.037,
      0.69 * glance + 0.119 * sin(t * 1.41),
      gaze - forward,
      0.035 * breath,
      a.head / a.width,
      a.head / a.height,
      a.head / a.depth,
    ),
  );
  const matrices: M[] = [];
  function set(idx: number, m: M) {
    matrices[idx] = multiply(root, m);
  }
  set(J.torso, torso);
  set(J.head, head);
  set(J.belt, hips);
  set(
    coatHem,
    multiply(
      hips,
      T(0, 0, 0, -0.054 * sin(phase - 0.51) * motion, 0.058 * motion + 0.008 * breath, -0.68 * shift),
    ),
  );
  set(J.tail, multiply(hips, T(0, 0, 0, 0.36 * sin(t * 2.2), 0.183 * cos(t * 2.783))));
  const blink = still ? 0 : blinkAt(id, t);
  const dart = 0.0012 * Math.tanh(3.12 * sin(t * 1.83 + id)) * (1 - attention);
  const eyes = eyePose(head, blink, dart + 0.0014 * glance, 0.00043 * breath);
  set(J.eyes, eyes.lower);
  set(expressionKeys.blink, eyes.upper);
  set(expressionKeys.pupils, eyes.gaze);
  for (const d of sides) {
    const lift = 0.0022 * attention * (1 + 0.4 * d) + 0.00094 * breath - 0.0014 * blink;
    set(d < 0 ? expressionKeys.left : expressionKeys.right, multiply(head, T(0, lift, 0)));
  }
  const words = (attention + 0.52 * p.rest) * (0.4 + 0.35 * sin(t * 14.173) + 0.151 * cos(t * 22.87));
  set(expressionKeys.jaw, multiply(head, T(0, -0.005 * words, 0)));
  set(
    speakingJoint,
    multiply(head, T(0, -0.067 * (1 - words), -0.009 * (1 - words), 0, 0, 0, 0.97, 0.006 + max(0, words), 1)),
  );
  const action = carry(p, t, bob, swing, p.rest, attention);
  set(handwork.main, action.tool);
  for (const d of sides) {
    const left = d < 0;
    const foot = footCycle(phase, d, visitors[id].speed);
    const hip = at(hips, [d * 0.093, 0, 0]);
    const ankle: V = [
      d * (0.143 + 0.026 * p.rest),
      0.09 + foot.lift * motion,
      foot.forward * motion + 0.089 * p.rest * d,
    ];
    const knee = joint(hip, ankle, [d * 0.249, 0, 1], 0.431, 0.422);
    set(left ? J.thighL : J.thighR, segment(hip, knee));
    set(left ? J.shinL : J.shinR, segment(knee, ankle));
    set(left ? J.footL : J.footR, T(...ankle, d * (0.095 + 0.121 * p.rest), foot.pitch * motion));
    const width = a.appearance.body === 2 ? 0.217 : a.appearance.body === 1 ? 0.189 : 0.203;
    const shoulder = at(torso, [d * width, 0.351, 0]);
    const hand = left ? action.left : action.right;
    const wrist = position(hand);
    const elbow = joint(shoulder, wrist, [d * 0.726, -0.741, -0.603], 0.306, 0.302);
    set(left ? J.left : J.right, segment(shoulder, elbow));
    set(left ? J.armourL : J.armourR, multiply(torso, T(d * width, 0.374, 0, 0, 0, -d * 0.051)));
    set(left ? J.foreL : J.foreR, segment(elbow, wrist));
    set(left ? J.handL : J.handR, hand);
    set(left ? 32 : 33, hand);
  }
  return matrices;
}
