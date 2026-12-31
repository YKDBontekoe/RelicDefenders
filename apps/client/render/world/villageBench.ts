import type { Site } from '../../../../packages/content/frontier/land';
import { onLand } from '../../../../packages/content/frontier/trails';

// Each display faces the village street, clear of the race start and merchant.
// The sound source and the visible cloth share the same spot on the ground.
const benches = [
  [4.79, -6.68, 0.235],
  [5.42, -8.97, 0.338],
  [4.14, -8.38, 0.327],
  [5.527, -8.648, 0.153],
  [3.964, -8.118, 0.216],
  [5.321, -7.942, 0.264],
] as const;

export function villageBench(seed: number, q: Site) {
  const [x, z, yaw] = benches[q.biome];
  return { ...onLand(seed, q, x, z), yaw };
}
