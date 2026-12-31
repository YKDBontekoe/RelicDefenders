import { terrainSeed, biomes } from '../../../packages/content/frontier/land';
import { type Point } from '../../../packages/content/layout';
import { parts } from '../../../packages/content/frontier/rules';
import { tales, trailRules } from '../../../packages/content/frontier/tales';
import { errand, rite, wardenAt, trailGoal } from '../../../packages/content/frontier/trails';
import { roadRules } from '../../../packages/content/frontier/roads';
import { maps, weapons } from '../../../packages/content';
import { absolute } from '../../../packages/content/frontier/placement';
import { localMaterial, atService, supplies } from '../../../packages/content/frontier/services';
import type { Castle, Component, Estate } from '../../../packages/content/frontier/estate';
import { runeCost, runeTypes, regions, formatCost } from '../../../packages/progression/catalog';
import { hasBossTrophy } from '../../../packages/progression/collection';
import type { Profile } from '../../../packages/progression/types';
import type { FrontierIntent, Player, FrontierView } from '../../../packages/sim/types';
import type { FieldOption, FieldFocus } from './fieldKit';

import { trackingTreasure } from './wayfinding';

type Operation = Extract<FrontierIntent, { type: 'facility' }>['service'];

/** The owner's bag and vault are private. Offer one item at a time in the usual action carousel. */
export function services(c: Castle, p: Player, item: Component, profile: Profile, seed: number) {
  const rows: FieldOption[] = [];
  if (!atService(c, item, p)) return rows;
  const add = (text: string, service: Operation) =>
    rows.push({ text, action: { type: 'facility', id: item.id, service, profile: profile.revision } });
  switch (item.kind) {
    case 'cartography':
      rows.push({
        text: trackingTreasure(p.id) ? 'Dismiss treasure trail' : 'Find unopened treasure',
        tool: 'treasure',
      });
      break;
    case 'store':
    case 'chest': {
      const items = profile.items.filter((q) => q.location === 'bag' || q.location === 'vault');
      for (const q of items)
        add((q.location === 'bag' ? 'Store ' : 'Withdraw ') + q.name + ' · Lv. ' + q.level, {
          type: 'store',
          item: q.id,
          location: q.location === 'bag' ? 'vault' : 'bag',
        });
      if (item.kind === 'store') rows.push({ text: 'Collect stock', action: { type: 'collect' } });
      break;
    }
    case 'forge': {
      const price = formatCost(runeCost(profile));
      runeTypes.forEach((r, kind) => add('Craft ' + r.name + ' rune · ' + price, { type: 'rune', kind }));
      break;
    }
    case 'market': {
      const name = regions[localMaterial(seed, absolute(c, item))];
      add('Buy ' + name + ' material · ' + supplies.buy + ' gold', { type: 'supplies', buy: true });
      add('Sell ' + name + ' material · +' + supplies.sell + ' gold', { type: 'supplies', buy: false });
      break;
    }
    case 'trophy': {
      for (const [boss, map] of maps.entries()) {
        if (item.display !== boss && hasBossTrophy(profile, boss))
          add('Display ' + map.boss, { type: 'trophy', boss });
      }
      if (item.display != null) add('Clear ' + maps[item.display].boss, { type: 'trophy', boss: null });
      break;
    }
    case 'rack': {
      const hero = p.deck[p.active],
        weapon = hero.weapons[hero.weapon];
      if (item.display !== weapon) add('Display ' + weapons[weapon].name, { type: 'display', show: true });
      if (item.display != null) add('Clear display', { type: 'display', show: false });
      break;
    }
  }
  return rows;
}

function trailFocus(w: FrontierView, p: Player, e: Estate): FieldFocus | undefined {
  const seed = terrainSeed(w.land);
  const distance = (q: Point) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  for (const q of w.sites) {
    const site = q.id,
      t = tales[q.biome];
    if (
      q.kind === 'settlement' &&
      distance(wardenAt(seed, q)) <= trailRules.warden &&
      !e.rewards.includes(t.relic)
    ) {
      const task = errand(e, q);
      const goal =
        task?.hunt && task.shrine
          ? 'Learn ' + parts[t.relic].name
          : task && task.village.id === site
            ? trailGoal(seed, task).text
            : t.title;
      return {
        id: 'warden/' + site,
        name: t.warden + ' · ' + q.name,
        list: [{ text: goal, action: { type: 'warden', site } }],
      };
    }
    if (q.kind !== 'ruins' || distance(q) > trailRules.shrine || e.searched[site] > w.now) continue;
    const lit = e.lights?.site === site ? e.lights.lit : 0;
    const order = rite(seed, q);
    const r = order[lit];
    if (distance(r) <= trailRules.stone)
      return {
        id: 'shrine/' + site + '/' + lit,
        name: q.name + ' · ' + lit + '/' + order.length,
        list: [{ text: 'Light ' + r.name + ' rune', action: { type: 'attune', site, stone: r.stone } }],
      };
  }
}

/** Present the closest usable world object on the same interaction key as a castle part. */
export function explore(w: FrontierView, p: Player, e: Estate): FieldFocus | undefined {
  const trail = trailFocus(w, p, e);
  if (trail) return trail;
  const distance = (q: Player | FrontierView['sites'][number]) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  const ordered = w.sites
    .filter((q) => distance(q) <= roadRules.reach)
    .sort((a, b) => distance(a) - distance(b));
  for (const q of ordered) {
    const list: FieldOption[] = [],
      site = q.id;
    const station = q.kind === 'settlement' || q.kind === 'stone';
    const merchant = q.kind === 'settlement' || (q.kind === 'caravan' && q.signal !== 'distress');
    if (station && !e.waypoints.some((p) => p.id === site))
      list.push({ text: 'Unlock fast travel', action: { type: 'discover', site } });
    if (merchant) {
      const name = regions[biomes[q.biome].region] + ' material';
      list.push(
        {
          text: 'Buy ' + name,
          cost: q.kind === 'caravan' ? supplies.caravanPrice : supplies.buy,
          action: { type: 'supplies', site, buy: true },
        },
        {
          text: 'Sell ' + name + ' · +' + supplies.sell + ' gold',
          action: { type: 'supplies', site, buy: false },
        },
      );
    }
    if (station) list.push({ text: 'Fast travel', tool: 'travel' });
    const cache = ['treasure', 'hollow'].includes(q.kind);
    if (cache && !(e.searched[site] > w.now)) list.push({ text: 'Search', action: { type: 'search', site } });
    if (list.length) return { id: 'landmark/' + site, name: q.name, list };
  }
}
