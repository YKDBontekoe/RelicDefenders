import { absolute } from '../../../packages/content/frontier/placement';
import type { Holding } from '../../../packages/content/frontier/estate';
import { RegionId } from '../../../packages/content/ids';
import { floorAt, layout, type Layout, type Point } from '../../../packages/content/layout';
import type { Snapshot, Player } from '../../../packages/sim/types';
import { displacements } from '../render/world/terrain-shift';
import { spatial, type Cue } from './audioEffects';

const mechanisms: Cue[] = [
  'windlass',
  'creak',
  'sluice',
  'landslide',
  'fissure',
  'sluice',
  'creak',
  'magic',
  'windlass',
  'wind',
];
type Sound = { cue: Cue; gain: number; pan: number; rate: number };

/** A single mechanical report at the nearest moving part, plus the
 * detent by the console. Never play every separate rock in a fracture. */
export function switchSounds(listener: Player, old: Snapshot, s: Snapshot, area: Layout) {
  const audible: Sound[] = [];
  if (
    s.config.runId !== old.config.runId ||
    s.map !== old.map ||
    s.tick <= old.tick ||
    s.tick - old.tick > 15
  )
    return audible;
  const bits = old.state ^ s.state;
  const arrived = s.map === RegionId.CrownOfChains && old.liftStep != null && s.liftStep == null;
  if ((!bits && !arrived) || !area.switches.length) return audible;
  const lever = area.switches.find((_, i) => bits & (1 << i)) ?? area.switches[0];
  const click = spatial(listener, lever);
  if (bits) audible.push({ cue: 'metal', gain: click.volume * 0.47, pan: click.pan, rate: 0.71 });
  const anchors: Point[] = [];
  if (s.map === RegionId.CrownOfChains) {
    for (const q of area.solids) if (q.kind === 'lift') anchors.push({ x: q.x, y: q.y + q.h, z: q.z });
  } else {
    const before = layout(s.map, s.config.seed, old.state, s.config.mode);
    for (const { prior, current } of displacements(before, area)) {
      const q = current ?? prior!;
      anchors.push({ x: q.x, y: floorAt(q, q.x, q.z), z: q.z });
    }
  }
  let near = spatial(listener, anchors[0] ?? lever);
  for (let i = 1; i < anchors.length; i++) {
    const other = spatial(listener, anchors[i]);
    if (other.volume > near.volume) near = other;
  }
  // The operator hears a quieter transmission through the linkage.
  const link = click.volume * 0.414;
  const gain = Math.max(link, near.volume);
  const pan = link > near.volume ? click.pan : near.pan;
  const cue = arrived && !bits ? 'clasp' : mechanisms[s.map];
  if (cue && gain > 0.024) audible.push({ cue, gain: 0.84 * gain, pan, rate: s.state & 1 ? 1 : 0.872 });
  return audible;
}

/** Listen for a confirmed change on a known entrance. Entering a new chunk or
 * receiving a fresh baseline with already open gates makes no mechanical noise. */
export function passageSound(listener: Player, before: Holding[], now: Holding[]): Sound | undefined {
  let nearest: Sound | undefined;
  for (const c of now) {
    if (!c.parts.length) continue;
    const prev = before.find((q) => q.id === c.id);
    if (!prev?.parts.length || prev.geometry === c.geometry || prev.x !== c.x || prev.z !== c.z) continue;
    const known = new Map(
      prev.parts
        .filter(
          (p) => p.kind === 'door' || p.kind === 'gate' || p.kind === 'gatehouse' || p.kind === 'drawbridge',
        )
        .map((p) => [p.id, p]),
    );
    if (!known.size) continue;
    for (const piece of c.parts) {
      const old = known.get(piece.id);
      if (
        !old ||
        old.kind !== piece.kind ||
        old.unfinished ||
        piece.unfinished ||
        !!old.open === !!piece.open
      )
        continue;
      const at = absolute(c, piece);
      const { volume, pan } = spatial(listener, at);
      if (volume < 0.064 || (nearest && nearest.gain >= volume * 0.68)) continue;
      const cue = piece.kind === 'drawbridge' ? 'windlass' : piece.kind === 'door' ? 'clasp' : 'creak';
      nearest = { cue, gain: volume * 0.68, pan, rate: piece.open ? 0.97 : 1.074 };
    }
  }
  return nearest;
}
