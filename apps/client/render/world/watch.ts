import { signalFire } from '../core/scouting';
import { elevation } from '../../../../packages/content/frontier/land';
import type { Holding } from '../../../../packages/content/frontier/estate';
import type { Stage, Environment } from '../core/pipeline';
import type { Director } from '../core/camera';
import { T, type Sculpt, Mat, sin, cos, type V } from '../core/sculpt';
import type { Snapshot } from '../../../../packages/sim/types';
import { fire, halo, cloud, mote } from './ambient';

const bronze = 0xad5831,
  gold = 0xfec25a,
  slate = 0x304060;
function horn(s: Sculpt) {
  s.lathe(
    [0, 0, 0],
    [
      [0, 0.29],
      [0.08, 0.29],
      [0.19, 0.18],
      [0.81, 0.11],
      [0.87, 0.18],
      [0.93, 0.16],
    ],
    slate,
    Mat.Stone,
    8,
  );
  for (const y of [0.15, 0.8]) s.cylinder([0, y, 0], 0.198, 0.055, gold, Mat.Brass, 8);
  s.rod([-0.48, 1.31, 0], [-0.37, 1.29, 0], 0.058, gold, Mat.Brass, 0.037);
  s.rod([-0.37, 1.29, 0], [-0.23, 1.12, 0], 0.045, bronze, Mat.Brass, 0.08);
  s.rod([-0.23, 1.12, 0], [0.04, 1.05, 0], 0.08, 0xffdb91, Mat.Brass, 0.114);
  s.rod([0.04, 1.05, 0], [0.28, 1.113, 0], 0.115, bronze, Mat.Brass, 0.154);
  s.rod([0.28, 1.113, 0], [0.49, 1.265, 0], 0.16, gold, Mat.Brass, 0.26, 12);
  s.rod([0.49, 1.265, 0], [0.545, 1.309, 0], 0.275, gold, Mat.Brass, 0.28, 12);
  s.rod([0.54, 1.305, 0], [0.55, 1.314, 0], 0.241, 0x431f25, Mat.Metal, 0.236, 12);
  if (s.detail)
    for (const d of [-1, 1]) {
      s.rod([d * 0.21, 0.84, 0], [d * 0.224, 1.08, 0], 0.041, gold, Mat.Brass);
      s.rod([0, 0.97, 0.07], [d * 0.23, 0.66, 0.07], 0.082, 0xad263a, Mat.Cloth, 0.018);
    }
}
function beacon(s: Sculpt) {
  for (const i of [-1, 1]) {
    s.rod([i * 0.64, 0, 0], [-i * 0.32, 1.95, 0], 0.14, bronze, Mat.Wood);
    s.rod([0, 0, i * 0.66], [0, 1.95, -i * 0.34], 0.14, bronze, Mat.Wood);
  }
  s.lathe(
    [0, 1.79, 0],
    [
      [0, 0.46],
      [0.36, 0.91],
      [0.52, 0.92],
      [0.54, 0.74],
      [0.21, 0.43],
    ],
    slate,
    Mat.Metal,
    8,
  );
  s.cylinder([0, 2.14, 0], 0.94, 0.09, bronze, Mat.Brass, 8);
}
/** The horn marks the owner's point of commitment. Distant fires follow the actual scouting bearings. */
export function watch(
  stage: Stage,
  lens: Director,
  e: Environment,
  c: Holding,
  seed: number,
  directions?: number[],
) {
  if (Math.hypot(lens.eye[0] - c.x, lens.eye[2] - c.z) < 35) {
    stage.draw('outskirts/horn', horn, T(c.x + 1.116, c.y, c.z - 0.78, 0.73));
    if (directions) halo(stage, lens, [c.x + 1.1, c.y + 1.12, c.z - 0.94], 0.91, gold, 0.42);
  }
  if (!directions) return;
  for (const i of directions) {
    const { x, z, phi } = signalFire(c, i);
    const y = elevation(seed, x, z);
    stage.draw('outskirts/beacon', beacon, T(x, y - 0.07, z, phi));
    const flare: V = [x, y + 2.28, z];
    fire(stage, lens, flare, e.time + i, 2.55, e.low);
    halo(stage, lens, [x, y + 3.46, z], 5.4, 0xff4312, 0.56);
  }
}

/** A short column of red sparks identifies the last defenders' targets above nearby walls.
 * Resolve only IDs present in this viewer's field, even when two sieges overlap. */
export function rallyFlares(stage: Stage, lens: Director, e: Environment, s: Snapshot, me: string) {
  const battle = s.frontier?.assaults.find((b) => b.lastFoes && b.participants.some((d) => d.id === me));
  if (!battle?.lastFoes) return;
  for (const { id } of battle.lastFoes) {
    const q = s.enemies.find((v) => v.id === id && !v.hidden && v.hp > 0);
    if (!q) continue;
    const far = Math.min(1, (Math.hypot(lens.eye[0] - q.x, lens.eye[2] - q.z) - 7) / 14);
    if (far <= 0) continue;
    const t = e.still ? 0 : e.time;
    const flame: V = [q.x, q.y + 3.46, q.z];
    halo(stage, lens, flame, 1.88, 0xff361b, far * 0.56);
    for (let i = 0; i < 6; i++) {
      const u = (t * 0.334 + i / 6) % 1;
      const life = Math.sin(Math.PI * u);
      const p: V = [q.x + u * u * 1.41, q.y + 3.14 + u * 10.56, q.z + 0.42 * u];
      cloud(stage, lens, p, 0.26 + u * 0.88, 0xfe421b, far * life * 0.36);
      mote(
        stage,
        [p[0] + sin(i * 4.68) * 0.22, p[1], p[2] + cos(i * 4.68) * 0.22],
        0.101,
        0xffb03f,
        far * life,
        2.95,
      );
    }
  }
}
