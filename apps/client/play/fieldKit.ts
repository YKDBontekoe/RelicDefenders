import { terrainSeed } from '../../../packages/content/frontier/land';
import { onBridge, passageAction } from '../../../packages/content/frontier/passages';
import type { Circuit } from '../../../packages/content/frontier/circuits';
import { ridingFocus } from './fieldRiding';
import { junction, marketJunction } from './wayfinding';
import { defenses, priorities, maps } from '../../../packages/content';
import {
  parts,
  specification,
  castleRules,
  cores,
  type Design,
  type DefenseLink,
  type PartKind,
} from '../../../packages/content/frontier/rules';
import { salvage, nextTier, repairQuote, emergencyQuote } from '../../../packages/content/frontier/economy';
import { absolute, metres, envelope, footprint } from '../../../packages/content/frontier/placement';
import { repairReach } from '../../../packages/content/frontier/services';
import { roadRules } from '../../../packages/content/frontier/roads';
import { siegeRules } from '../../../packages/content/frontier/siege';
import type { Castle, Component, Estate } from '../../../packages/content/frontier/estate';
import type { Point } from '../../../packages/content/layout';
import type { Player, FrontierIntent, AssaultView, FrontierView } from '../../../packages/sim/types';
import { unlocked } from '../../../packages/progression/skills';
import type { Profile } from '../../../packages/progression/types';
import { upgrades } from './defensePlacement';
import { services, explore } from './fieldServices';
import { canOrder } from './fieldPlacement';
import { lostLayout } from './fieldPlans';

export function newPiece(kind: PartKind, variant = 0, defense?: DefenseLink): Design {
  return { kind, x: 0, y: 0, z: 0, yaw: 0, variant, tier: 1, defense };
}

/** Direct construction lets the preview itself serve as the catalogue. One group per source
 * hero keeps prices and stat imprints attached to the hero the player chose. */
export function kit(profile: Profile, e: Estate) {
  const rows = new Map<string, Design[]>();
  const append = (key: string, item: Design) => {
    const row = rows.get(key);
    if (row) row.push(item);
    else rows.set(key, [item]);
  };
  append('Structure', newPiece('wall'));
  for (const hero of profile.heroes) {
    defenses.forEach((d, kind) => {
      if (unlocked(hero, 'defense', kind))
        append(
          hero.name + ' · ' + hero.id,
          newPiece('defense', 0, {
            kind,
            hero: hero.id,
            surface: d.surface === 'any' ? 'ground' : d.surface,
            priority: 0,
            branch: -1,
            evolution: -1,
          }),
        );
    });
  }
  for (const kind of Object.keys(parts) as (keyof typeof parts)[]) {
    const def = parts[kind];
    if (kind === 'wall' || def.level > e.knowledge || (def.group === 'Prize' && !e.rewards.includes(kind)))
      continue;
    append(def.group, newPiece(kind));
  }
  return [...rows.values()];
}
type Kit = ReturnType<typeof kit>;
export function cyclePiece(groups: Kit, current: Design, step: number, group = false) {
  const equals = (q: Design) =>
    q.kind === current.kind &&
    q.defense?.kind === current.defense?.kind &&
    q.defense?.hero === current.defense?.hero;
  const i = Math.max(
    0,
    groups.findIndex((row) => row.some(equals)),
  );
  if (group) return groups[(groups.length + i + step) % groups.length][0];
  const row = groups[i],
    j = row.findIndex(equals);
  return row[(row.length + j + step) % row.length];
}

function facing(p: Player, at: Point, size: number) {
  const dx = at.x - p.x,
    dz = at.z - p.z,
    dy = at.y - (p.y + 1.35);
  const d = Math.hypot(dx, dz, dy);
  const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
  const depth = along * Math.cos(p.pitch) + dy * Math.sin(p.pitch);
  if (depth < 0.25) return Infinity;
  const miss = Math.sqrt(Math.max(0, d * d - depth * depth));
  if (miss > size + 0.22 * d) return Infinity;
  return Math.max(0, miss - size * 0.52) * 1.6 + d * 0.075;
}
function partScore(c: Castle, p: Player, part: Component) {
  const q = envelope(c, part);
  // Aim at the actual opening below the gatehouse, even when the lintel is two storeys up.
  if (
    part.kind === 'gatehouse' ||
    part.kind === 'gate' ||
    part.kind === 'door' ||
    part.kind === 'drawbridge'
  ) {
    const dx = q.x - p.x,
      dz = q.z - p.z,
      side = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw));
    const forward = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
    const y = p.y + 1.35 + forward * Math.tan(p.pitch) - q.y;
    if (part.kind === 'drawbridge') {
      // The road-side action belongs to the deck, even if a door sits right behind it.
      // Let the player reach that door from the crossing, without offering to lift their footing.
      if (onBridge(footprint(c, part), part.yaw, p) && p.pitch > -0.48) return Infinity;
      if (forward > 0.19 && side < 1.48 && y > -0.74 && y < Math.max(2.4, q.h + 0.12))
        return forward * 0.042 + side * 0.4;
    }
    const opening = part.kind === 'door' ? 0.92 : 1.55;
    if (forward > 0.19 && side < opening && y > -0.74 && y < 3.49) return forward * 0.046 + side * 0.4;
  }
  // Tall, narrow furnishings should not capture the interaction through a broad sideways cone.
  const width = Math.max(q.w, q.d);
  const reach = Math.min(2.4, width * 0.49);
  const floor = q.y + Math.min(q.h * 0.5, 1.42);
  return facing(p, { ...q, y: floor }, reach);
}
export function focusPart(c: Castle, p: Player) {
  let selected: Component | undefined;
  let best = Infinity;
  for (const part of c.parts) {
    if (metres(p, absolute(c, part)) > castleRules.reach) continue;
    const score = partScore(c, p, part);
    if (score < best) {
      best = score;
      selected = part;
    }
  }
  const coreScore = facing(p, { ...c, y: c.y + 1.68 }, 1.25);
  if (coreScore < best && metres(c, p) <= castleRules.service) return;
  return selected;
}

export type FieldOption = {
  text: string;
  action?: FrontierIntent;
  route?: FrontierView['sites'][number];
  tool?:
    | 'reclaim'
    | 'rebuild'
    | 'survey'
    | 'guide'
    | 'treasure'
    | 'move'
    | 'copy'
    | 'siege'
    | 'builders'
    | 'records'
    | 'travel'
    | 'production'
    | 'service';
  cost?: number;
  warning?: string;
};
export type FieldFocus = {
  name: string;
  id: string;
  list: FieldOption[];
  target?: Component;
  hp?: number;
  maxHp?: number;
  job?: number;
};

function maintain(c: Castle, p: Player, item: Component | undefined, b?: AssaultView) {
  const options: FieldOption[] = [];
  const q = item ?? c,
    id = item?.id ?? 0;
  if (q.hp >= q.maxHp || b?.risks.includes('noRepairs')) return options;
  if (b?.combat) {
    if (!b.channel && repairReach(c, p, item)) {
      const quote = emergencyQuote(c, q);
      if (!quote.missing) return options;
      options.push({
        text: 'Repair · ' + quote.duration + ' s · up to ' + quote.cost + ' gold',
        action: { type: 'emergency', part: id, limit: quote.cost },
      });
    }
  } else {
    const { cost } = repairQuote(q);
    options.push({
      text: 'Repair',
      cost,
      action: { type: 'repair', ids: [id], confirm: true, limit: cost },
    });
  }
  return options;
}
function enhancements(part: Component) {
  const { id, tier, defense } = part;
  if (tier >= castleRules.levels) return [];
  const cost = nextTier(part);
  const branches = defense && [2, 4].includes(tier) ? upgrades({ kind: defense.kind, tier }) : undefined;
  if (branches)
    return branches.map((name, branch): FieldOption => ({
      text: name,
      cost,
      action: { type: 'upgrade', id, branch },
    }));
  return [{ text: 'Upgrade to tier ' + (tier + 1), cost, action: { type: 'upgrade' as const, id } }];
}
function pieceOptions(
  c: Castle,
  p: Player,
  profile: Profile,
  item: Component,
  seed: number,
  b?: AssaultView,
) {
  const { id, kind, defense } = item;
  const job = c.jobs.find((q) => q.part === id);
  const list: FieldOption[] = (job && !b?.combat) || item.unfinished ? [] : maintain(c, p, item, b);
  if (!item.unfinished) {
    if (['gate', 'gatehouse', 'door', 'drawbridge'].includes(kind))
      list.unshift({ text: passageAction(kind, item.open), action: { type: 'gate', id } });
    if (defense)
      list.push({
        text: 'Target · ' + priorities[defense.priority],
        action: { type: 'priority', id, priority: (defense.priority + 1) % priorities.length },
      });
    if (!b) list.unshift(...services(c, p, item, profile, seed));
    if (!b?.combat && specification(item).group === 'Production')
      list.unshift({ text: 'Check production', tool: 'production' });
  }
  if (!b?.combat) {
    if (job) list.push({ text: 'Builder queue', tool: 'builders' });
    if (!b?.risks.includes('noBuilding')) {
      if (canOrder(profile, item)) list.push({ text: 'Copy', tool: 'copy' });
      if (!job) list.push(...enhancements(item));
    }
    if (!b && !job) {
      list.push({ text: 'Move', tool: 'move' });
      list.push({
        text: 'Demolish · +' + salvage(item) + ' gold',
        action: { type: 'demolish', id, confirm: true },
        warning: 'Remove this piece permanently and recover ' + salvage(item) + ' of ' + item.cost + ' gold.',
      });
    }
  }
  return {
    id: 'piece/' + id,
    name:
      kind === 'trophy' && item.display != null
        ? maps[item.display].boss + ' trophy'
        : specification(item).name,
    list,
    target: item,
    hp: item.hp,
    maxHp: item.maxHp,
    job: job?.finish,
  };
}
function atCore(c: Castle, p: Player, b?: AssaultView): FieldFocus {
  const list = !b?.combat && c.jobs.some((q) => q.part === 0) ? [] : maintain(c, p, undefined, b);
  if (!b) list.unshift({ text: 'Prepare siege', tool: 'siege' });
  if (!b?.combat) {
    list.push({ text: 'Castle records', tool: 'records' });
    if (c.parts.some((q) => q.producedAt)) list.push({ text: 'Collect stock', action: { type: 'collect' } });
    const next = cores[c.level];
    if (next && !c.jobs.some((q) => q.part === 0) && !b?.risks.includes('noBuilding'))
      list.push({ text: 'Upgrade core', cost: next.cost, action: { type: 'upgrade', id: 0 } });
    list.push({ text: 'Builders', tool: 'builders' });
  }
  return { id: 'core/' + c.id, name: 'Castle core · Lv. ' + c.level, hp: c.hp, maxHp: c.maxHp, list };
}
function nearbyEncounter(w: FrontierView, p: Player, caches?: FrontierView['sites']): FieldFocus | undefined {
  for (const q of caches ?? []) {
    if (metres(p, q) <= roadRules.reach)
      return {
        id: 'prize/' + q.id,
        name: q.name,
        list: [{ text: 'Collect spoils', action: { type: 'plunder', site: q.id } }],
      };
  }
  for (const other of w.assaults) {
    const c = w.holdings.find((q) => q.owner === other.owner);
    if (!c || metres(c, p) > cores[c.level - 1].radius + siegeRules.joinRange || other.owner === p.id)
      continue;
    if (other.participants.length < siegeRules.defenders)
      return {
        id: 'help/' + other.id,
        name: c.name + '’s siege · Wave ' + other.wave,
        list: [
          {
            text: 'Defend castle',
            action: { type: 'reinforce', siege: other.id },
            warning:
              'Fight until the owner cashes out or the core falls. Active helpers get a personal 50% share of each wave they help clear.',
          },
        ],
      };
  }
}
function reservation(ms: number) {
  const hours = Math.floor(ms / 3600000);
  const days = Math.floor(hours / 24);
  if (days) return days + (days === 1 ? ' day' : ' days') + (hours % 24 ? ' ' + (hours % 24) + ' h' : '');
  if (hours) return hours + ' h ' + (Math.floor(ms / 60000) % 60) + ' min';
  return Math.ceil(ms / 60000) + ' min';
}

/** Reclaiming begins with an unpaid preview. The resident sign remains available on the same action row. */
function atRuins(w: FrontierView, p: Player, e: Estate): FieldFocus | undefined {
  const q = e.ruins;
  if (!q?.ruinsUntil || q.owner !== p.id || q.ruinsUntil <= w.now || metres(p, q) >= castleRules.reach)
    return;
  const list: FieldOption[] = [{ text: 'Reclaim ruins', tool: 'reclaim', cost: cores[0].cost }];
  const directions = junction(w, p, false);
  if (directions) list.push(...directions.list);
  return { id: 'ruin/' + q.id, name: 'Reserved · ' + reservation(q.ruinsUntil - w.now) + ' left', list };
}

export function fieldFocus(
  w: FrontierView,
  p: Player,
  e: Estate,
  profile: Profile,
  active?: string,
  caches?: FrontierView['sites'],
  run?: Circuit,
  mount?: number,
): FieldFocus | undefined {
  if (p.state !== 'alive') return;
  if (!active) {
    const riding = ridingFocus(w, p, e, run, mount);
    if (riding) return riding;
    if (!run) {
      const roads = marketJunction(w, p, e);
      if (roads) return roads;
    }
  }
  if (p.riding != null) return;
  const b = w.assaults.find((q) => q.id === active);
  if (b && b.owner !== p.id) return;
  if (!active) {
    const encounter = atRuins(w, p, e) ?? nearbyEncounter(w, p, caches);
    if (encounter) return encounter;
  }
  const c = e.castle;
  if (!c || metres(p, c) > cores[c.level - 1].radius)
    return b ? undefined : (explore(w, p, e) ?? junction(w, p, !c && !e.ruins));
  if (b?.combat && b.channel) {
    const target = b.channel.part ? c.parts.find((q) => q.id === b.channel!.part) : undefined;
    return {
      id: 'repairing/' + b.channel.part,
      name: 'Repairing ' + (target ? specification(target).name : 'Castle core'),
      list: [{ text: 'Stop repair', action: { type: 'emergency', part: null } }],
      target,
      hp: (target ?? c).hp,
      maxHp: (target ?? c).maxHp,
    };
  }
  const item = focusPart(c, p);
  if (item) return pieceOptions(c, p, profile, item, terrainSeed(w.land), b);
  return homeJunction(w, c, p, e, b);
}

function homeJunction(w: FrontierView, c: Castle, p: Player, e: Estate, b?: AssaultView) {
  const directions = b ? undefined : junction(w, p, false);
  if (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) > castleRules.service) return directions;
  const core = atCore(c, p, b);
  if (!b && lostLayout(e)) core.list.unshift({ text: 'Preview lost castle', tool: 'rebuild' });
  if (directions) core.list.push(...directions.list);
  return core;
}
