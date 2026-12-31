import { tales } from '../../../../packages/content/frontier/tales';
import { FacilityId } from '../../../../packages/content/facilities';
import { type Site, elevation } from '../../../../packages/content/frontier/land';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import { type Sculpt, type M, Mat, T, PI, TAU, sin, cos, sides, multiply, at, point } from '../core/sculpt';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import { staffPose } from './people';
import { mountPose, drawMount } from '../actors/riding';
import { contact, halo, mote, lantern, cloud, fire } from './ambient';
import { marketplace } from './fortress';

const wood = 0x77412c,
  gold = 0xeeb252,
  amber = 0xca5029;
const patron = staff[FacilityId.Marketplace];
const trader = {
  ...patron,
  appearance: { ...patron.appearance, dye: '#215956', trim: '#efaf4c', hairColor: '#533427' },
};

function merchant(stage: Stage, root: M, e: Environment, near: boolean) {
  const { matrices } = staffPose(root, trader, e.time, 0.27, e.still);
  stage.draw(
    'roads/trader',
    (s) => staffModel(s, trader, false),
    root,
    0xffffff,
    1,
    'opaque',
    matrices,
    near ? 1 : 0,
  );
}

/** A traveler enters the village from the south. The agent stands on the boardwalk behind the counter. */
export function tradingPost(stage: Stage, q: Site, e: Environment, distance: number) {
  const root = T(...point(q), PI);
  stage.draw(
    'roads/market/' + q.biome,
    (s) => {
      s.box([0, -0.32, -1.47], [4.85, 0.789, 3.456], wood, Mat.DeckX, 0.046);
      marketplace(s, tales[q.biome].hue);
    },
    root,
  );
  if (distance > 46) return;
  merchant(stage, multiply(root, T(0, 0.086, -2.16)), e, distance < 15);
}

function cart(s: Sculpt) {
  s.box([0, 0.824, 0], [1.68, 0.289, 2.88], wood, Mat.DeckZ, 0.057);
  for (const d of sides) {
    s.box([0.787 * d, 1.203, 0], [0.103, 0.54, 2.86], 0xa46434, Mat.Wood, 0.028);
    s.rod([0.52 * d, 0.761, 0.99], [0.496 * d, 1.153, 3.926], 0.044, wood, Mat.Wood);
    for (const z of [-1.24, 0.87]) {
      s.rod([0.782 * d, 0.726, z], [0.782 * d, 2.437, z], 0.05, wood, Mat.Wood);
      s.rod([0, 0.61, z], [1.014 * d, 0.61, z], 0.096, wood, Mat.Wood);
    }
    lantern(s, [0.784 * d, 1.883, 0.88]);
    s.box([0.793 * d, 1.447, 0], [0.129, 0.071, 2.903], gold, Mat.Brass);
    s.box([0.379 * d, 1.315, -0.96], [0.724, 0.697, 0.572], 0x835136, Mat.DeckX, 0.039);
    for (const a of sides)
      s.box([0.379 * d + a * 0.249, 1.316, -0.96], [0.063, 0.704, 0.58], gold, Mat.Brass);
  }
  for (let i = 0; i < 9; i++) {
    const z = -1.52 + i * 0.286;
    s.patch(
      13,
      1,
      (u, v) => [0.937 * cos(u * PI), 2.088 + 0.753 * sin(u * PI), z + v * 0.287],
      i % 3 === 0 ? 0xffce84 : amber,
      Mat.Canvas,
    );
  }
}

function wheel(s: Sculpt) {
  s.group(T(0, 0, 0, 0, 0, PI / 2), () => {
    s.hoop([0, 0, 0], 0.531, 0.069, wood, Mat.Wood, 16);
    s.hoop([0, 0, 0], 0.587, 0.027, gold, Mat.Brass, 16, 5);
    s.cylinder([0, 0, 0], 0.119, 0.211, wood, Mat.Wood, 8);
    for (let i = 0; i < 9; i++)
      s.rod(
        [0, 0, 0],
        [0.508 * sin((i * TAU) / 9), 0, 0.508 * cos((i * TAU) / 9)],
        0.033,
        gold,
        Mat.Brass,
        0.026,
      );
  });
}

function distressPost(s: Sculpt, distress: boolean) {
  const paint = distress ? 0xb42726 : 0x148771;
  s.cylinder([0, 2.38, 0], 0.052, 4.27, wood, Mat.Wood, 8, 0.039);
  s.hoop([0, 4.521, 0], 0.084, 0.019, gold, Mat.Brass, 8);
  s.crystal([0, 4.591, 0], 0.097, 0.297, distress ? 0xff7931 : 0x86fff9);
  const cutover = distress ? 3.7 : 3.98;
  for (let i = 0; i < 5; i++) {
    const t = i * 0.329;
    const point = (x: number, y: number): [number, number, number] => [
      x,
      y - 0.122 * x,
      0.138 * sin(4.37 * x),
    ];
    const bottom = (x: number) => point(x, cutover + (distress && i === 4 ? 0.168 : 0));
    const a = point(t, 4.36),
      b = point(t + 0.329, 4.36);
    s.quad(a, b, bottom(t + 0.329), bottom(t), paint, Mat.Cloth, [0, 0, -1]);
    s.quad(bottom(t), bottom(t + 0.329), b, a, paint, Mat.Cloth, [0, 0, 1]);
  }
  if (distress) {
    for (const d of sides)
      s.rod([0.551, 3.98 + d * 0.169, 0.169], [0.875, 3.933 - d * 0.156, 0.145], 0.037, 0xffdb9c, Mat.Cloth);
  }
}
function spilled(s: Sculpt) {
  s.group(T(0, 0.271, 0, 0.37, 0, 0.195), () => {
    s.box([0, 0, 0], [1.13, 0.599, 0.715], 0x835136, Mat.DeckX, 0.032);
    for (const side of sides) {
      s.box([0.395 * side, 0, 0], [0.104, 0.614, 0.735], gold, Mat.Brass, 0.014);
      s.rod([-0.184, 0.234, 0], [0.238, 0.641, 0.168 * side], 0.047, wood, Mat.Wood, 0.028);
    }
  });
  for (let i = 0; i < 8; i++) {
    const a = i * 2.39;
    s.oval(
      [sin(a) * 0.981, 0.077, cos(a) * 0.834],
      [0.117, 0.102, 0.136],
      i % 3 ? 0xb52919 : 0xe9a63b,
      Mat.Leaf,
      6,
      4,
    );
  }
}
function stopped(
  stage: Stage,
  lens: Director,
  q: Site,
  e: Environment,
  root: M,
  surface: (x: number, z: number) => number,
) {
  const distress = q.signal === 'distress';
  const pole = multiply(root, T(0.851, 0.132, -1.34));
  stage.draw('roads/distress/' + Number(distress), (s) => distressPost(s, distress), pole);
  const lamp = at(pole, [0, 4.614, 0]);
  halo(stage, lens, lamp, 1.53, distress ? 0xff5d35 : 0x63ffe1, 0.66);
  const [x, , z] = at(root, [-2.116, 0, -1.05]);
  const y = surface(x, z);
  const t = e.still ? 0 : e.time;
  if (!distress) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.3 + t * 0.34;
      mote(
        stage,
        [x + 0.41 * sin(a), y + ((i * 0.382 + 0.41 * t) % 1) * 2, z + 0.41 * cos(a)],
        0.047,
        0xffed86,
        0.83,
      );
    }
    return;
  }
  stage.draw('roads/spill', spilled, T(x, y, z, q.yaw));
  fire(stage, lens, [x, y + 0.38, z], t, 1.22, e.low);
  for (let i = 0; i < 12; i++) {
    const f = (t * 0.195 + i / 12) % 1;
    const a = f * 5.87 + t * 0.783;
    const pos: [number, number, number] = [
      x + f * (2.5 + 0.54 * cos(a)),
      y + 1 + f * 10,
      z + f * (1 + 0.479 * sin(a)),
    ];
    cloud(stage, lens, pos, 0.982 + 2.031 * f, 0x44333c, 0.68 * (1 - f));
    mote(stage, [x + 0.546 * sin(a), y + 0.583 + f * 2.664, z + 0.469 * cos(a)], 0.042, 0xffad48, 1 - f);
  }
}

/** World position and facing come from the server. Wheel rotation and footfall are cosmetic. */
export function caravan(
  stage: Stage,
  lens: Director,
  q: Site,
  e: Environment,
  distance: number,
  seed: number,
) {
  const root = T(...point(q), q.yaw);
  stage.draw('roads/cart', cart, root);
  const surface = (x: number, z: number) => elevation(seed, x, z);
  if (q.signal) stopped(stage, lens, q, e, root, surface);
  const pace = q.signal ? 0 : 0.31;
  for (const d of sides)
    for (const z of [-1.24, 0.87]) {
      const p = at(root, [d * 0.937, 0.61, z]);
      p[1] = surface(p[0], p[2]) + 0.61;
      stage.draw('roads/wheel', wheel, T(...p, q.yaw, e.still || q.signal ? 0 : e.time * 2.7));
    }
  const center = at(root, [0, 0, 3.21]);
  center[1] = surface(center[0], center[2]);
  const rig = mountPose(
    T(...center, q.yaw),
    { phase: e.still || q.signal ? 0 : e.time * 0.89, pace, air: 0, time: e.time, still: !!e.still },
    surface,
  );
  drawMount(stage, 0, rig, distance < 21 && !e.low);
  if (distance > 35) return;
  contact(stage, point(q), 1.01, 0.62, 1.42, q.yaw);
  contact(stage, center, 0.56, 0.52, 0.9, q.yaw);
  merchant(
    stage,
    multiply(root, q.signal === 'distress' ? T(0, 0.74, -0.314, 0, 0.321) : T(0, 0.967, 0.67)),
    e,
    distance < 12,
  );
}

function spentCrystal(s: Sculpt) {
  s.cylinder([0, -0.048, 0], 0.52, 0.194, 0x443451, Mat.Stone, 6, 0.388);
  s.group(T(0, 0.39, 0.043, 0, 0.49, -0.13), () => {
    s.crystal([0, 0, 0], 0.357, 1.52, 0x663595, Mat.Stone, 5);
    s.crystal([-0.08, 0.247, -0.124], 0.143, 0.561, 0xa37ac6, Mat.Crystal);
  });
  s.group(T(0.345, 0.144, 0.069, 0, -0.224, -0.971), () => {
    s.crystal([0, 0, 0], 0.182, 0.67, 0x8c719c, Mat.Stone, 5);
  });
  s.crystal([-0.288, 0.091, -0.19], 0.123, 0.421, 0x685878, Mat.Stone);
}

export function riftStorm(
  stage: Stage,
  lens: Director,
  q: Site,
  e: Environment,
  distance: number,
  seed: number,
) {
  if (q.cleared) {
    // The broken ring stays on the terrain, leaving space in its center for each defender's chest.
    for (let i = 0; i < 7; i++) {
      const a = (TAU * (i + 0.33)) / 7;
      const r = 2.57 + 0.26 * cos(i * 11);
      const x = q.x + r * sin(a),
        z = q.z + r * cos(a);
      const y = elevation(seed, x, z);
      const size = 0.68 + 0.253 * cos(i * 13.8);
      stage.draw('roads/sealed', spentCrystal, T(x, y, z, a, 0, 0, size));
    }
    return;
  }
  const t = e.still ? 0 : e.time;
  const root = T(q.x, q.y + 3 + 0.143 * sin(t), q.z, t * 0.51);
  stage.draw(
    'roads/storm',
    (s) => {
      s.crystal([0, 0, 0], 0.937, 4.677, 0x9141e3, Mat.Crystal);
      for (const d of sides) {
        s.group(T(0, 0, 0, 0, 0.785, d * 0.615), () => {
          s.hoop([0, 0, 0], 2.543, 0.059, 0xfd8ee6, Mat.Rune);
          for (let j = 0; j < 7; j++)
            s.crystal(
              [2.5 * sin((TAU * j) / 7), 0, 2.5 * cos((TAU * j) / 7)],
              0.11,
              0.6,
              0xc799ff,
              Mat.Crystal,
            );
        });
      }
    },
    root,
  );
  halo(stage, lens, at(root, [0, 0, 0]), 9, 0xc03afd, 0.68);
  if (distance > 48) return;
  stage.light(at(root, [0, -1, 0]), 0xd696f5, 8, 2);
  for (let i = 0; i < (e.low ? 6 : 23); i++) {
    const f = (t * 0.431 + i * 0.389) % 1;
    const a = t * 3.1 + i * 2.399;
    const r = 4.37 - 3.68 * f;
    mote(stage, [q.x + r * sin(a), q.y + 0.13 + 4.38 * f, q.z + r * cos(a)], 0.064, 0xffafff, sin(PI * f), 2);
  }
}
