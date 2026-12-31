import { terrainSeed, landSeed, type Site } from '../../../packages/content/frontier/land';
import { buildings, millRace } from '../../../packages/content/frontier/locations';
import type { Point } from '../../../packages/content/layout';
import type { Player, Snapshot } from '../../../packages/sim/types';
import { villageBench } from '../render/world/villageBench';
import { spatial, type Cue } from './audioEffects';

const trades: readonly Cue[] = ['basket', 'foliage', 'lantern', 'quench', 'page', 'ripple'];
const interval = 198;

function source(seed: number, town: Site, listener: Player) {
  const bench = villageBench(seed, town);
  const heard = (cue: Cue, p: Point) => ({ cue, ...spatial(listener, p) });
  const work = heard(trades[town.biome], { ...bench, y: bench.y + 0.81 });
  if (town.biome !== 5) return work;
  const mill = buildings(seed, town).find((p) => p.form === 'watermill')!;
  const water = heard('paddle', { x: mill.x, y: mill.y + millRace.water, z: mill.z + millRace.z });
  return water.volume > work.volume ? water : work;
}

/** A single, irregularly spaced detail in the square. A late snapshot or a
 * journey across the field can skip a sound, never queue up missed work. */
export function villageSound(listener: Player, old: Snapshot, s: Snapshot) {
  const world = s.frontier;
  if (!world || !old.frontier || old.phase !== 'prep' || s.phase !== 'prep') return;
  const seed = terrainSeed(world.land);
  if (terrainSeed(old.frontier.land) !== seed || s.tick <= old.tick || s.tick - old.tick > 8) return;
  const slot = Math.floor(s.tick / interval);
  const variation = landSeed(seed, slot, 747);
  const due = slot * interval + 55 + (variation % 79);
  if (old.tick >= due || s.tick < due) return;
  if (!listener.connected || listener.state !== 'alive') return;
  if (world.assaults.some((a) => a.combat || a.participants.some((p) => p.id === listener.id))) return;
  const from = old.players.find((p) => p.id === listener.id);
  if (!from?.connected || from.state !== 'alive' || Math.hypot(listener.x - from.x, listener.z - from.z) > 5)
    return;
  const town = world.sites.find(
    (q) => q.kind === 'settlement' && Math.hypot(listener.x - q.x, listener.z - q.z) < 25,
  );
  if (!town || !old.frontier.sites.some((q) => q.id === town.id)) return;
  const { cue, volume, pan } = source(seed, town, listener);
  // Fade the last few metres at the edge of the workshop, even in a quiet field.
  const gain = Math.min(0.39 * volume, volume - 0.23);
  if (gain < 0.02) return;
  return { cue, gain, pan, rate: 0.928 + ((variation >>> 8) % 147) / 1000 };
}
