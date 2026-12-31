import type { Point, Solid } from '../layout';
import { type Site } from './land';
import { onLand } from './trails';

const district = ['windmill', 'bower', 'lighthouse', 'kiln', 'spire', 'watermill'] as const;
type Form =
  | (typeof district)[number]
  | 'hall'
  | 'cottage'
  | 'market'
  | 'stable'
  | 'board'
  | 'garden'
  | 'tent'
  | 'tower'
  | 'wall'
  | 'column'
  | 'totem';

/** One fixed part of a landmark. Width and depth describe the world-space walk blocker. */
export interface LandmarkPart extends Point {
  form: Form;
  w: number;
  d: number;
  h: number;
  yaw: number;
}

type Corner = readonly [number, number];
type Ward = {
  centre: Corner;
  hall: Corner;
  stable: Corner;
  cottages: Corner[];
  garden?: Corner;
  second?: Corner;
};

// Keep a street at z=-2 for travelers arriving from either end of the district trail.
// The approach to the trading post and notice board stays open in every settlement.
const streets: Ward[] = [
  {
    centre: [-11, 9],
    hall: [9.4, 10],
    stable: [13, -9.8],
    cottages: [
      [-1, 15],
      [-16, -7],
    ],
    garden: [-10.64, -13.6],
  },
  {
    centre: [0, 12.5],
    hall: [-12, 7],
    stable: [13, 11.8],
    cottages: [
      [10, 3.8],
      [14, -8],
    ],
    garden: [-14.9, -8.7],
  },
  {
    centre: [11, -9],
    hall: [-3, 13],
    stable: [-15.5, -9],
    cottages: [
      [-14, 6],
      [9, 9.1],
      [16, 5.75],
    ],
  },
  {
    centre: [8, 5.3],
    hall: [-12.7, 7.8],
    stable: [3, 14.61],
    cottages: [[14.2, -8]],
    second: [-15.4, -9.41],
  },
  {
    centre: [0, 10.9],
    hall: [-14, 4.99],
    stable: [15, -8],
    cottages: [
      [-11.46, 14],
      [12, 13],
    ],
    second: [10, 4.6],
  },
  {
    centre: [-9, 6.627],
    hall: [14, -9],
    stable: [-14, 14.52],
    cottages: [
      [10, 5.5],
      [1.3, 15],
    ],
    garden: [-15.4, -7.77],
  },
];

/** The local mount is tied to the end of its own stable, facing out towards the street. */
export function tether(seed: number, q: Site) {
  const [x, z] = streets[q.biome].stable;
  return { ...onLand(seed, q, x - Math.sign(x) * 4.771, z), yaw: x > 0 ? -1.833 : 1.833 };
}

/** Occupied streets, encampments, ruined keeps and shrines use one physical layout across peers.
 * The main streets, shrine rings and the entrances to the courtyards are always kept walkable. */
export function buildings(seed: number, q: Site) {
  const list: LandmarkPart[] = [];
  const add = (form: Form, x: number, z: number, w: number, d: number, h: number, yaw = 0) =>
    list.push({ ...onLand(seed, q, x, z), form, w, d, h, yaw });
  const quarter = Math.PI / 2;
  switch (q.kind) {
    case 'settlement': {
      const plan = streets[q.biome];
      add('market', 0, 1.43, 4.54, 2.96, 2.67, Math.PI);
      add('board', -8.6, -5.24, 2.26, 0.39, 2.39);
      const name = district[q.biome];
      const height = [11.63, 3.18, 11.47, 9.47, 9.07, 5.41][q.biome];
      add(name, ...plan.centre, 6.12, 6.12, height);
      if (plan.second) add(name, ...plan.second, 6.12, 6.12, height);
      add('hall', ...plan.hall, 8.34, 7.37, 7.41);
      for (const [x, z] of plan.cottages)
        add('cottage', x, z, 5.63, 5.62, 5.29, Math.abs(x) > Math.abs(z) ? Math.sign(x) * quarter : 0);
      add('stable', ...plan.stable, 6.34, 4.48, 3.8, quarter);
      if (plan.garden) add('garden', ...plan.garden, 5.1, 3.59, 1.16);
      break;
    }
    case 'camp':
      for (const side of [-1, 1]) add('tent', side * 5.61, 4.96, 4.08, 3.4, 2.74);
      add('totem', -3.74, -3.5, 0.57, 0.57, 4.41);
      break;
    case 'fort':
      for (const side of [-1, 1]) {
        add('tower', side * 8.46, 7, 4.89, 4.89, side < 0 ? 8.23 : 5.74);
        add('wall', side * 8.89, 0.63, 1.08, 6.48, 3.9, quarter);
        add('wall', side * 5.96, -6.82, 5.25, 1.08, 2.609);
      }
      add('wall', 0, 8.2, 9.139, 1.08, 4.71);
      add('totem', 3.3, -6.65, 0.53, 0.53, 5.21);
      break;
    case 'boss':
    case 'ruins': {
      // Leave space behind each rune for the shoulder camera, even at the edge of a step.
      const width = q.kind === 'boss' ? 8 : 8.4;
      for (let i = 0; i < 8; i++) {
        if (i === 4 || i === 2 || i === 6) continue;
        const a = (i * Math.PI) / 4;
        add(
          'column',
          width * Math.sin(a),
          width * Math.cos(a),
          1.376,
          1.376,
          i === 0 ? 6.26 : i % 3 === 0 ? 2.12 : 4.71,
          a,
        );
      }
      break;
    }
  }
  return list;
}

/** Ignore moving sites, buried caches and transparent effects when projecting the town collision. */
export function hasBuildings(q: Site) {
  return (
    q.kind === 'settlement' ||
    q.kind === 'camp' ||
    q.kind === 'fort' ||
    q.kind === 'boss' ||
    q.kind === 'ruins'
  );
}

/** The Reedhaven wheel and the two ends of its millrace project beyond the house frontage. */
export const millRace = { w: 8.24, d: 2.28, z: -3.92, axle: 3.17, scale: 0.94, water: 0.654 } as const;

/** Sink the base across a sloping approach so neither a crouching hero nor a missile slips under it. */
export function landmarkSolids(seed: number, q: Site): Solid[] {
  const parts = buildings(seed, q);
  const solids = parts.map<Solid>(({ x, y, z, w, d, h }) => ({
    kind: 'wall',
    x,
    y: y - 1.6,
    z,
    w,
    d,
    h: h + 1.6,
  }));
  for (const p of parts) {
    if (p.form !== 'watermill') continue;
    const z = p.z + millRace.z;
    const sides = (millRace.w - p.w) / 2;
    const wall = (x: number, w: number, h: number) =>
      solids.push({ kind: 'wall', x, y: p.y - 0.2, z, w, d: millRace.d, h: h + 0.2 });
    wall(p.x, p.w, millRace.axle + 3.12 * millRace.scale);
    wall(p.x - (p.w + sides) / 2, sides, 1.1);
    wall(p.x + (p.w + sides) / 2, sides, 2.14);
  }
  return solids;
}
