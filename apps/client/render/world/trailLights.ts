import { shrineRune } from './shrineRunes';
import { litRoute, alongRoute } from './trailPath';
import { marketSign } from '../../../../packages/content/frontier/villageRoads';
import { stableFlag, ridingGates } from './courserGates';
import type { Point } from '../../../../packages/content/layout';
import type { Holding } from '../../../../packages/content/frontier/estate';
import { terrainSeed, elevation, type Site } from '../../../../packages/content/frontier/land';
import { tales } from '../../../../packages/content/frontier/tales';
import { rite, signpost, wardenAt } from '../../../../packages/content/frontier/trails';
import type { FrontierView } from '../../../../packages/sim/types';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import type { TrailView } from '../core/api';
import { type Sculpt, type V, Mat, T, PI, sin, cos, sides, point, clamp } from '../core/sculpt';
import { halo, mote, lantern, line } from './ambient';

const gold = 0xffce59,
  cream = 0xffefb8,
  timber = 0x87523b,
  blue = 0x266270;
function sign(s: Sculpt) {
  s.rod([0, -0.353, 0], [0, 2.994, 0], 0.124, timber, Mat.Wood, 0.097);
  s.rod([-0.531, 2.796, 0], [0.532, 2.796, 0], 0.094, timber, Mat.Wood);
  for (const d of sides) {
    const y = 1.79 + d * 0.317;
    s.box([0, y, 0], [1.457, 0.494, 0.279], d === 1 ? blue : timber, Mat.Wood, 0.053);
    for (const z of sides) {
      s.tri(
        [d * 0.716, y + 0.304, z * 0.134],
        [d * 0.716, y - 0.304, z * 0.134],
        [d * 1.058, y, z * 0.134],
        d === 1 ? blue : timber,
        Mat.Wood,
      );
      for (let i = 0; i < 2; i++)
        for (const r of sides) {
          const x = d * (0.1 + 0.267 * i);
          s.rod([x, y + r * 0.139, z * 0.15], [x + 0.175 * d, y, z * 0.15], 0.04, cream, Mat.Brass);
        }
    }
  }
  lantern(s, [0.467, 2.555, 0], gold, 0.939);
  s.crystal([0, 3.073, 0], 0.152, 0.482, gold, Mat.Brass);
}
function guidingLight(stage: Stage, lens: Director, at: Point, t: number, height: number) {
  const center: V = [at.x, at.y + height + 0.121 * sin(t * 2.7), at.z];
  stage.draw(
    'roads/wisp',
    (s) => {
      s.crystal([0, 0, 0], 0.109, 0.319, cream, Mat.Light, 6);
      s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop([0, 0, 0], 0.217, 0.019, gold, Mat.Rune, 8));
    },
    T(...center, t * 0.919),
  );
  halo(stage, lens, center, 1.147, gold, 0.748);
  for (let i = 0; i < 4; i++) {
    const a = t * 3.4 + i * 1.571;
    mote(
      stage,
      [center[0] + sin(a) * 0.265, center[1] + 0.33 * cos(a * 1.5), center[2] + cos(a) * 0.265],
      0.034,
      gold,
      0.94,
    );
  }
}
// Pull the first light beside the hero for a blind turn. Let it lead again
// as the player turns to look down the route.
function leadDistance(lens: Director, path: ReturnType<typeof litRoute>, from: Point, step: number) {
  const at = alongRoute(path, Math.min(1.46, step));
  const dx = at.x - from.x,
    dz = at.z - from.z;
  const [x, , z] = lens.forward;
  const facing = (dx * x + dz * z) / Math.max(0.0001, Math.hypot(dx, dz) * Math.hypot(x, z));
  const lead = Math.min(11, step * 0.68);
  return lead + (Math.min(lead, 1.56) - lead) * clamp((0.69 - facing) / 0.39);
}
function guide(
  stage: Stage,
  lens: Director,
  seed: number,
  from: TrailView['origin'],
  to: Point,
  t: number,
  town?: Site,
  home?: Holding,
) {
  const path = litRoute(lens.layout, seed, from, to, town, home);
  const last = path.at(-1)!;
  const distance = last.dist;
  if (last.exit && distance < 7.2) {
    guidingLight(stage, lens, last.at, t, 1.83);
    return;
  }
  if (distance < 3.36) return;
  const step = Math.min(20, distance - 1.6);
  const length = Math.ceil(step * 1.372);
  // A low line disappears behind a rider on a straight road. Draw one travelling
  // crest on the same route, and let it sink into the final post or rune.
  const peak = leadDistance(lens, path, from, step);
  const height = (from.riding != null ? 2.96 : 1.55) * Math.max(0, Math.min(1, (distance - 5) / 8));
  if (height > 0.42) {
    const at = alongRoute(path, peak);
    const floor = elevation(seed, at.x, at.z);
    guidingLight(
      stage,
      lens,
      { x: at.x, z: at.z, y: peak < 2.1 ? Math.max(floor, from.y - 0.1) : floor },
      t,
      0.48 + height,
    );
  }
  for (let i = 0; i < length; i++) {
    const f = (i / length + t * 0.236) % 1;
    const a = t * 2.71 + i * 2.4;
    const d = 0.924 + step * f;
    const at = alongRoute(path, d);
    const x = at.x + cos(a) * 0.117;
    const z = at.z + sin(a) * 0.117;
    const rise = height * Math.max(0, 1 - Math.abs(d - peak) / 4.3) ** 2;
    const pos: V = [x, elevation(seed, x, z) + 0.429 + 0.127 * sin(a) + rise, z];
    const alpha = sin(PI * f);
    mote(stage, pos, 0.068 + f * 0.045, cream, alpha, 1.361);
    if (i % 4 === 0) halo(stage, lens, pos, 0.7, gold, alpha * 0.446);
  }
}
function shrine(stage: Stage, lens: Director, q: Site, w: FrontierView, v: TrailView, t: number) {
  const seed = terrainSeed(w.land);
  const stones = rite(seed, q);
  const lit = v.searched[q.id] > w.now ? stones.length : v.lights?.site === q.id ? v.lights.lit : 0;
  const center: V = [q.x, q.y + 1.316, q.z];
  for (const [i, r] of stones.entries()) {
    const glow = i <= lit;
    stage.draw(
      'roads/rune/' + r.stone + '/' + Number(glow),
      (s) => shrineRune(s, r.stone, glow),
      T(...point(r)),
    );
    if (!glow) continue;
    const pos: V = [r.x, r.y + 1.435, r.z];
    halo(stage, lens, pos, 1.733, r.color, 0.59);
    if (i < lit) {
      line(stage, pos, center, 0.028, r.color, 0.717);
      continue;
    }
    guidingLight(stage, lens, r, t, 2.46);
    if (Math.hypot(v.origin.x - q.x, v.origin.z - q.z) < 12) guide(stage, lens, seed, v.origin, r, t);
  }
  if (lit === stones.length) halo(stage, lens, center, 4.27, 0xaeffff, 0.623);
}
/** Only the local player's earned lights and active village trail are visible. */
export function trailLights(stage: Stage, lens: Director, e: Environment, w: FrontierView, v: TrailView) {
  const seed = terrainSeed(w.land),
    t = e.still ? 0 : e.time;
  const { post, hidden, occupied } = signpost(seed, v.origin, w.holdings);
  if (!v.hideCrossroads && !hidden && Math.hypot(post.x - v.origin.x, post.z - v.origin.z) < 92) {
    // The full sign moves into the protected arrival strip after a claim. Keep both arrows inside it.
    stage.draw('roads/fingerpost', sign, T(...point(post), -0.477, 0, 0, occupied ? 0.441 : 1));
    if (!v.destination && !occupied) guidingLight(stage, lens, post, t, 3.515);
  }
  let nearStone = false;
  for (const q of w.sites) {
    const d = Math.hypot(q.x - v.origin.x, q.z - v.origin.z);
    if (d > 57) continue;
    if (q.kind === 'settlement') {
      stableFlag(stage, lens, seed, q, t);
      stage.draw('roads/fingerpost', sign, T(...point(marketSign(seed, q)), -0.544));
    }
    if (v.circuit) continue;
    if (q.kind === 'settlement' && !v.rewards.includes(tales[q.biome].relic))
      guidingLight(stage, lens, wardenAt(seed, q), t, 2.714);
    if (q.kind === 'ruins') {
      shrine(stage, lens, q, w, v, t);
      if (d < 12 && !(v.searched[q.id] > w.now)) nearStone = true;
    }
  }
  if (
    v.plot &&
    v.destination &&
    Math.hypot(v.origin.x - v.destination.x, v.origin.z - v.destination.z) < 48
  ) {
    const center = v.destination;
    stage.draw(
      'roads/stake',
      (s) => {
        s.cylinder([0, 0.676, 0], 0.066, 1.648, timber, Mat.Wood, 8);
        s.box([0.327, 1.224, 0], [0.659, 0.443, 0.045], blue, Mat.Cloth);
        for (const d of sides)
          s.tri(
            [0.127, 1.224, 0.026 * d],
            [0.348, 1.371, 0.026 * d],
            [0.524, 1.224, 0.026 * d],
            gold,
            Mat.Cloth,
          );
        s.ring([0, 0.08, 0], 1.2, 0.086, gold, Mat.Rune);
      },
      T(...point(center), Math.atan2(v.origin.x - center.x, v.origin.z - center.z)),
    );
    guidingLight(stage, lens, center, t, 2.1);
  }
  if (v.circuit) {
    const target = ridingGates(stage, lens, seed, v.circuit, v.origin, t);
    guide(stage, lens, seed, v.origin, target, t);
    return;
  }
  if (!nearStone && v.destination) {
    const home = v.home ? w.holdings.find((c) => c.id === v.home) : undefined;
    guide(stage, lens, seed, v.origin, v.destination, t, v.village, home);
  }
}
