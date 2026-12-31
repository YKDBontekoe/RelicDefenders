import type { Profile } from '../../../packages/progression/types';
import type { Blueprint, Castle, Estate } from '../../../packages/content/frontier/estate';
import type { Point } from '../../../packages/content/layout';
import { specification, type Design } from '../../../packages/content/frontier/rules';
import { purchasePrice } from '../../../packages/content/frontier/economy';
import { BuildingSite } from '../../../packages/content/frontier/placement';
import { canOrder, towerQuote, type Projection } from './fieldPlacement';

export function replacement(piece: Design, profile: Profile) {
  const link = piece.defense;
  if (!canOrder(profile, piece)) return;
  return purchasePrice(piece, link ? towerQuote(profile, link).unit : undefined);
}
export function quotePlan(plan: Blueprint, profile: Profile) {
  const cache = new Map<string, number>();
  const quantities = new Map<string, number>();
  let price = 0,
    seconds = 0,
    unavailable = '';
  for (const piece of plan.pieces) {
    const key = piece.kind + '-' + piece.defense?.kind + '-' + piece.defense?.hero + '-' + piece.tier;
    const name = specification(piece).name;
    const cost = cache.get(key) ?? replacement(piece, profile);
    if (cost == null) unavailable = name;
    else {
      cache.set(key, cost);
      price += cost;
    }
    quantities.set(name, (quantities.get(name) ?? 0) + 1);
    seconds += specification(piece).seconds * piece.tier;
  }
  return { price, seconds, unavailable, quantities: [...quantities] };
}

/** A voluntarily cleared courtyard still offers the ordinary siege actions first. */
export function lostLayout(e: Estate) {
  if (!e.history.records[0]?.lost || e.castle?.parts.length) return;
  if (e.beforeSiege?.pieces.length) return e.beforeSiege;
  if (e.auto?.pieces.length) return e.auto;
}

/** Show a duplicated pre-siege design once. An empty retry leaves only the auto copy. */
export function availablePlans(e: Estate) {
  const active = e.beforeSiege && lostLayout(e) === e.beforeSiege ? undefined : e.auto;
  return [e.beforeSiege, active, ...e.plans].filter((q): q is Blueprint => !!q?.pieces.length);
}

export function rebuildIssue(
  c: Castle | undefined,
  plan: Blueprint,
  profile: Profile,
  price: number,
  unavailable: string,
) {
  if (!c) return 'Establish a core first.';
  if (c.parts.length) return 'Rebuild on an empty site.';
  if (c.level < plan.level) return 'Requires a level ' + plan.level + ' core.';
  if (unavailable) return 'Unlock the source of ' + unavailable + ' first.';
  return price > profile.money.gold ? 'Not enough gold.' : '';
}

/** Use the same order, support and personal clearance checks as the construction transaction. */
export function projectRebuild(
  seed: number,
  e: Estate,
  p: Point,
  profile: Profile,
): (Projection & { planId: 'preSiege' | 0 }) | undefined {
  const c = e.castle,
    plan = lostLayout(e);
  if (!c || !plan) return;
  const { price, unavailable } = quotePlan(plan, profile);
  let issue = rebuildIssue(c, plan, profile, price, unavailable);
  if (!issue) issue = new BuildingSite(seed, c).rebuildOrder(plan.pieces, p).issue;
  return {
    core: c,
    planId: plan === e.beforeSiege ? 'preSiege' : 0,
    level: c.level,
    rebuilding: true,
    valid: !issue,
    issue,
    staged: plan.pieces,
    cost: unavailable ? 0 : price,
  };
}
