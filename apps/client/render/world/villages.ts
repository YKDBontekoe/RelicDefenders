import { FacilityId } from '../../../../packages/content/facilities';
import { type Site } from '../../../../packages/content/frontier/land';
import { buildings, tether, type LandmarkPart } from '../../../../packages/content/frontier/locations';
import { tales } from '../../../../packages/content/frontier/tales';
import { onLand, wardenAt } from '../../../../packages/content/frontier/trails';
import { elevation } from '../../../../packages/content/frontier/land';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import { type Sculpt, type V, Mat, T, PI, sin, cos, sides, point } from '../core/sculpt';
import { staff } from '../actors/portraits';
import { staffModel } from '../actors/uniforms';
import { mountPose, drawMount } from '../actors/riding';
import { staffPose } from './people';
import { contact, halo, mote, lantern, fire } from './ambient';
import { windmill, armillary } from './machinery';
import { runningMill } from './millrace';
import type { Region } from './regions';
import { tradingPost } from './marketRoad';
import { houseModel } from './villageHouses';
import { marketLane } from '../../../../packages/content/frontier/geography';
import { chimneySmoke, porters, stableHands } from './villageLife';
import { marketDay } from './villageMarket';
import { marketBirds } from './villageFlock';
import { heirloom } from './heirlooms';
import { keepsakePose, keepsakeGlow } from './keepsakeMotion';

const wardens = [
  FacilityId.PetSanctuary,
  FacilityId.TrophyHall,
  FacilityId.Armory,
  FacilityId.Blacksmith,
  FacilityId.ArcaneLibrary,
  FacilityId.RuneLaboratory,
].map((id, i) => {
  const actor = staff[id];
  return {
    ...actor,
    appearance: {
      ...actor.appearance,
      dye: '#' + tales[i].hue.toString(16).padStart(6, '0'),
      trim: '#f9ca75',
      hairColor: ['#884129', '#935638', '#f3d9ba', '#563331', '#4a3043', '#e1b5b4'][i],
    },
  };
});
const saffron = 0xffc364,
  cream = 0xffecb2,
  oak = 0x875332;
function bunting(s: Sculpt, c: number) {
  for (const d of sides) {
    s.rod([d * 4.86, -1.37, 0], [d * 4.86, 5.291, 0], 0.088, oak, Mat.Wood, 0.067);
    s.rod([d * 4.86, 4.421, 0], [d * 4.32, 4.421, 0], 0.067, oak, Mat.Wood);
    s.rod([d * 4.32, 4.41, 0], [d * 4.32, 3.951, 0], 0.019, oak, Mat.Brass);
    lantern(s, [d * 4.32, 3.778, 0], saffron, 1.31);
    s.crystal([d * 4.86, 5.407, 0], 0.142, 0.32, saffron, Mat.Brass);
  }
  const top = (x: number): V => [x, 4.044 + x * x * 0.046, 0];
  for (let i = 0; i < 15; i++) {
    const x = (i - 7) * 0.646;
    s.rod(top(x - 0.323), top(x + 0.323), 0.023, oak, Mat.Wood);
    s.tri(
      top(x - 0.273),
      top(x + 0.273),
      [x, top(x)[1] - 0.647, 0.109],
      i % 3 === 0 ? 0xd24d38 : i % 3 === 1 ? cream : c,
      Mat.Banner,
      [0, 0, -1],
    );
  }
}
function mechanism(stage: Stage, lens: Director, e: Environment, p: LandmarkPart, c: number, far: boolean) {
  const { x, y, z } = p,
    t = e.still ? 0 : e.time;
  switch (p.form) {
    case 'windmill':
      stage.draw(
        'village/sails',
        (s) => windmill(s, 0xffe6b2),
        T(x, y + 7.748, z - 3.59, PI, 0, t * 0.407 + 0.837, 1.698),
      );
      break;
    case 'watermill':
      runningMill(stage, p, t, far);
      break;
    case 'spire':
      stage.draw(
        'village/astrolabe',
        (s) => armillary(s, !!s.detail),
        T(x, y + 11.646, z, t * 0.437, 0, 0, 0.906),
      );
      halo(stage, lens, [x, y + 11.636, z], 4.22, 0xe29aff, 0.58);
      break;
    case 'kiln':
      fire(stage, lens, [x, y + 9.357, z], t, 1.728, e.low);
      break;
    case 'lighthouse':
      halo(stage, lens, [x, y + 7.506, z - 2.739], 5.437, 0xacebff, 0.663);
      if (!far) stage.light([x, y + 7.164, z - 2.978], 0x83dcff, 8, 2.1);
      break;
    case 'bower':
      for (let i = 0; i < 12; i++) {
        const a = t * 0.22 + i * 1.933;
        mote(
          stage,
          [x + 3.79 * sin(a), y + 3 + i * 0.713 + 0.39 * cos(a * 3), z + 3.71 * cos(a)],
          0.116,
          c,
          0.894,
          1.716,
        );
      }
      break;
  }
}
function residents(stage: Stage, q: Site, e: Environment, seed: number, distance: number) {
  const at = wardenAt(seed, q),
    actor = wardens[q.biome];
  const root = T(...point(at), PI - 0.374);
  const { matrices } = staffPose(root, actor, e.time, 0.76, e.still);
  stage.draw(
    'roads/warden/' + q.biome,
    (s) => staffModel(s, actor, false),
    root,
    0xffffff,
    1,
    'opaque',
    matrices,
    Number(distance < 22),
  );
  contact(stage, point(at), 0.553, 0.57, 0.316);
  const location = tether(seed, q);
  const surface = (x: number, z: number) => elevation(seed, x, z);
  const rig = mountPose(
    T(...point(location), location.yaw),
    { phase: 0, pace: 0, air: 0, time: e.time, still: !!e.still },
    surface,
  );
  drawMount(stage, [0, 0, 1, 2, 2, 1][q.biome], rig, !e.low && distance < 19);
  contact(stage, point(location), 0.492, 0.47, 1.13, location.yaw);
}

function keepsake(stage: Stage, lens: Director, q: Site, e: Environment, seed: number, earned: boolean) {
  const prize = onLand(seed, q, -5.22, -5.213);
  const size = 0.608;
  const t = tales[q.biome];
  const root = T(prize.x, prize.y + 0.353 * size, prize.z, PI, 0, 0, size);
  stage.draw(
    'village/pedestal',
    (s) => s.cylinder([0, 0.034, 0], 1.53, 0.633, oak, Mat.DeckX, 10),
    T(...point(prize), 0, 0, 0, size),
  );
  const motion = earned && !e.still ? keepsakePose(t.relic, root, e.time) : undefined;
  stage.draw(
    'village/keepsake/' + q.biome + (earned ? '/earned' : ''),
    (s) => heirloom(s, t.relic, t.hue, earned),
    root,
    0xffffff,
    1,
    'opaque',
    motion,
  );
  if (!earned) return;
  keepsakeGlow(stage, lens, e, t.relic, root, size);
  if (t.relic === 'phoenix')
    fire(stage, lens, [prize.x, prize.y + 1.116, prize.z], e.still ? 0 : e.time, size, e.low);
}

/** The village's trade, public notice board and regional keepsake flank the main street. */
export function village(
  stage: Stage,
  lens: Director,
  e: Environment,
  q: Site,
  r: Region,
  seed: number,
  distance: number,
  earned = false,
) {
  const c = tales[q.biome].hue;
  tradingPost(stage, q, e, distance);
  if (distance < 68) marketDay(stage, lens, e, q, seed);
  for (const p of buildings(seed, q)) {
    if (p.form === 'market') continue;
    const d = Math.hypot(lens.eye[0] - p.x, lens.eye[2] - p.z);
    const key = 'village/' + q.biome + '/' + p.form;
    stage.draw(
      key,
      (s) => houseModel(s, p, r, c, q.biome),
      T(...point(p), p.yaw),
      0xffffff,
      1,
      'opaque',
      undefined,
      Number(d < 38),
    );
    mechanism(stage, lens, e, p, c, d > 38);
    if (p.form === 'stable' && d < 43) stableHands(stage, p, e, d < 15);
    if (d < 69 && (p.form === 'hall' || p.form === 'cottage' || p.form === 'watermill'))
      chimneySmoke(stage, lens, e, p);
  }
  for (const dz of q.biome === 0 ? [-12.64, 6] : q.biome === 5 ? [-10] : []) {
    const edge = onLand(seed, q, 0, dz);
    stage.draw('village/bunting/' + q.biome, (s) => bunting(s, c), T(...point(edge)));
  }
  const entry = onLand(seed, q, marketLane(q.biome, 27.5), 27.5);
  stage.draw('village/bunting/' + q.biome, (s) => bunting(s, c), T(...point(entry)));
  if (distance < 51) {
    residents(stage, q, e, seed, distance);
    keepsake(stage, lens, q, e, seed, earned);
    porters(stage, lens, e, q, seed);
    marketBirds(stage, lens, e, q, seed);
  }
}
