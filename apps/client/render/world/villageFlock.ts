import type { Site } from '../../../../packages/content/frontier/land';
import { onLand } from '../../../../packages/content/frontier/trails';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import {
  type M,
  type V,
  type Sculpt,
  T,
  O,
  Mat,
  PI,
  TAU,
  sin,
  cos,
  clamp,
  multiply,
  point,
  segment,
  sides,
} from '../core/sculpt';
import { contact } from './ambient';

const amber = 0xf19c32;
function bird(s: Sculpt, duck: boolean, young: boolean) {
  const plumage = young ? 0xf6ca53 : duck ? 0x997456 : 0xe7a863;
  const crest = young ? 0xffdc73 : duck ? 0x1b7267 : 0xffecb6;
  const tip = young ? 0xd89036 : duck ? 0x3f5064 : 0x663431;
  s.oval(O, [0.174, 0.158, 0.255], plumage, Mat.Feather, 9, 6);
  for (const dir of sides) {
    s.oval([dir * 0.137, 0, -0.035], [0.068, 0.113, 0.186], crest, Mat.Feather, 7, 5);
    if (!young) {
      s.oval([dir * 0.178, 0, -0.089], [0.041, 0.067, 0.127], tip, Mat.Feather, 7, 4);
      s.rod(
        [dir * 0.031, 0, -0.149],
        [0.079 * dir, duck ? 0.056 : 0.231, -0.338],
        0.078,
        tip,
        Mat.Feather,
        0.016,
        5,
      );
    }
  }
  s.bind(1, () => {
    s.rod([0, -0.018, 0], [0, 0.201, 0.103], 0.102, crest, Mat.Feather, 0.081, 7);
    s.oval([0, 0.222, 0.105], [0.104, 0.108, 0.114], crest, Mat.Feather, 8, 6);
    for (const dir of sides) {
      const eye: V = [dir * 0.079, 0.245, 0.169];
      s.oval(eye, [0.022, 0.024, 0.022], 0x1f1920, Mat.Cornea, 6, 4);
    }
    if (!duck && !young) {
      for (let j = -1; j <= 1; j++)
        s.oval(
          [0, 0.335 - 0.018 * j * j, 0.113 + 0.055 * j],
          [0.034, 0.068, 0.038],
          0xd03222,
          Mat.Leather,
          6,
          4,
        );
      s.oval([0, 0.119, 0.173], [0.035, 0.071, 0.039], 0xc53526, Mat.Leather, 6, 4);
    }
    if (duck) s.oval([0, 0.193, 0.253], [0.077, 0.03, 0.081], amber, Mat.Paint, 8, 4);
    else s.rod([0, 0.201, 0.184], [0, 0.167, 0.335], 0.053, amber, Mat.Paint, 0.006, 5);
  });
  for (let j = 0; j < 2; j++) {
    s.bind(2 + j, () => s.cylinder([0, 0.5, 0], 0.018, 1, amber, Mat.Paint, 5, 0.023));
    s.bind(4 + j, () => {
      for (let i = -1; i <= 1; i++)
        s.rod(
          O,
          [i * 0.043, -0.003, 0.094 - Math.abs(i) * 0.026],
          duck ? 0.02 : 0.014,
          amber,
          Mat.Paint,
          0.011,
          4,
        );
    });
  }
}

/** Each family stops at four patches of spilled seed. Feet cover the actual
 * distance travelled and the neck can dip to the ground during the stops. */
export function feeding(time: number, index: number) {
  const clock = (time + 0.693 * index) / 5.17;
  const cycle = Math.floor(clock);
  const f = clock - cycle;
  const walk = clamp(f / 0.573);
  const a = (cycle + walk * walk * (3 - 2 * walk)) * (PI / 2) + (index * TAU) / 3;
  const peck =
    clamp((f - 0.578) * 12) * clamp((1 - f) * 11) * Math.pow(0.5 + 0.5 * cos(40 * f + 2.2 * index), 3);
  return {
    x: -6.79 + 0.862 * sin(a),
    z: -10.898 + 1.04 * cos(a),
    yaw: Math.atan2(0.862 * cos(a), -1.04 * sin(a)),
    gait: (a / TAU) * 16,
    pace: clamp(walk * (1 - walk) * 6),
    peck,
  };
}

function bones(root: M, step: ReturnType<typeof feeding>, time: number) {
  const { gait, pace, peck } = step;
  const bob = 0.021 * pace * sin(TAU * gait * 2);
  const body = T(0, 0.299 + bob, 0, 0, 0.147 * peck, 0.073 * pace * sin(TAU * gait));
  const neck = T(0, 0.342 + bob, 0.122, 0.291 * sin(time * 2.17), 1.526 * peck + 0.136 * pace);
  const rig = [body, neck];
  for (let i = 0; i < 2; i++) {
    const f = (gait + 0.5 * i) % 1;
    const x = i ? 0.075 : -0.075;
    const y = 0.019 + 0.071 * pace * sin(clamp(f * 2 - 1) * PI);
    const z = 0.361 * pace * (Math.abs(f - 0.5) - 0.25) - 0.022;
    rig[2 + i] = segment([x, y, z], [x, 0.216 + bob, 0]);
    rig[4 + i] = T(x, y, z);
  }
  return rig.map((m) => multiply(root, m));
}

export function marketBirds(stage: Stage, lens: Director, e: Environment, q: Site, seed: number) {
  const duck = q.biome === 5;
  if (!duck && q.biome !== 0 && q.biome !== 1) return;
  const time = e.still ? 0 : e.time;
  for (let i = 0; i < 3; i++) {
    const step = feeding(time, i);
    const p = point(onLand(seed, q, step.x, step.z));
    const d = Math.hypot(lens.eye[0] - p[0], lens.eye[2] - p[2]);
    if (d > 33 || d < 0.744) continue;
    const root = T(...p, step.yaw, 0, 0, i ? 0.659 : 1.129);
    const rig = bones(root, step, time + i);
    stage.draw(
      'village/' + (duck ? 'duck' : 'hen') + (i ? '/young' : ''),
      (s) => bird(s, duck, !!i),
      rig[0],
      0xffffff,
      1,
      'opaque',
      rig,
      Number(!e.low && d < 14),
    );
    contact(stage, p, i ? 0.151 : 0.217, 0.448, i ? 0.183 : 0.303, step.yaw);
  }
}
