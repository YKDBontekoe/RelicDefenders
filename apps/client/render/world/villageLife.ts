import { FacilityId } from '../../../../packages/content/facilities';
import type { Site } from '../../../../packages/content/frontier/land';
import { onLand } from '../../../../packages/content/frontier/trails';
import { tales } from '../../../../packages/content/frontier/tales';
import type { LandmarkPart } from '../../../../packages/content/frontier/locations';
import { mountPose, drawMount } from '../actors/riding';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import { type Sculpt, T, Mat, PI, TAU, sin, cos, clamp, sides, point, at } from '../core/sculpt';
import { contact, cloud } from './ambient';
import { handwork } from './instruments';
import { staffPose, walkStaff } from './people';
import { chimney, stallFloor } from './villageHouses';

const traders = [
  FacilityId.Marketplace,
  FacilityId.PetSanctuary,
  FacilityId.DefenseWorkshop,
  FacilityId.Blacksmith,
  FacilityId.Vault,
  FacilityId.Armory,
].map((id, i) => {
  const model = staff[id];
  return {
    ...model,
    appearance: {
      ...model.appearance,
      dye: '#' + tales[i].hue.toString(16).padStart(6, '0'),
      trim: '#f4c377',
      hairColor: ['#763622', '#3c2636', '#e6ce9a', '#5a2c20', '#bc6c4a', '#a35332'][i],
    },
  };
});

function basket(s: Sculpt, biome: number) {
  s.box([0, -0.052, 0], [0.547, 0.158, 0.38], 0x8c4c26, Mat.DeckX, 0.024);
  for (const z of sides) s.box([0, 0.056, 0.178 * z], [0.554, 0.089, 0.043], 0xde9b57, Mat.Wood, 0.014);
  for (const x of sides) s.box([x * 0.259, 0, 0], [0.048, 0.211, 0.381], 0xab6438, Mat.Wood, 0.013);
  const c = [0xe04829, 0x9567d4, 0x6bbbe4, 0xe55c27, 0xd4a23a, 0x309494][biome];
  for (let i = 0; i < 6; i++) {
    const x = ((i % 3) - 1) * 0.152,
      z = i < 3 ? -0.07 : 0.071;
    if (biome === 2 || biome === 3) {
      s.crystal([x, 0.096, z], 0.081, 0.277 + 0.039 * cos(i * 27), c, Mat.Crystal);
    } else {
      s.oval([x, 0.092, z], [0.078, 0.079, 0.071], i % 3 ? c : 0xedba49, Mat.Paint, 7, 5);
      if (s.detail) s.rod([x, 0.144, z], [x + 0.053, 0.184, z], 0.022, 0x88af50, Mat.Leaf, 0.007, 4);
    }
  }
}

function smooth(value: number) {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
}

/** Deliveries keep to the verge and turn at the ends of the street, leaving the stalls accessible. */
export function delivery(time: number, biome: number) {
  const cycle = (time + 7.125 + biome * 3.47) % 52;
  const dir = cycle < 26 ? 1 : -1;
  const t = cycle % 26;
  const walk = clamp(t / 22);
  const amount = smooth(t / 0.55) * smooth((22 - t) / 0.55);
  const turn = smooth((t - 23.55) / 1.86);
  const dist = walk * 34;
  return {
    x: dir * (dist - 17),
    z: -3.223,
    yaw: dir * PI * (0.5 - turn),
    amount,
    phase: (dist * TAU) / 1.211,
  };
}

export function porters(stage: Stage, lens: Director, e: Environment, q: Site, seed: number) {
  const id = q.biome;
  const t = e.still ? 0 : e.time;
  const step = delivery(t, id);
  const p = onLand(seed, q, step.x, step.z);
  const distance = Math.hypot(p.x - lens.eye[0], p.z - lens.eye[2]);
  if (distance > 46 || distance < 1.38 || (distance < 9 && lens.obscuresHero([p.x, p.y + 1, p.z], 0.66)))
    return;
  const tempo = e.still ? 0 : step.amount;
  const up = 0.027 * tempo * sin(step.phase * 2);
  const root = T(p.x, p.y + up, p.z, step.yaw, 0, 0, 0.96, 0.932, 0.96);
  const crate = T(0, 1.139 + 0.32 * up, 0.448, 0, -0.04, 0.024 * sin(step.phase) * tempo);
  const actor = traders[id];
  const { matrices } = staffPose(root, actor, t, 0, e.still, undefined, crate);
  if (tempo > 0) walkStaff(matrices, root, step.phase, tempo);
  stage.draw(
    'village/delivery/' + id,
    (s) => {
      staffModel(s, actor, false);
      s.bind(handwork.main, () => basket(s, id));
    },
    root,
    0xffffff,
    1,
    'opaque',
    matrices,
    Number(distance < 18),
  );
  contact(stage, point(p), 0.429, 0.48, 0.349, step.yaw);
}

const groom = {
  ...staff[FacilityId.PetSanctuary],
  appearance: {
    ...staff[FacilityId.PetSanctuary].appearance,
    hair: 5,
    dye: '#874628',
    hairColor: '#4b3023',
    face: 4,
  },
};

/** The second horse stands inside the stall facing the hay rack. Its handler holds a
 * basket over the raised floor. The tied mount outside stands on the terrain. */
export function stableHands(stage: Stage, p: LandmarkPart, e: Environment, close: boolean) {
  const floor = p.y + stallFloor;
  const root = T(p.x, floor, p.z, p.yaw);
  const horse = at(root, [-0.704, 0, -0.927]);
  const t = e.still ? 0 : e.time + 0.934;
  const pose = mountPose(
    T(...horse, p.yaw + 0.246, 0, 0, 0.887),
    { phase: 0, pace: 0, air: 0, still: !!e.still, time: t },
    () => floor,
  );
  drawMount(stage, 0, pose, close && !e.low);
  contact(stage, horse, 0.461, 0.543, 1.034, p.yaw);
  const foot = at(root, [0.648, 0, -0.036]);
  const body = T(...foot, p.yaw - PI * 0.476, 0, 0, groom.width, groom.height, groom.depth);
  const crate = T(0, 1.168 + 0.164 * sin(t * 1.331), 0.445, 0, 0.065 * cos(t * 1.331));
  const { matrices } = staffPose(body, groom, t, 0, e.still, undefined, crate);
  stage.draw(
    'village/groom',
    (s) => {
      staffModel(s, groom, false);
      s.bind(handwork.main, () => basket(s, 0));
    },
    body,
    0xffffff,
    1,
    'opaque',
    matrices,
    Number(close),
  );
  contact(stage, foot, 0.431, 0.462, 0.291, p.yaw);
}

/** Follow each house's rotation, including cottages on the east-west road. */
export function chimneySmoke(stage: Stage, lens: Director, e: Environment, p: LandmarkPart) {
  const [x, y, z] = at(T(...point(p), p.yaw), chimney(p.form === 'hall'));
  const count = e.low ? 4 : 7;
  const phase = 0.531 + 0.373 * sin(x * 1.13 + z);
  const t = e.still ? 0 : e.time;
  for (let i = 0; i < count; i++) {
    const f = (phase + i / count + t * 0.203) % 1;
    const drift = f * f * (1.291 + 0.321 * cos(t + z));
    const value = (1 - f) * 0.421;
    cloud(
      stage,
      lens,
      [x + drift, y + 0.034 + f * 3.716, z + f * 0.21 * sin(t + i)],
      0.248 + 0.847 * f,
      0xe9e0ca,
      value,
    );
  }
}
