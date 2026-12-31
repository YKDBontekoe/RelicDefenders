import type { Point } from '../../../../packages/content/layout';
import type { FrontierView } from '../../../../packages/sim/types';
import { terrainSeed, biomes, field, type Site } from '../../../../packages/content/frontier/land';
import type { TrailView } from '../core/api';
import { treasure } from './moonmoths';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import { Mat, T, type Sculpt, point, TAU, sin, cos } from '../core/sculpt';
import { regionStyle, type Region } from './regions';
import { chest, pedestal } from './shrines';
import { bonfire, halo } from './ambient';
import { caravan, riftStorm } from './marketRoad';
import { buildings } from '../../../../packages/content/frontier/locations';
import { tales } from '../../../../packages/content/frontier/tales';
import { village } from './villages';
import { oldRoadPiece, altar } from './oldRoads';

function landmark(s: Sculpt, q: Site, r: Region) {
  switch (q.kind) {
    case 'stone':
      pedestal(s);
      s.crystal([0, 2, 0], 0.72, 3.3, 0x78edff);
      break;
    case 'boss':
    case 'ruins':
      altar(s, r, q.kind === 'boss', q.cleared);
      break;
  }
}

/** Fixed landscape features and world activities share the same landmark positions and materials. */
export function drawLandmarks(
  stage: Stage,
  camera: Director,
  world: FrontierView,
  e: Environment,
  way?: TrailView,
) {
  const seed = terrainSeed(world.land);
  for (const q of world.sites) {
    const dist = Math.hypot(camera.eye[0] - q.x, camera.eye[2] - q.z);
    if (dist > field.view) continue;
    const r = regionStyle(biomes[q.biome].region);
    if (q.kind === 'hollow' || q.kind === 'treasure') {
      treasure(stage, camera, e, q, seed, world.now, way);
      continue;
    }
    if (q.kind === 'caravan') {
      caravan(stage, camera, q, e, dist, seed);
      continue;
    }
    if (q.kind === 'rift') {
      riftStorm(stage, camera, q, e, dist, seed);
      continue;
    }
    if (q.kind === 'settlement') {
      village(stage, camera, e, q, r, seed, dist, way?.rewards.includes(tales[q.biome].relic));
      continue;
    }
    for (const p of buildings(seed, q)) {
      stage.draw(
        'roads/' + q.biome + '/' + p.form + '/' + p.w + '/' + p.h,
        (s) => oldRoadPiece(s, p, r),
        T(...point(p), p.yaw),
      );
    }
    if (q.kind !== 'camp' && q.kind !== 'fort')
      stage.draw(
        'landmark/' + q.kind + '/' + q.biome + (q.cleared ? '/quiet' : ''),
        (s) => landmark(s, q, r),
        T(...point(q)),
      );
    if (dist > 62) continue;
    if (q.kind === 'camp' || q.kind === 'fort') {
      if (q.cleared) stage.draw('roads/cinders', cinders, T(...point(q)));
      else bonfire(stage, camera, point(q), e.time, e.low);
    } else if (!q.cleared) {
      const c = 0x7bf7ed;
      const p = point(q);
      p[1] += q.kind === 'stone' ? 2 : 1.04;
      halo(stage, camera, p, 2.2, c, 0.57);
      if (dist < 15) stage.light(p, c, 4, 0.87);
    }
  }
}

function cinders(s: Sculpt) {
  // Leave the golden claim beam and the chest itself clear.
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    s.group(T(1.165 * sin(a), 0.056, 1.165 * cos(a), a, 0.116 * cos(3 * i)), () => {
      s.box([0, 0, 0], [0.475, 0.167, 0.187], 0x43383b, Mat.Wood, 0.047);
      s.box([0.16, 0.093, 0], [0.066, 0.022, 0.048], 0xd35a21, Mat.Rune);
    });
  }
}

/** Only the local combatant's unclaimed, server-awarded caches receive a golden beacon. */
export function drawCaches(stage: Stage, lens: Director, e: Environment, points: Point[]) {
  for (const q of points) {
    const dist = Math.hypot(lens.eye[0] - q.x, lens.eye[2] - q.z);
    if (dist > field.view) continue;
    const c = 0xffce65;
    stage.draw(
      'roads/prize',
      (s) => {
        chest(s, 0x603453, c, 0xffa524, -0.48);
        s.ring([0, 0.086, 0], 0.913, 0.944, c, Mat.Rune);
        s.cylinder([0, 2.1, 0], 0.032, 4.2, c, Mat.Light, 6, 0.007);
      },
      T(...point(q)),
    );
    halo(stage, lens, [q.x, q.y + 1.12, q.z], 3.7, c, 0.61);
    if (!e.low && dist < 17) stage.light([q.x, q.y + 1, q.z], c, 4, 1.27);
  }
}
