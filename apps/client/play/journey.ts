import { signal } from '@preact/signals';
import { journeyRules } from '../../../packages/content/journey';
import type { Snapshot } from '../../../packages/sim/types';
import { send } from '../net';
import { localPlayer, pocket, snap } from '../store';
import { release } from './inputState';
import { routeView } from './routeView';
import { sealSound } from './sound';

/** Stop shown in the details, by ID. Nothing is sent until the player confirms it. */
export const routePick = signal<number | undefined>(undefined);

/** Whether the party still has to choose where it fights the coming wave. */
export const choosingStop = (s?: Snapshot) =>
  s?.phase === 'prep' && !!s.journey && s.journey.path.length === (s.wave - 1) % journeyRules.rows;
/** Stops the party can choose next, left to right. */
export function openStops({ journey }: Snapshot) {
  if (!journey) return [];
  const { stops, path } = journey;
  return path.length ? stops[path.at(-1)!].next : [...stops.keys()].filter((id) => !stops[id].row);
}

export function openRoute() {
  const s = snap.peek();
  if (s?.phase !== 'prep' || !s.journey) return;
  release();
  const own = s.journey.votes[localPlayer(s)?.id ?? ''];
  routePick.value = own ?? (choosingStop(s) ? openStops(s)[0] : s.journey.path.at(-1));
  routeView.value = 'map';
}
/** Open Vesper's wagon or the offer waiting at this stop. */
export function openRoadside() {
  if (snap.peek()?.phase !== 'prep' || !pocket.peek()?.stop) return;
  release();
  sealSound('seal');
  routeView.value = 'roadside';
}
export function closeRoute() {
  routeView.value = undefined;
}
export function voteStop(stop?: number) {
  const s = snap.peek();
  if (!s || stop === undefined || !choosingStop(s) || !openStops(s).includes(stop)) return;
  routePick.value = stop;
  if (s.journey!.votes[localPlayer(s)?.id ?? ''] === stop) return;
  sealSound('seal');
  send({ type: 'route', wave: s.wave, stop });
}
export function trade(choice: number) {
  const s = snap.peek();
  if (s?.phase !== 'prep') return;
  send({ type: 'deal', wave: s.wave, choice });
}
/** Number keys follow the choices on screen from left to right. */
export function routeKey(index: number) {
  if (routeView.peek() === 'roadside') trade(index);
  else if (snap.peek()) voteStop(openStops(snap.peek()!)[index]);
}
