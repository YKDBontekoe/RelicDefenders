import { signal } from '@preact/signals';
import { EnemyId } from '../../../packages/content/ids';
import type { FrontierPocket, FrontierView, Player, Enemy } from '../../../packages/sim/types';
import type { TrailView } from '../render/core/api';
import type { Point } from '../../../packages/content/layout';
import { metres, anchor } from '../../../packages/content/frontier/placement';
import { surveyRules } from '../../../packages/content/frontier/survey';
import { compass, siegeBearing } from '../../../packages/content/frontier/siege';
import { castleRules } from '../../../packages/content/frontier/rules';
import { marketSign, villageRoads, signReach } from '../../../packages/content/frontier/villageRoads';
import type { Estate } from '../../../packages/content/frontier/estate';
import { terrainSeed, field, sitesNear, type Site, type Cell } from '../../../packages/content/frontier/land';
import { tales } from '../../../packages/content/frontier/tales';
import { signpost, nearbyTrail, wardenAt, onLand } from '../../../packages/content/frontier/trails';
import type { FieldFocus } from './fieldKit';

const path = signal<
  | { hero: string; to: Point; plot?: true; range?: number; village?: Site; mark?: string; find?: string }
  | undefined
>(undefined);
/** Compact map actions use only the landmarks and threats this traveler can see. */
export function chartThreat(p: Cell, q: Enemy) {
  return !q.hidden && q.hp > 0 && q.kind !== EnemyId.TrainingDummy && metres(p, q) < field.view;
}
/** Match north-up pins to the navigation icon, whose default tip points northeast. */
export function landmarkBearing(p: Cell, q: Cell) {
  const x = q.x - p.x,
    z = q.z - p.z;
  return { direction: compass[siegeBearing(x, z)], turn: Math.atan2(x, z) - Math.PI / 4 };
}

export function markedSite(hero: string) {
  const route = path.value;
  return route?.hero === hero ? (route.mark ?? route.find) : undefined;
}
export function trackingTreasure(hero: string) {
  return path.value?.hero === hero && !!path.value.find;
}

export function alreadyOpened(q: Site, e: Estate | undefined, now: number) {
  return (q.kind === 'treasure' || q.kind === 'hollow') && (e?.searched[q.id] ?? 0) > now;
}

/** Overlay the current hero's unpaid spoils on the public chart. A cache can outlive
 * a caravan stop or moving rift, so its pin owns a separate guide until the claim expires. */
export function chartSites(w: FrontierView, caches?: Site[]): Site[] {
  if (!caches?.length) return w.sites;
  const pins = w.sites.filter((q) => !q.cleared || !caches.some((c) => c.id === q.id));
  for (const q of caches)
    pins.push({ ...q, id: 'spoils/' + q.id, kind: 'treasure', signal: undefined, cleared: undefined });
  return pins;
}

function unclaimedFind(w: FrontierView, p: Player, e: Estate) {
  return sitesNear(terrainSeed(w.land), p, field.districts)
    .filter(
      (q) =>
        q.kind === 'treasure' &&
        Math.max(Math.abs(q.x), Math.abs(q.z)) < field.bounds - 4 &&
        !alreadyOpened(q, e, w.now) &&
        (metres(p, q) >= field.view || w.sites.some((t) => t.id === q.id)),
    )
    .sort((a, b) => metres(p, a) - metres(p, b))[0];
}

/** The map desk can suggest a remote site. Only a server-confirmed search awards its contents. */
export function findTreasure(w: FrontierView | undefined, p: Player | undefined, e: Estate | undefined) {
  if (!w || !p || !e) return '';
  if (trackingTreasure(p.id)) {
    dismissGuide();
    return 'Treasure trail dismissed.';
  }
  const q = unclaimedFind(w, p, e);
  if (!q) return 'No unopened finds nearby.';
  path.value = { hero: p.id, to: q, find: q.id };
  return 'Follow the lights · ' + q.name + ' · ' + Math.round(metres(p, q)) + ' m';
}

export function guideToLandmark(p: Player, site: Site) {
  if (markedSite(p.id) === site.id) dismissGuide();
  else path.value = { hero: p.id, to: site, mark: site.id };
}

export function surveyed(hero: string, seed: number, target: Cell) {
  path.value = { hero, to: anchor(seed, target), plot: true };
}
export function seekingLand(hero: string) {
  return path.value?.hero === hero && path.value.plot;
}
export function dismissGuide() {
  path.value = undefined;
}

/** Offer one local direction at the fork. The guide moves only lights, never the player. */
export function junction(w: FrontierView, p: Player, canFound: boolean): FieldFocus | undefined {
  const { post, village, occupied, hidden } = signpost(terrainSeed(w.land), p, w.holdings);
  if (hidden || metres(p, post) > 3.92) return;
  const list: FieldFocus['list'] = [
    { text: path.value?.hero === p.id ? 'Dismiss guide' : 'Find ' + village.name, tool: 'guide' },
  ];
  if (canFound && path.value?.hero !== p.id)
    list.splice(occupied ? 0 : 1, 0, { text: 'Find open land', tool: 'survey' });
  return {
    name: 'Crossroads',
    id: 'road/' + village.id,
    list,
  };
}

/** The same action carousel as the crossroads, usable in the saddle. */
export function marketJunction(w: FrontierView, p: Player, e: Estate): FieldFocus | undefined {
  const seed = terrainSeed(w.land);
  const from = w.sites.find((q) => q.kind === 'settlement' && metres(p, marketSign(seed, q)) <= signReach);
  if (!from) return;
  const guiding = path.value?.hero === p.id;
  const list: FieldFocus['list'] = villageRoads(seed, from, e).map(({ village, distance }) => ({
    text: 'Find ' + village.name + ' · ' + Math.round(distance) + ' m',
    route: village,
    tool: 'guide',
  }));
  if (guiding) list.unshift({ text: 'Dismiss guide', tool: 'guide' });
  if (!list.length) return;
  return { id: 'roads/' + from.id + '/' + Number(guiding), name: 'Village roads', list };
}

export function followRoad(w: FrontierView | undefined, p: Player | undefined, route?: Site) {
  if (!w || !p) return '';
  if (route) {
    const to = onLand(terrainSeed(w.land), route, 0, -2);
    path.value = { hero: p.id, to, range: metres(p, to) + 144, village: route };
    return 'Follow the lights to the market in ' + route.name + '.';
  }
  if (path.peek()?.hero === p.id) {
    path.value = undefined;
    return 'Guide dismissed.';
  }
  const { village } = signpost(terrainSeed(w.land), p);
  const { warden } = tales[village.biome];
  path.value = { hero: p.id, to: wardenAt(terrainSeed(w.land), village), village };
  return 'Follow the lights to ' + warden + ' in ' + village.name + '.';
}

function treasureTrail(w: FrontierView, p: Player, e: Estate, id: string, to: Point) {
  const d = metres(p, to);
  if (e.searched[id] > w.now || d <= 3.32 || d >= field.districts + 50) {
    dismissGuide();
    return;
  }
  if (d >= field.view || w.sites.some((q) => q.id === id)) return to;
  const replacement = unclaimedFind(w, p, e);
  if (!replacement) {
    dismissGuide();
    return;
  }
  path.value = { hero: p.id, to: replacement, find: replacement.id };
  return replacement;
}

function showLandmark(w: FrontierView, p: Player, info: FrontierPocket, id: string, view: TrailView) {
  const site = chartSites(w, info.caches).find((q) => q.id === id);
  if (!site || site.cleared || alreadyOpened(site, info.estate, w.now)) return dismissGuide();
  const distance = metres(p, site);
  if (distance < 3.32 || (site.kind === 'hollow' && distance >= field.glade)) return dismissGuide();
  if (site.kind === 'settlement') {
    view.destination = onLand(terrainSeed(w.land), site, 0, -2);
    view.village = site;
  } else view.destination = site;
}

export function wayfinding(
  w: FrontierView,
  p: Player | undefined,
  info: FrontierPocket | undefined,
  preparing: boolean,
): TrailView | undefined {
  if (!info || !p) return;
  const e = info.estate;
  const view: TrailView = {
    origin: p,
    home: e.castle?.id,
    lights: e.lights,
    rewards: e.rewards,
    searched: e.searched,
  };
  if (info.active || info.combat || preparing) {
    view.hideCrossroads = true;
    return view;
  }
  if (info.circuit) {
    view.circuit = info.circuit;
    return view;
  }
  const route = path.peek();
  if (route?.hero === p.id) {
    const d = metres(p, route.to);
    if (route.find) view.destination = treasureTrail(w, p, e, route.find, route.to);
    else if (route.mark) {
      showLandmark(w, p, info, route.mark, view);
    } else if (route.plot) {
      const taken = w.holdings.some((c) => metres(c, route.to) < castleRules.reserve * 2);
      if (!e.castle && !e.ruins && !taken && d < surveyRules.range + 72) {
        view.destination = route.to;
        view.plot = true;
      } else dismissGuide();
    } else if (d > 3.32 && d < (route.range ?? 265)) {
      view.destination = route.to;
      view.village = route.village;
    } else dismissGuide();
  }
  view.destination ??= nearbyTrail(terrainSeed(w.land), p, e);
  return view;
}
