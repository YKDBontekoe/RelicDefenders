import { weapons } from '../content';
import { canonicalSlots, SlotId, tiers } from './catalog';
import { curses, compatibleCurse } from './curses';
import { bagSpace, discard, findById, loose, pay, receive, requireRule, rollItem } from './loot';
import type { Source } from './profile';
import type { Action, Gear, Profile } from './types';

/** Stable seal types. Random gear can be any canonical slot including
 * capes, leg armor and defense relics. Targeting a slot costs more. */
export const categories = [
  { name: 'Any equipment', slots: canonicalSlots, price: 0.75 },
  { name: 'Weapon', slots: [SlotId.MainHand], price: 1.15 },
  { name: 'Helm', slots: [SlotId.Helm], price: 1 },
  { name: 'Chest armor', slots: [SlotId.Chest], price: 1 },
  { name: 'Gloves', slots: [SlotId.Gloves], price: 1 },
  { name: 'Boots', slots: [SlotId.Boots], price: 1 },
  { name: 'Accessory', slots: [SlotId.Necklace, SlotId.LeftRing, SlotId.Belt], price: 1 },
  { name: 'Defense relic', slots: [SlotId.RelicI], price: 1.15 },
];

/** Prices are in earned gold. Each band sets the range relative to the
 * highest level in the roster. The forge limit protects high Rift drops. */
export const seals = [
  { name: 'Wax', min: -5, max: 0, cap: 95, base: 110, perLevel: 3 },
  { name: 'Silver', min: 1, max: 3, cap: 99, base: 175, perLevel: 5 },
  { name: 'Obsidian', min: 4, max: 7, cap: 100, base: 275, perLevel: 8 },
];

/** Stable outcome IDs, weights in tenths of a percent. Each row sets an
 * inclusive rarity range, affix value scale, curse count and buyback rate. */
export const outcomes = [
  { name: 'Ruined', weight: 150, low: 0, high: 0, scale: 0.22, curses: 0, buyback: 0.08 },
  { name: 'Unfortunate', weight: 250, low: 0, high: 1, scale: 0.65, curses: 0, buyback: 0.14 },
  { name: 'Ordinary', weight: 300, low: 1, high: 2, scale: 1, curses: 0, buyback: 0.22 },
  { name: 'Fortunate', weight: 180, low: 2, high: 3, scale: 1.1, curses: 0, buyback: 0.29 },
  { name: 'Exceptional', weight: 90, low: 3, high: 4, scale: 1.25, curses: 1, buyback: 0.38 },
  { name: 'Forbidden', weight: 25, low: 4, high: 5, scale: 1.4, curses: 2, buyback: 0.49 },
  { name: 'Divine', weight: 5, low: 5, high: 7, scale: 1.6, curses: 2, buyback: 0.6 },
];

/** Verify the economy before allowing any roll. Invalid tables must not
 * leave a gap that silently awards the last tier. */
export function validateMerchant() {
  requireRule(outcomes.reduce((sum, o) => sum + o.weight, 0) === 1000, 'Seal probabilities must total 100%.');
  for (const o of outcomes)
    requireRule(
      Number.isInteger(o.weight) &&
        o.weight > 0 &&
        tiers[o.low] &&
        tiers[o.high] &&
        o.low <= o.high &&
        o.scale > 0 &&
        o.scale <= 2 &&
        o.buyback >= 0 &&
        o.buyback < 1 &&
        Number.isInteger(o.curses) &&
        o.curses >= 0 &&
        o.curses <= 2,
      'Invalid seal outcome.',
    );
  for (const [id, c] of curses.entries()) {
    const values = Object.values(c.stats);
    requireRule(
      values.every(Number.isFinite) &&
        values.some((v) => v > 0) &&
        values.some((v) => v < 0) &&
        curses.some((_, other) => compatibleCurse([id], other)),
      'Invalid cursed modifier.',
    );
  }
  for (const c of categories)
    requireRule(
      c.price > 0 && c.slots.length && c.slots.every((s) => canonicalSlots.includes(s)),
      'Invalid seal category.',
    );
  for (const b of seals) requireRule(b.base >= 50 && b.perLevel > 0 && b.min <= b.max, 'Invalid seal price.');
}

/** Public offer. The exact gear, quality and curse draws only happen
 * after the server has locked and checked the authenticated profile. */
export function sealQuote(p: Profile, category: number, band: number) {
  const c = categories[category],
    b = seals[band];
  requireRule(c && b, 'Unknown merchant offer.');
  const level = Math.max(1, ...p.heroes.map((h) => h.level));
  const cap = (n: number) => Math.max(1, Math.min(b.cap, n));
  const price = Math.ceil(c.price * (b.base + level * b.perLevel));
  const request: Extract<Action, { type: 'unseal' }> = {
    type: 'unseal',
    category,
    band,
    revision: p.revision,
    price,
  };
  return { request, min: cap(level + b.min), max: cap(level + b.max) };
}

/** Resolve one uniform draw in [0,1) against the published outcome table. */
export function sealOutcome(roll: number) {
  let n = Math.floor(roll * 1000);
  requireRule(n >= 0 && n < 1000, 'Invalid seal draw.');
  return outcomes.findIndex((o) => (n -= o.weight) < 0);
}

const draw = (rand: Source['rand'], values: number[]) => values[Math.floor(rand() * values.length)];
const scaleRoll = (n: number, k: number) => Math.round(n * k * 100) / 100;

/** Apply one server quote to a locked profile. The surrounding transaction
 * persists the item, gold ledger and request receipt together. */
export function unseal(p: Profile, a: Extract<Action, { type: 'unseal' }>, ctx: Source) {
  const { request, min, max } = sealQuote(p, a.category, a.band);
  requireRule(p.heroes.length, 'Recruit a hero before buying equipment.');
  requireRule(
    a.price === request.price && a.revision === request.revision,
    'Offer changed. Check the current price.',
  );
  requireRule(bagSpace(p) > 0, 'Bag full. Free a slot before buying a seal.');
  pay(p, { gold: request.price });
  const rand = ctx.rand,
    outcome = sealOutcome(rand()),
    spec = outcomes[outcome];
  const slot = draw(rand, categories[a.category].slots);
  const tier = spec.low + Math.floor(rand() * (1 + spec.high - spec.low));
  const level = min + Math.floor(rand() * (1 + max - min));
  const item = rollItem(ctx.uuid(), rand, slot, Math.floor(rand() * weapons.length), tier, level, 0);
  for (const affix of item.affixes) {
    affix.min = scaleRoll(affix.min, spec.scale);
    affix.max = scaleRoll(affix.max, spec.scale);
    affix.value = scaleRoll(affix.value, spec.scale);
  }
  const ids: number[] = [];
  while (ids.length < spec.curses) {
    const choices = curses.flatMap((_, i) => (compatibleCurse(ids, i) ? [i] : []));
    ids.push(draw(rand, choices));
  }
  item.bound = true;
  item.merchant = {
    outcome,
    category: a.category,
    band: a.band,
    price: a.price,
    curses: ids,
    baseFactor: Math.min(1, spec.scale),
  };
  receive(p, item);
  p.lastUnseal = item.id;
}

/** Buyback uses the actual purchase cost. Forging never raises this cap. */
export function resale(item: Gear) {
  const seal = item.merchant;
  return seal ? Math.floor(seal.price * outcomes[seal.outcome].buyback) : 0;
}

/** Buy back one unprotected bag item at the stall. No socketed runes or
 * saved builds can be lost through a sale. */
export function vend(p: Profile, a: Extract<Action, { type: 'vend' }>) {
  const item = findById(p.items, a.item, 'equipment');
  loose(item);
  requireRule(item.merchant && item.location === 'bag', 'Choose a seal purchase in your bag.');
  requireRule(!item.sockets.some(Boolean), 'Remove socketed runes before selling.');
  requireRule(
    !p.heroes.some((h) => h.loadouts.some((l) => l.gear.includes(item.id))),
    'Remove this item from saved builds before selling.',
  );
  p.money.gold += resale(item);
  discard(p, item);
}
