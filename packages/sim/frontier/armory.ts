import { DefenseId, defenses } from '../../content';
import type { Component, Castle } from '../../content/frontier/estate';
import { type DefenseLink, castleRules } from '../../content/frontier/rules';
import { absolute } from '../../content/frontier/placement';
import type { EstateAccount } from '../../progression/types';
import { requireRule } from '../../content/rule';
import { buildPrice } from '../build';
import { towerForm, towerStats, evolve } from '../defenses';
import { applyGrowth } from '../party';
import type { HeroBuild } from '../types';
import type { Structure, Member } from '../arena';

/** Look up the actual builder, including heroes outside the active deck. An unequipped tool gets
 * its native skills and proficiency without borrowing a relic from a different defense slot. */
export function blueprintTool(profile: EstateAccount, link: DefenseLink, deck: HeroBuild[]) {
  const { source, tool } = profile.tool(link.hero, link.kind);
  applyGrowth(source);
  const imprint = towerStats(source, tool, deck);
  const price = Math.ceil(buildPrice(tool.id, imprint.stats.towerCost) * castleRules.defenseRate);
  return { imprint, price };
}

/** Freeze the placement contribution, then replay the same upgrade path as a mission tower. */
export function weaponAt(c: Castle, p: Component, id: number) {
  const link = p.defense!;
  const { stats, element, twist, power } = p.imprint!;
  const point = { ...absolute(c, p), yaw: p.yaw, surface: link.surface };
  const weapon = {
    view: towerForm(id, c.owner, link.hero, point, p.cost, link.kind, stats, element, twist),
    stats: { ...stats },
    ...(twist && { twist: { ...twist } }),
    ...(power !== undefined && { power }),
  };
  if (power !== undefined) weapon.view.power = power;
  for (let tier = 1; tier < p.tier; tier++)
    evolve(weapon, tier === 2 ? link.branch : tier === 4 ? link.evolution : undefined);
  weapon.view.priority = link.priority;
  weapon.view.hp = p.hp;
  return weapon;
}

/** Preserve existing damage when upgrading a support tower with a different final health multiplier. */
export function refit(c: Castle, p: Component, branch?: number) {
  const link = p.defense!;
  if (p.tier === 3) link.branch = branch!;
  if (p.tier === 5) link.evolution = branch!;
  return weaponAt(c, p, 0).view.maxHp;
}

/** New towers start at tier one, even when a malicious command includes upgrade fields. */
export function freshLink(value: Pick<DefenseLink, 'kind' | 'hero' | 'surface'>): DefenseLink {
  const { kind, hero, surface } = value;
  requireRule(defenses[kind], 'Unknown defense.');
  return { hero, kind, surface, priority: kind === DefenseId.DroneNest ? 4 : 0, branch: -1, evolution: -1 };
}

/** Attach a completed tower to the siege, never the active hero's current defense slot. */
export function attach(c: Castle, p: Component, owner: Member, id: number, due: number): Structure {
  return { ...weaponAt(c, p, id), owner, due, boost: 0, expires: 0 };
}
