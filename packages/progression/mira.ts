import { weapons } from '../content';
import { random } from '../content/random';
import { canonicalSlots, merchantLevel, regions, SlotId, stallPrice } from './catalog';
import { appraisalPrice, economy, salePrice } from './economy';
import { discard, findById, pay, receive, requireRule, rollItem, rollQuality } from './loot';
import { protectedGear, selection } from './recycle';
import type { Source } from './profile';
import type { Action, Cost, Gear, Profile } from './types';

const cfg = economy.mira;
const day = (now: number) => Math.floor(now / cfg.day);

/** Full appraisal before discounts. Only actual sockets count. */
export function appraise(i: Gear) {
  return appraisalPrice(i.tier, i.level, rollQuality(i), i.sockets.length, i.slot === SlotId.RelicI);
}

/** Explain each part of the price using the same rounding and forge premium as the quote. */
export function breakdown(i: Gear) {
  const score = rollQuality(i);
  const { price, base, storage } = economy;
  const total = appraise(i);
  const levelPremium = total - appraisalPrice(i.tier, 1, score, i.sockets.length, i.slot === SlotId.RelicI);
  return {
    total,
    base: base[i.tier],
    score,
    quality: price.qualityFloor + (price.qualityScale * score) / 100,
    sockets: 1 + i.sockets.length * price.socket,
    growth: i.tier < storage.protectFrom ? 1 + (i.level - 1) * price.perLevel : 1,
    forge: i.tier >= storage.protectFrom ? levelPremium : 0,
  };
}

/** What Mira will pay, ignoring restrictions. Confirm eligibility with saleBlock. */
export function offerPrice(i: Gear) {
  return salePrice(i.tier, i.level, rollQuality(i), i.sockets.length);
}

/** Reasons visible in the marketplace are identical to the server's restrictions. */
export function saleBlock(p: Profile, item: Gear, bulk = false) {
  if (item.merchant) return 'Return sealed gear to Vesper';
  if (bulk && item.tier >= economy.storage.protectFrom) return 'Sell separately with confirmation';
  return protectedGear(p, item);
}

/** Sell one confirmed high rarity or a batch of standard gear as a single operation. */
export function sell(p: Profile, a: Extract<Action, { type: 'sell' }>) {
  const items = selection(p, a);
  let gold = 0;
  for (const item of items) {
    const reason = saleBlock(p, item, items.length > 1);
    requireRule(!reason, reason);
    gold += offerPrice(item);
  }
  for (const item of items) discard(p, item);
  p.money.gold += gold;
}

function stockTier(u: number) {
  for (const [tier, weight] of cfg.weights.entries()) if ((u -= weight) < 0) return tier;
  return cfg.weights.length - 1;
}

/** Only a fresh server draw can refresh the eight current rolls. A victory
 * does not reset or consume the once-per-UTC-day manual refresh. */
export function stockMira(p: Profile, ctx: Source, manual = false) {
  const refreshed = p.mira?.refreshed;
  if (manual) requireRule(refreshed !== day(ctx.now), 'Stock already refreshed today.');
  const seed = Math.floor(ctx.merchant() * 2 ** 32);
  const rand = random(seed);
  const level = merchantLevel(p);
  const special = rand() < cfg.legendaryChance ? Math.floor(rand() * cfg.stock) : -1;
  const stock = Array.from({ length: cfg.stock }, (_, n) => {
    const slot = canonicalSlots[Math.floor(rand() * canonicalSlots.length)];
    const weapon = Math.floor(rand() * weapons.length);
    const tier = special === n ? economy.storage.protectFrom : stockTier(rand());
    return rollItem(ctx.uuid(), rand, slot, weapon, tier, level, 0);
  });
  const used = manual && p.mira ? day(ctx.now) : refreshed;
  p.mira = { seed, stock, ...(used !== undefined ? { refreshed: used } : {}) };
}

function current(p: Profile, a: { revision: number }) {
  requireRule(p.revision === a.revision, 'Offer changed. Review it again.');
}

/** Request personal stock, including first visits by older profiles. */
export function restock(p: Profile, a: Extract<Action, { type: 'restock' }>, ctx: Source) {
  current(p, a);
  requireRule(p.heroes.length, 'Recruit a hero before shopping.');
  stockMira(p, ctx, true);
}

/** Reserve one visible offer. Nothing is debited or rerolled by opening the case or pinning it. */
export function display(p: Profile, a: Extract<Action, { type: 'display' }>, ctx: Source) {
  current(p, a);
  requireRule(
    p.heroes.length && a.level <= merchantLevel(p) && a.level >= 1,
    'Choose a level your roster has reached.',
  );
  requireRule(
    a.tier >= economy.storage.protectFrom && a.tier < economy.base.length && canonicalSlots.includes(a.slot),
    'Choose a display case tier and slot.',
  );
  if (a.slot === SlotId.MainHand)
    requireRule(a.weapon !== undefined && weapons[a.weapon], 'Choose a weapon.');
  if (p.display) {
    requireRule(p.caseDay !== day(ctx.now), 'You already changed the display case today.');
    p.caseDay = day(ctx.now);
  }
  const item = rollItem(ctx.uuid(), ctx.merchant, a.slot, a.weapon ?? -1, a.tier, a.level, 0);
  const price: Cost = { gold: appraise(item) };
  if (a.tier === economy.base.length - 1) price.shards = economy.forge.divineShards;
  p.display = { item, price, pinned: false };
}

/** The item ID prevents a stale pin from applying to a different display. */
export function pin(p: Profile, a: Extract<Action, { type: 'pin' }>) {
  requireRule(p.display && p.display.item.id === a.item, 'The display case changed.');
  p.display.pinned = a.pinned;
}

/** Check the locked offer and debit once. A purchased item is removed before it can be sold again. */
export function purchaseMira(p: Profile, a: Extract<Action, { type: 'purchase' }>) {
  current(p, a);
  if (p.display?.item.id === a.item) {
    pay(p, p.display.price);
    receive(p, p.display.item);
    delete p.display;
    return;
  }
  const stock = p.mira?.stock ?? [];
  const item = findById(stock, a.item, 'stock item');
  pay(p, { gold: stallPrice(p, appraise(item), item.slot === SlotId.MainHand) });
  stock.splice(stock.indexOf(item), 1);
  receive(p, item);
}

/** Exchange only regional materials, measured in whole units received. */
export function exchange(p: Profile, a: Extract<Action, { type: 'exchange' }>) {
  current(p, a);
  requireRule(a.from !== a.to && regions[a.from] && regions[a.to], 'Choose two different regions.');
  requireRule(Number.isSafeInteger(a.quantity) && a.quantity > 0, 'Choose a positive quantity.');
  pay(p, { material: a.from, quantity: a.quantity * cfg.exchange });
  p.materials[a.to] += a.quantity;
}
