import { finds, marks } from '../../content/frontier/finds';
import { mountAvailable } from '../../content/frontier/circuits';
import { requireRule } from '../../content/rule';
import type { EstateAccount } from '../../progression/types';
import type { Point } from '../../content/layout';
import { landSeed, field, type Cell, type Site } from '../../content/frontier/land';
import { biomes } from '../../content/frontier/land';
import { destination, mounts, roadRules } from '../../content/frontier/roads';
import { castleRules } from '../../content/frontier/rules';
import { stampVisit, speak, attune } from './errands';
import type { Estate } from '../../content/frontier/estate';
import { type Arena, type Member, at } from '../arena';
import { dropLate } from '../catchup';
import { recallPet } from '../companions';
import { bodyAt } from '../move';
import { lowerWeapons } from '../techniques';
import type { FrontierIntent } from '../types';

/** Session movement commands with no economic effects. */
export type Travel = Extract<FrontierIntent, { type: 'ride' | 'travel' }>;
/** Recorded discoveries and purchases use the same receipt path as castle purchases. */
export type Exploration = Extract<
  FrontierIntent,
  { type: 'discover' | 'search' | 'supplies' | 'forget' | 'warden' | 'attune' }
>;

/** Movement requests are session-local and never accept destination coordinates or a player ID. */
export function takeRoad(a: Arena, member: Member, e: Estate, action: Travel, arrive: (stop: Cell) => Point) {
  const p = member.view;
  requireRule(p.connected && p.state === 'alive', 'Wait until your hero recovers.');
  if (action.type === 'ride') {
    if (action.mount == null) {
      delete p.riding;
      dropLate(member);
      return 'Dismounted.';
    }
    requireRule(
      mountAvailable(e, action.mount),
      'Finish all six riding trials to call the Starlight unicorn.',
    );
    const mount = mounts[action.mount];
    requireRule(mount && p.grounded && !p.dodgeTicks && !p.slideTicks, 'Find flat ground to mount.');
    requireRule(p.riding == null, 'Dismount before calling another mount.');
    recallPet(a, member);
    lowerWeapons(a, member);
    p.riding = action.mount;
    dropLate(member);
    a.fx('spark', at(p, 0.6), 1, 14, { element: 2, owner: p.id });
    return mount.name;
  }
  const stop = destination(e, action.to);
  requireRule(stop, 'Discover the destination first.');
  const landing = arrive(stop);
  recallPet(a, member);
  lowerWeapons(a, member);
  a.fx('portal', at(p, 0.45), 1.25, 24, { owner: p.id });
  dropLate(member);
  member.queue.length = 0;
  Object.assign(p, bodyAt(landing));
  delete p.traversal;
  delete p.flip;
  delete p.early;
  e.position = { x: p.x, z: p.z };
  a.fx('portal', at(p, 0.45), 1.25, 24, { owner: p.id });
  return action.to === 'home'
    ? 'Returned home.'
    : action.to === 'outskirts'
      ? 'Greenvale'
      : e.waypoints.find((q) => q.id === action.to)!.name;
}

function gather(e: Estate, q: Site) {
  if (q.kind !== 'treasure' || q.seal == null || !finds[q.seal]) return;
  const mask = 1 << q.seal;
  if ((e.seals ?? 0) & mask) return;
  e.seals = (e.seals ?? 0) | mask;
  const count = marks(e.seals);
  const complete = count === finds.length && !e.rewards.includes('cartography');
  if (complete) e.rewards.push('cartography');
  return { find: finds[q.seal], count, complete };
}

function explore(e: Estate, p: EstateAccount, q: Site, seed: number, now: number) {
  requireRule(q.kind === 'treasure' || q.kind === 'hollow', 'There is no cache here.');
  stampVisit(e, q.id, now);
  const rare = q.kind === 'hollow',
    region = biomes[q.biome].region;
  const n = landSeed(seed, Math.floor(q.x), Math.floor(q.z));
  const result = gather(e, q);
  const gold = (rare ? 16 : 10) + (n % 6) + (result?.find.gold ?? 0);
  const quantity = rare ? 2 : 1 + (result?.find.material ?? 0);
  const essence = rare ? 3 : (result?.find.essence ?? 0);
  p.credit({ gold, region, quantity, essence });
  const unlock = rare && !e.rewards.includes('moth');
  if (unlock) e.rewards.push('moth');
  return (
    '+' +
    gold +
    ' gold · ' +
    (essence ? '+' + essence + ' Essence · ' : '') +
    '+' +
    quantity +
    ' ' +
    p.material(region) +
    ' material' +
    (unlock ? ' · Moonmoth lantern design unlocked' : '') +
    (result ? ' · ' + result.find.mark + ' seal ' + result.count + '/' + finds.length : '') +
    (result?.complete ? ' · Cartographer’s table unlocked' : '')
  );
}

/** Re-evaluate the live site and distance under the same lock as the inventory change. */
export function sightsee(
  a: Arena,
  m: Member,
  e: Estate,
  p: EstateAccount,
  action: Exploration,
  sites: Site[],
  now: number,
) {
  const actor = m.view;
  requireRule(actor.connected && actor.state === 'alive' && actor.riding == null, 'Approach on foot.');
  const known = e.waypoints.find((q) => q.id === action.site);
  if (action.type === 'forget') {
    requireRule(known, 'That marker is no longer saved.');
    e.waypoints = e.waypoints.filter((q) => q !== known);
    return 'Marker removed.';
  }
  const q = sites.find((q) => q.id === action.site);
  requireRule(q, 'Come closer to this landmark.');
  if (action.type === 'warden') return speak(a.config.seed, e, p, actor, q, now);
  if (action.type === 'attune') return attune(a.config.seed, e, p, actor, q, action.stone, now);
  requireRule(
    Math.hypot(actor.x - q.x, actor.y - q.y, actor.z - q.z) <= roadRules.reach,
    'Come closer to this landmark.',
  );
  switch (action.type) {
    case 'discover':
      requireRule(q.kind === 'settlement' || q.kind === 'stone', 'Find a waystone or settlement.');
      requireRule(
        Math.max(Math.abs(q.x), Math.abs(q.z)) <= field.bounds - roadRules.travelMargin,
        'This road ends here.',
      );
      requireRule(!known, 'Already discovered.');
      requireRule(e.waypoints.length < castleRules.maxWaypoints, 'Forget a marker before saving another.');
      e.waypoints.push({ ...q });
      return q.name + ' added to fast travel.';
    case 'supplies':
      requireRule(q.kind === 'settlement' || q.kind === 'caravan', 'Find a traveling merchant.');
      requireRule(q.signal !== 'distress', 'Drive off the raiders before trading.');
      return p.trade(biomes[q.biome].region, action.buy, q.kind === 'caravan');
    case 'search':
      return explore(e, p, q, a.config.seed, now);
  }
}
