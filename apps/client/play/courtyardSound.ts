import { FacilityId } from '../../../packages/content/facilities';
import type { Layout } from '../../../packages/content/layout';
import type { Player, Snapshot } from '../../../packages/sim/types';
import type { Decoration } from '../../../packages/progression/types';
import { traffic, type Encounter, visitors } from '../render/world/square';
import { strideLength } from '../render/actors/locomotion';
import { cast } from '../render/world/trades';
import { spatial, type Cue } from './audioEffects';

type Hit = (cue: Cue, volume: number, pan: number, rate: number) => void;

/** Emit from the actual anvil, canal, juggler's audience and nearby walkers.
 * Ticks are checkpoints, so missed frames must not replay old footsteps. */
export function courtyardSound(
  previous: number,
  s: Snapshot,
  listener: Player,
  layout: Layout,
  decor: Decoration[],
  encounter: Encounter | undefined,
  play: Hit,
) {
  if (s.tick - previous > 8 || s.tick <= previous || s.phase !== 'fortress') return;
  const t = s.tick / 30,
    last = previous / 30;
  const crossed = (interval: number, offset = 0) =>
    Math.floor((t + offset) / interval) !== Math.floor((last + offset) / interval);
  function at(cue: Cue, x: number, z: number, gain: number, rate = 1, range = 10, y = 0) {
    const pos = { x, y, z };
    const d = Math.hypot(listener.x - x, listener.z - z, listener.y - y);
    if (d >= range) return;
    const { volume, pan } = spatial(listener, pos);
    play(cue, gain * volume * Math.min(1, (range - d) / 2.21), pan, rate);
  }
  if (crossed(1.968, 0.517)) {
    const anvil = layout.npcs[FacilityId.Blacksmith];
    at('hammer', anvil.x + 0.276, anvil.z + 0.567, 0.875, 1, 18, 0.95);
  }
  if (crossed(0.61)) {
    const azimuth = t * 2.731;
    const radius = Math.hypot(listener.x, listener.z);
    const a = Math.atan2(listener.x, listener.z) + 0.167 * Math.sin(azimuth);
    if (Math.abs(radius - 8.67) < 4.4)
      at('ripple', Math.sin(a) * 8.67, Math.cos(a) * 8.67, 0.726, 0.91 + 0.21 * Math.sin(t * 7.82), 4.4);
  }
  if (crossed(3.887)) {
    const a = t * 0.338;
    at('wing', Math.sin(a) * 7, Math.cos(a) * 7, 0.41, 1.08, 9, 2.4);
  }
  const walkers = traffic(t, decor, s.players, encounter);
  for (const p of walkers) {
    if (
      visitors[p.id].trade === 'pupil' &&
      crossed((2 * Math.PI) / 11.54, p.id * 1.222 + (Math.PI * 0.5) / 11.54)
    ) {
      at('applause', p.x, p.z, 0.223, 1.03, 5.2, 1.21);
    }
    if (!p.speed || Math.hypot(p.x - listener.x, p.z - listener.z) > 7.1) continue;
    const speed = visitors[p.id].speed;
    const span = (cast[p.id].depth * strideLength(speed)) / 2;
    const phase = p.distance / span + (p.id * 1.698) / Math.PI;
    if (Math.floor(phase) === Math.floor(phase - (speed * (t - last)) / span)) continue;
    const guard = visitors[p.id].trade === 'guard';
    at('footpad', p.x, p.z, guard ? 0.381 : 0.223, guard ? 0.7 : 0.862 + 0.099 * Math.sin(p.id * 4.181), 7);
  }
}
