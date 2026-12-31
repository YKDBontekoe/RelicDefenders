import type { Point } from '../layout';
import type { Estate } from './estate';
import type { Site } from './land';
import { onLand } from './trails';

/** Run times are in authoritative ticks. The same six courses repeat in distant districts.
 * A first clear pays once per biome. Faster laps replace the record without minting gold. */
export const circuitRules = {
  reach: 3.2,
  gate: 2.48,
  clearance: 3.6,
  gold: 18,
  startWindow: 45,
  finishWindow: 90,
  seconds: 60,
  mount: 3,
} as const;

type Corner = readonly [number, number];
interface Route {
  name: string;
  post: Corner;
  turns: readonly Corner[];
}

// The street at z=-2 is the cross-town straight. The outer gates turn inside
// the settlement's land reserve, including room for the mounted player's hull.
const routes: readonly Route[] = [
  {
    name: 'Windmill Dash',
    post: [5.82, -10],
    turns: [
      [5.82, -20],
      [-11, -21],
      [-20.8, -15],
      [-21.5, -2],
      [-7, -2],
      [7, -2],
      [20, -2],
      [21, -14],
      [15, -21],
      [6, -20],
    ],
  },
  {
    name: 'Bough Circuit',
    post: [5.73, 11.8],
    turns: [
      [5.73, 21.5],
      [15, 21],
      [21.5, 15],
      [22, -2],
      [13, -2],
      [0, -2],
      [-13, -2],
      [-21.5, -2],
      [-21, 13],
      [-15, 21],
      [-3, 22],
      [6, 21.5],
    ],
  },
  {
    name: 'White Lanterns',
    post: [-8.6, -11.65],
    turns: [
      [-8.6, -21],
      [6, -22],
      [15, -20],
      [21, -14],
      [22, 1],
      [21, 14],
      [14, 21],
      [1, 22],
      [-13, 21],
      [-21, 14],
      [-22, -2],
      [-5.22, -2],
      [-4.92, -9],
    ],
  },
  {
    name: 'Ember Loop',
    post: [-2.67, 12.58],
    turns: [
      [-3.6, 1.3],
      [-4.8, -10],
      [-3.2, -21],
      [10, -22],
      [20, -16],
      [22, -3],
      [21.8, 11],
      [15, 20],
      [2, 22],
      [-11, 21],
      [-21, 15],
      [-22, -2],
      [-6, -2],
    ],
  },
  {
    name: 'Gryphon Flight',
    post: [7.97, -8],
    turns: [
      [7.4, -20],
      [-6, -22],
      [-16, -20],
      [-22, -12],
      [-21.5, 2],
      [-22, 13],
      [-15, 21],
      [-2, 22],
      [13, 21],
      [21, 15],
      [22, -2],
      [9, -2],
      [-2, -2],
      [-1, -13],
      [7, -18],
    ],
  },
  {
    name: 'Reedwater Run',
    post: [-6.64, 14.2],
    turns: [
      [-6.64, 21],
      [-15, 21],
      [-21, 14],
      [-22, -1],
      [-21, -15],
      [-13, -21],
      [1, -22],
      [14, -21],
      [21, -13],
      [22, -2],
      [11, -2],
      [1, -2],
      [-3.8, 5.5],
    ],
  },
];

/** The post marks both the voluntary start and the last gate on the return to the stable. */
export function circuitPost(seed: number, site: Site) {
  const route = routes[site.biome];
  return { ...onLand(seed, site, ...route.post), name: route.name };
}

/** Ordered physical gates, on the same terrain as the character and the camera. */
export function circuitGates(seed: number, site: Site): Point[] {
  const route = routes[site.biome];
  return [...route.turns, route.post].map((pair) => onLand(seed, site, ...pair));
}

/** The active course is private to the rider. Only a turned-in personal best persists. */
export interface Circuit {
  village: Site;
  mount: number;
  gate: number;
  opened: number;
  start?: number;
  finish?: number;
}

/** All earned places must be distinct. Completing another district's same track is a rematch. */
export function circuitWins(e: Estate) {
  return routes.reduce((won, _, i) => won + Number((e.rides?.[i]?.ticks ?? 0) > 0), 0);
}

/** Preserve the original three free mounts. The fourth is a cosmetic reward for all six circuits. */
export function mountAvailable(e: Estate, id: number) {
  return id !== circuitRules.mount || circuitWins(e) === routes.length;
}
