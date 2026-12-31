import { maps } from '../content';
import { journeyRules, StopId } from '../content/journey';
import { type Arena, type Member, inPlay } from './arena';
import { HZ } from './move';
import type { JourneyStop } from './types';

const { first, second, rows, acts, voteSeconds } = journeyRules;

/** Prefer the seeded region when it is cleared. Never send a party back
 * to a previous stage. With just one destination left the choice still
 * sets the danger and reward of that final approach. */
export function nextRegion(a: Arena, preferred: number, avoid?: number) {
  const w = a.world;
  let fallback: number | undefined;
  for (let offset = 0; offset < maps.length; offset++) {
    const map = (preferred + offset) % maps.length;
    if (map === w.map || w.previousMaps?.some((p) => p.map === map) || !a.routePool.includes(map)) continue;
    if (map !== avoid) return map;
    fallback = map;
  }
  if (fallback === undefined) throw Error('A route requires three distinct cleared regions.');
  return fallback;
}

/** The stop whose wave is being prepared or fought. Undefined until the party has chosen. */
export function currentStop(a: Arena): JourneyStop | undefined {
  const j = a.world.journey;
  return j && j.path.length > (a.world.wave - 1) % rows ? j.stops[j.path.at(-1)!] : undefined;
}
/** Whether an Expedition party still has to choose where to fight the coming wave. */
export const undecided = (a: Arena) => !!a.world.journey && !currentStop(a);
/** Stops that can be chosen next, left to right. */
export function reachable(a: Arena) {
  const j = a.world.journey!;
  return j.path.length ? j.stops[j.path.at(-1)!].next : [...Array(first).keys()];
}
/** The boss gate taken in this region, if it leads to another one. */
export function chosenGate(a: Arena) {
  const stop = currentStop(a);
  return stop?.kind === StopId.Gate && stop.map !== undefined ? stop : undefined;
}

const kinds = [StopId.Supplies, StopId.Warband, StopId.Merchant, StopId.Shrine, StopId.Encounter];
function shuffled(rand: () => number, pool: readonly number[]) {
  return pool
    .map((kind) => ({ kind, key: rand() }))
    .sort((x, y) => x.key - y.key)
    .map(({ kind }) => kind);
}
/** Every stop but the gates has two ways on, and no two stops in a row are the same. */
function chart(a: Arena): JourneyStop[] {
  const rand = a.streams.journey(a.stage);
  // An unhurt Heartstone and an empty purse make these two poor openings.
  const opening = kinds.filter((k) => a.stage || (k !== StopId.Merchant && k !== StopId.Shrine));
  const last = a.stage === acts - 1;
  const gates = last ? [first + second] : [first + second, first + second + 1];
  return [
    ...shuffled(rand, opening)
      .slice(0, first)
      .map((kind, lane) => ({ kind, row: 0, lane, next: [first + lane, first + lane + 1] })),
    ...shuffled(rand, kinds)
      .slice(0, second)
      .map((kind, lane) => ({ kind, row: 1, lane, next: gates })),
    ...gates.map((_, lane) => ({
      kind: StopId.Gate,
      row: 2,
      lane,
      next: [],
      ...(lane > 0 && { risky: true as const }),
    })),
  ];
}

/**
 * Draw the current region's stops from the seed and point its gates at shared clears. Safe to repeat:
 * a rebuilt forecast keeps the path. Withdraw gate votes if a destination changes.
 */
export function planJourney(a: Arena) {
  const w = a.world;
  if (a.activity.rules.route !== 'journey') return;
  const journey = (w.journey ??= { stops: [], path: [], log: [], votes: {} });
  if (!journey.stops.length) journey.stops = chart(a);
  const gates = journey.stops.filter((s) => s.kind === StopId.Gate);
  if (gates.length < 2) return;
  const next = a.streams.route(a.stage);
  const safe = nextRegion(a, w.map + 1 + Math.floor(next() * 4));
  const risky = nextRegion(a, w.map + 5 + Math.floor(next() * 5), safe);
  if (gates[0].map === safe && gates[1].map === risky) return;
  [gates[0].map, gates[1].map] = [safe, risky];
  if (journey.path.length === rows - 1) for (const m of a.members.values()) delete m.vote;
  tallyVotes(a);
}
/** File the finished region and clear the map for the next one. */
export function leaveRegion(a: Arena) {
  const journey = a.world.journey!;
  journey.log.push({ map: a.world.map, kinds: journey.path.map((id) => journey.stops[id].kind) });
  journey.stops = [];
  journey.path = [];
}

/** Publish live votes. A disconnected seat keeps its vote until it leaves or extracts. */
export function tallyVotes(a: Arena) {
  const { journey } = a.world;
  if (!journey) return;
  const votes: Record<string, number> = {};
  for (const m of a.members.values()) if (inPlay(m) && m.vote !== undefined) votes[m.view.id] = m.vote;
  journey.votes = votes;
  if (!Object.keys(votes).length) delete journey.closes;
  else journey.closes ??= a.tick + voteSeconds * HZ;
}
/** Vote for a stop that the party can reach. Return a rejection or null. */
export function chooseStop(a: Arena, m: Member, stop: number): string | null {
  if (!undecided(a)) return 'The party has already chosen a stop.';
  if (!reachable(a).includes(stop)) return 'No road leads there from here.';
  m.vote = stop;
  tallyVotes(a);
  return null;
}
/** Move to the most voted stop. A tie, or no vote at all, takes the leftmost. */
export function takeStop(a: Arena) {
  const journey = a.world.journey!;
  tallyVotes(a);
  const votes = Object.values(journey.votes);
  const count = (id: number) => votes.filter((v) => v === id).length;
  const stop = reachable(a).reduce((best, id) => (count(id) > count(best) ? id : best));
  journey.path.push(stop);
  journey.votes = {};
  delete journey.closes;
  for (const m of a.members.values()) delete m.vote;
  return journey.stops[stop];
}
