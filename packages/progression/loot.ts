import {
  ascendPrice,
  economy,
  salvageAmounts,
  salePrice,
  upgradePrice,
  levelPremium,
  equipmentLevel,
  rollFloor,
  senseEffects,
  signatureChance,
  sideChances,
  tierChances,
  treasure,
} from './economy';
import { curseStats } from './curses';
import { RoomId, SlotId } from './catalog';
import { random } from '../content/random';
import { pets, weapons } from '../content';
import type { Loot, Stat, Stats } from '../sim/types';
import type { Affix, Cost, CraftAction, Gear, Profile, Rune } from './types';
import {
  acceptsEffect,
  addStats,
  armorSkins,
  canonical,
  canonicalSlots,
  canPay,
  capacity,
  countStats,
  currencies,
  effects,
  formatCost,
  regions,
  runeTypes,
  sets,
  slotNames,
  statNames,
  tiers,
  ordinaryEffect,
  uniques,
  weaponSkins,
} from './catalog';

import { requireRule } from '../content/rule';
export { requireRule, RuleError } from '../content/rule';
/** Finds an entity in the caller's authorized collection or throws RuleError using the public label. */
export function findById<T extends { id: string }>(all: T[], id: string | undefined, label: string): T {
  const x = all.find((entry) => entry.id === id);
  requireRule(x, 'Unknown ' + label + '.');
  return x;
}
/**
 * Debits an affordable quote in place. Insufficient balances raise RuleError before any charge. The
 * craft operation handles sacrifices.
 */
export function pay(p: Profile, cost: Cost) {
  requireRule(canPay(p, cost), 'Requires ' + formatCost(cost) + '.');
  for (const key of currencies) if (cost[key]) p.money[key] = (p.money[key] ?? 0) - (cost[key] ?? 0);
  if (cost.material !== undefined) p.materials[cost.material] -= cost.quantity ?? 1;
  if (cost.effect !== undefined) p.effects[cost.effect]--;
}
/**
 * Remaining slots after counting gear currently in the bag. A nonpositive result sends new items to
 * overflow.
 */
export function bagSpace(p: Profile) {
  return capacity(p) - p.items.filter((i) => i.location === 'bag').length;
}
/**
 * Adds an item once the caller has resolved ownership. A full bag redirects the item to overflow,
 * preserving explicit season deliveries.
 */
export function receive(p: Profile, item: Gear, place: 'bag' | 'overflow' | 'season' = 'bag') {
  item.location = place === 'bag' && bagSpace(p) <= 0 ? 'overflow' : place;
  p.items.push(item);
}
const choose = <T>(values: T[], rand: () => number) => values[Math.floor(rand() * values.length)];
const round = (n: number) => Math.round(n * 100) / 100;
const weaponStats: Stat[] = [
  'damage',
  'speed',
  'range',
  'crit',
  'critDamage',
  'weakpoint',
  'reload',
  'magazine',
  'splash',
  'elemental',
  'bossDamage',
  'eliteDamage',
  'lifesteal',
  'execute',
  'knockback',
];
const armorStats: Stat[] = [
  'damage',
  'speed',
  'health',
  'armor',
  'move',
  'jump',
  'dodge',
  'crit',
  'critDamage',
  'weakpoint',
  'towerDamage',
  'towerRange',
  'towerSpeed',
  'towerHealth',
  'towerCost',
  'repair',
  'mana',
  'abilityDamage',
  'resource',
  'ultimate',
  'cooldown',
  'petDamage',
  'petCooldown',
  'healing',
  'elemental',
  'duration',
  'regen',
];
const relicStats: Stat[] = [
  'towerDamage',
  'towerSpeed',
  'towerRange',
  'towerHealth',
  'towerCost',
  'repair',
  'crit',
  'critDamage',
  'elemental',
  'bossDamage',
  'eliteDamage',
  'splash',
];
const lowerBetter = new Set<Stat>(['towerCost', 'cooldown', 'petCooldown']);
/** %-roll independent of level and masterwork. Discounts display as negative. */
export function quality(a: Affix): number {
  if (a.min === a.max) return 100;
  return Math.round((100 * (lowerBetter.has(a.stat) ? a.max - a.value : a.value - a.min)) / (a.max - a.min));
}
/**
 * Rounded mean roll quality in percent for gear with at least one affix. Level and masterwork bonuses
 * are excluded.
 */
export function rollQuality(gear: Gear) {
  return Math.round(gear.affixes.reduce((n, a) => n + quality(a), 0) / gear.affixes.length);
}
function affixValue(a: Affix): number {
  return round(Math.abs(a.value) * (1 + 0.2 * a.masterwork));
}
/** Displays a masterwork-adjusted percentage with cost and cooldown savings shown as reductions. */
export function affixText(a: Affix): string {
  const reduced = lowerBetter.has(a.stat);
  const name =
    (
      { towerCost: 'Build cost', cooldown: 'Ability cooldown', petCooldown: 'Pet cooldown' } as Partial<
        Record<Stat, string>
      >
    )[a.stat] ?? statNames[a.stat];
  return (reduced ? '−' : '+') + affixValue(a) + '% ' + name;
}
function roll(a: Affix, rand: () => number, floor = 0) {
  const width = a.max - a.min;
  // Preserve native ranges and the pre-overhaul stream when the full range is available.
  const ceiling = lowerBetter.has(a.stat);
  const u = rand() * (1 - floor) + (ceiling ? 0 : floor);
  a.value = round(a.min + width * u);
  if (floor && quality(a) < floor * 100) a.value = round(a.value + (ceiling ? -0.01 : 0.01));
}
function addAffix(item: Gear, rand: () => number, floor = 0) {
  const available =
    item.slot === SlotId.MainHand ? weaponStats : item.slot === SlotId.RelicI ? relicStats : armorStats;
  const stat = choose(
    available.filter(
      (s) =>
        !item.affixes.some((a) => a.stat === s) &&
        (!(s === 'reload' || s === 'magazine') || weapons[item.weapon]?.ammo),
    ),
    rand,
  );
  const rate =
    stat === 'crit' || stat === 'armor' || stat === 'execute' || stat === 'towerCost'
      ? 0.45
      : stat === 'lifesteal'
        ? 0.25
        : 1;
  const lo = round(1 * rate),
    hi = round((4.5 + 0.25 * item.tier) * rate);
  const [min, max] = lowerBetter.has(stat) ? [-hi, -lo] : [lo, hi];
  const a: Affix = { stat, value: 0, min, max, locked: false, masterwork: 0 };
  roll(a, rand, floor);
  item.affixes.push(a);
}
function fillCapacity(item: Gear, rand: () => number, floor = 0) {
  const cap = tiers[item.tier];
  while (item.affixes.length < cap.affixes) addAffix(item, rand, floor);
  while (item.effects.length < cap.effects) {
    const choices = effects
      .map((_, i) => i)
      .filter((i) => ordinaryEffect(i) && acceptsEffect(item, i) && !item.effects.includes(i));
    item.effects.push(choose(choices, rand));
  }
}
/** Level bonuses before affixes, effects and runes. Scaling slows above the normal forge limit. */
export function baseStats(item: Gear): Stats {
  const base = 1 + (Math.min(100, item.level) - 1) * 0.5 + Math.sqrt(Math.max(0, item.level - 100)) * 0.75;
  const n = base * (item.merchant?.baseFactor ?? 1);
  if (item.slot === SlotId.MainHand) return { damage: round(n) };
  if (item.slot === SlotId.RelicI) return { towerDamage: round(n) };
  if (([SlotId.Helm, SlotId.Chest, SlotId.Legs, SlotId.Boots, SlotId.Belt] as number[]).includes(item.slot))
    return { health: round(n * 0.28) };
  if (item.slot === SlotId.Necklace || item.slot === SlotId.LeftRing)
    return { abilityDamage: round(n * 0.22) };
  return { damage: round(n * 0.14), towerDamage: round(n * 0.14) };
}
/** Combines the rune family's base and per-level stats with any selected specialization. */
export function runeStats(rune: Rune): Stats {
  const type = runeTypes[rune.kind];
  const force = countStats.has(type.stat)
    ? 1
    : type.stat === 'lifesteal'
      ? 1 + rune.level * 0.2
      : type.stat === 'crit'
        ? 1 + rune.level * 0.45
        : 3 + rune.level * 0.8;
  const growth = type.scale === 'crit' || type.scale === 'execute' ? 0.28 : 0.65;
  return addStats(
    {},
    { [type.stat]: force },
    { [type.scale]: growth * rune.level },
    rune.spec < 0 ? undefined : type.specs[rune.spec]?.stats,
  );
}
/** Finds the gear holding a rune instance. Returns undefined for an unsocketed rune. */
export function socketOf(p: Profile, runeId: string): Gear | undefined {
  return p.items.find((i) => i.sockets.includes(runeId));
}
/**
 * Combines base, affix, effect and socket bonuses in order. Include the
 * seal for standalone previews. Builds resolve all seals together.
 */
export function itemStats(p: Profile, item: Gear, includeCurses = true): Stats {
  const result = baseStats(item);
  for (const a of item.affixes) addStats(result, { [a.stat]: affixValue(a) });
  for (const id of item.effects) addStats(result, effects[id].stats);
  for (const id of item.sockets) if (id) addStats(result, runeStats(findById(p.runes, id, 'rune')));
  if (includeCurses && item.merchant?.curses.length) addStats(result, curseStats([item]));
  return result;
}
/** Uses the first elemental rune in socket order, falling back to the gear's own element. */
export function resolvedElement(p: Profile, item: Gear): number {
  for (const id of item.sockets)
    if (id) {
      const el = runeTypes[findById(p.runes, id, 'rune').kind].element;
      if (el) return el;
    }
  return item.element;
}
/** Classifies binding and party eligibility. A permanent bind overrides the original party's access. */
export function tradeRule(i: Gear): 'bound' | 'party' | 'open' {
  return i.bound ? 'bound' : i.unique >= 0 || i.tier === 7 ? 'party' : 'open';
}
function bindsOnEquip(tier: number) {
  return tier === 5 || tier === 6;
}
/** Permanently binds Mythic and Ascendant equipment when equipped or raised to that tier while worn. */
export function bindEquipped(i: Gear) {
  if (bindsOnEquip(i.tier)) i.bound = true;
}
/**
 * Checks favorite, socket and binding restrictions. Party-only items require a named original
 * participant. Location is checked separately.
 */
export function canTrade(i: Gear, recipient?: string): boolean {
  const rule = tradeRule(i);
  return (
    !i.favorite &&
    !i.sockets.some(Boolean) &&
    (rule === 'open' || (rule === 'party' && !!recipient && i.party.includes(recipient)))
  );
}
/** Exclusive rarity percentages for one roll with the supplied minimum and Sense. */
export function dropOdds(difficulty: number, bonus = 0, twice = 0, minimum = 0) {
  return tierChances(difficulty, bonus, twice, minimum).map((p) => p * 100);
}

// Legacy queued receipts must resolve to exactly the same item on replay.
function oldOdds(difficulty: number, bonus: number) {
  const { legacy, oldOdds, odds, rewards } = economy;
  const growth = Math.min(1, legacy.growth + Math.max(0, difficulty) * legacy.rank);
  const modifier = 1 + Math.min(rewards.maxBonus, Math.max(0, bonus)) / 100;
  const weights = oldOdds.map(
    (chance, i) =>
      chance *
      (i === 0 ? 1 : Math.pow(growth, 1 + (i - 1) * legacy.weight)) *
      Math.pow(modifier, i / odds.modifierPower),
  );
  if (growth < 1)
    weights[0] += oldOdds
      .slice(1)
      .reduce<number>((sum, t, i) => sum + t * (1 - Math.pow(growth, 1 + i * legacy.weight)), 0);
  const sum = weights.reduce((a, b) => a + b);
  return weights.map((w) => (w * 100) / sum);
}
function rarity(chance: number[], draw: number) {
  let v = draw * 100;
  for (let i = 0; i < chance.length; i++) if ((v -= chance[i]) < 0) return i;
  return chance.length - 1;
}
/**
 * Boss unique chance in percent, including the bonus and that boss's pity counter. Fourteen misses
 * guarantee the next roll.
 */
export function uniqueChance(p: Profile, boss: number, bonus = 0, pity?: number): number {
  if (boss < 0 || boss >= uniques.length) return 0;
  return signatureChance(pity ?? p.pity[boss], bonus);
}
/**
 * Rolls one gear instance using the supplied random stream. A boss template overrides the requested
 * slot, family and minimum tier.
 */
export function rollItem(
  id: string,
  rand: () => number,
  slot: number,
  weapon: number,
  tier: number,
  level: number,
  region: number,
  unique = -1,
  party: string[] = [],
  find?: { difficulty: number; pristine: boolean },
): Gear {
  const spec = uniques[unique],
    set = spec ? -1 : Math.floor(rand() * sets.length);
  slot = spec?.slot ?? canonical(slot);
  weapon = spec?.weapon ?? (slot === SlotId.MainHand ? weapon : -1);
  const item: Gear = {
    id,
    name:
      spec?.name ??
      sets[set].name + ' ' + (slot === SlotId.MainHand ? weapons[weapon].name : slotNames[slot]),
    slot,
    weapon,
    tier: spec ? Math.max(4, tier) : tier,
    level,
    set,
    unique,
    element: spec?.element ?? (rand() < 0.22 ? 1 + Math.floor(rand() * 4) : 0),
    affixes: [],
    effects: spec ? [spec.signature] : [],
    sockets: [],
    skin: slot === SlotId.MainHand ? Math.floor(rand() * weaponSkins.length) : 0,
    favorite: false,
    bound: false,
    party: [...new Set(party)],
    location: 'bag',
    region,
  };
  fillCapacity(item, rand, find ? rollFloor(find.difficulty, find.pristine) : 0);
  const count = tiers[item.tier].sockets;
  if (count) {
    const draw =
      find && find.difficulty >= economy.gear.betterSocketsFrom ? Math.max(rand(), rand()) : rand();
    item.sockets = Array(1 + Math.floor(draw * count)).fill(null);
  }
  return item;
}
function signature(p: Profile, loot: Loot, pity?: number) {
  const rand = random(loot.seed ^ 0x552cf);
  const unique =
    loot.boss >= 0 && rand() * 100 < uniqueChance(p, loot.boss, loot.bonus, pity) ? loot.boss : -1;
  return { rand, unique };
}

/** Create one resolver per seat and mission. Reserve a successful pity roll
 * immediately, even while the item is on the floor or awaiting settlement.
 * Uncollected misses cannot increase the saved profile's chances. */
export function missionLoot(profile: () => Profile, pending?: () => readonly Loot[] | undefined) {
  const remaining = new Map<number, number>();
  return (loot?: Loot) => {
    const p = profile();
    const level = Math.max(1, ...p.heroes.filter((h) => p.deck.includes(h.id)).map((h) => h.level));
    // Gold and carrier hooks may read the current deck without reserving
    // a drop or consuming a boss guarantee.
    const boss = loot?.boss ?? -1;
    // A frontier seat spans many separate risks. The current haul is authoritative even
    // after a disconnect. A lost haul releases every reservation from that siege.
    const last =
      boss >= 0 ? pending?.()?.findLast((item) => item.boss === boss && item.roll)?.roll : undefined;
    const prior = last ? (last.signature ? 0 : last.pity + 1) : pending ? undefined : remaining.get(boss);
    const pity = boss < 0 ? 0 : (prior ?? p.pity[boss] ?? 0);
    const hit = loot && boss >= 0 && signature(p, loot, pity).unique >= 0;
    if (!pending && boss >= 0) remaining.set(boss, hit ? 0 : pity + 1);
    return { level, target: p.target, pity, ...treasure(p), ...(hit ? { signature: true as const } : {}) };
  };
}

/**
 * Reproduces a seeded drop with its original deck level, target and pity, falling back for legacy grants.
 * Settlement assigns the permanent item ID.
 */
export function previewLoot(p: Profile, loot: Loot, difficulty: number): Gear {
  const { rand, unique } = signature(p, loot, loot.roll?.pity);
  const target = loot.roll?.target ?? p.target;
  const level =
    loot.roll?.level ?? Math.max(1, ...p.heroes.filter((h) => p.deck.includes(h.id)).map((h) => h.level));
  if (loot.source) return findGear(loot, difficulty, unique, target, level);
  const slot =
    target >= 0 && rand() < economy.sense.target ? canonical(target) : choose(canonicalSlots, rand);
  const weapon =
    rand() < economy.gear.localWeapon ? loot.map % weapons.length : Math.floor(rand() * weapons.length);
  const itemLevel =
    Math.max(1, Math.min(100, Math.floor(level + rand() * 5 - 1 + loot.wave / 3 + difficulty * 1.5))) +
    (difficulty >= 6 ? Math.floor(4 * Math.sqrt(difficulty - 5)) : 0);
  return rollItem(
    loot.id,
    rand,
    slot,
    weapon,
    rarity(oldOdds(difficulty, loot.bonus), random(loot.seed)()),
    itemLevel,
    loot.map,
    unique,
    loot.party,
  );
}
// A receipt carries only the samples for this event. New hooks can add
// purposes here without consuming a draw from any of the existing purposes.
function named(seed: number, name: string) {
  for (const c of name) seed = Math.imul(seed ^ c.charCodeAt(0), 0x01000193);
  return random(seed);
}

function findGear(loot: Loot, difficulty: number, unique: number, target: number, level: number) {
  const effects = senseEffects(loot.roll?.sense, loot.roll?.strength);
  const stream = (name: string) => named(loot.seed, name);
  const draw = (name: string) => stream(name)();
  const chances = dropOdds(difficulty, loot.bonus, 0, loot.minimum);
  const base = rarity(chances, draw('rarity'));
  const twice = draw('keen') < effects.double;
  const tier = twice ? Math.max(base, rarity(chances, draw('second'))) : base;
  const pristine = draw('artisan') < effects.pristine;
  const focus = target < 0 ? -1 : canonical(target);
  const aim = draw('seek');
  const slot =
    focus >= 0 && aim < effects.target
      ? focus
      : choose(focus < 0 ? canonicalSlots : canonicalSlots.filter((s) => s !== focus), stream('slot'));
  const weapon =
    draw('local') < economy.gear.localWeapon
      ? loot.map % weapons.length
      : Math.floor(draw('weapon') * weapons.length);
  const item = rollItem(
    loot.id,
    stream('gear'),
    slot,
    weapon,
    tier,
    equipmentLevel(level, difficulty, loot.wave, draw('level')),
    loot.map,
    unique,
    loot.party,
    { difficulty, pristine },
  );
  if (pristine) item.discovery = 'Artisan · Pristine';
  else if (unique < 0 && twice)
    item.discovery =
      tier > base
        ? 'Keen Eye · ' + tiers[base].name + ' → ' + tiers[tier].name
        : 'Keen Eye · second roll kept ' + tiers[tier].name;
  else if (unique < 0 && focus >= 0 && slot === focus && aim >= economy.sense.target)
    item.discovery = 'Seeker · found ' + slotNames[slot];
  const side = secondaryRewards(loot, difficulty, unique >= 0);
  if (side.extra) item.discovery = 'Prospector · ' + side.extra;
  return item;
}

/** Reproduce the exact side rewards. Named draws isolate both chances and families. */
export function secondaryRewards(loot: Loot, difficulty: number, signature: boolean) {
  const seed = loot.secondarySeed ?? loot.seed ^ 0xda9;
  const draw = (name: string) => named(seed, name)();
  const index = (name: string, n: number) =>
    draw(name + '-local') < economy.gear.localWeapon ? loot.map % n : Math.floor(draw(name + '-kind') * n);
  const { sides } = economy;
  const base = sideChances(difficulty);
  const chance = sideChances(difficulty, senseEffects(loot.roll?.sense, loot.roll?.strength).sides);
  const extra: string[] = [];
  function wins(key: keyof typeof chance) {
    const u = draw(key);
    if (u >= chance[key]) return false;
    if (u >= base[key]) extra.push('extra ' + key);
    return true;
  }
  const materials = signature ? sides.signatureMaterials : Number(wins('material'));
  const rune = signature || wins('rune') ? index('rune', runeTypes.length) : -1;
  const egg = (signature ? draw('egg') < sides.signatureEgg : wins('egg')) ? index('egg', pets.length) : -1;
  return { materials, rune, egg, extra: extra.join(', ') };
}
/** Exact, gold-free return of a loose item. Starter gear has no salvage value. */
export function salvageYield(item: Gear) {
  return {
    material: item.region,
    ...(item.starter ? { essence: 0, quantity: 0, crystals: 0 } : salvageAmounts(item.tier)),
  };
}
/** Invalidate saved sets that depend on an item leaving this owner permanently. */
export function forgetLoadouts(p: Profile, id: string) {
  for (const h of p.heroes) h.loadouts = h.loadouts.filter((l) => !l.gear.includes(id));
}
/** A gear destruction releases socketed runes and invalidates incomplete presets. */
export function discard(p: Profile, i: Gear) {
  if (p.lastUnseal === i.id) delete p.lastUnseal;
  forgetLoadouts(p, i.id);
  p.items.splice(p.items.indexOf(i), 1);
}
/**
 * Credits the salvage yield only. The caller removes existing gear or skips inserting an automatically
 * salvaged drop.
 */
export function gainSalvage(p: Profile, i: Gear) {
  const salvage = salvageYield(i);
  p.money.essence += salvage.essence;
  p.money.crystals += salvage.crystals;
  p.materials[salvage.material] += salvage.quantity;
}
/** Rejects equipped, escrowed or favorited gear before operations that require an unlocked item. */
export function loose(i: Gear) {
  requireRule(i.location !== 'equipped' && i.location !== 'escrow', 'Unequip or withdraw this item first.');
  requireRule(!i.favorite, 'Unlock this item first.');
}
function forgeDiscount(p: Profile, i: Gear) {
  return (n: number, facility: number = RoomId.Blacksmith) =>
    Math.max(
      1,
      Math.round(
        n *
          (1 -
            p.home.rooms[facility] * economy.forge.room -
            (i.slot === SlotId.RelicI ? p.home.rooms[RoomId.DefenseWorkshop] * economy.forge.relicRoom : 0)),
      ),
    );
}
/**
 * Checks forge eligibility and returns the price and effect without mutating inventory. RuleError
 * describes a rejected operation. Affordability is checked at payment.
 */
export function previewCraft(p: Profile, a: CraftAction): { cost: Cost; description: string } {
  const i = findById(p.items, a.item, 'item'),
    index = a.option ?? -1,
    region = i.region;
  requireRule(i.location !== 'escrow', 'Withdraw this item first.');
  requireRule(!i.favorite, 'Unlock this item before modifying it.');
  const discount = forgeDiscount(p, i);
  const f = economy.forge;
  const material = (quantity = 1) => ({ material: region, quantity });
  switch (a.op) {
    case 'upgrade':
      requireRule(
        i.level < economy.gear.cap,
        'Level 100 is the forge limit. Infuse Rift equipment to exceed it.',
      );
      return {
        cost: { gold: discount(upgradePrice(i.level)), ...material() },
        description: 'Raise the base level to ' + (i.level + 1) + '. Keep all roll values.',
      };
    case 'reforge': {
      const locked = i.affixes.filter((x) => x.locked).length;
      requireRule(locked < i.affixes.length, 'Unlock at least one affix.');
      return {
        cost: {
          gold: discount(f.reforge + locked * f.lock, RoomId.ArcaneLibrary),
          essence: f.reforgeEssence + locked,
        },
        description:
          'Reroll ' +
          (i.affixes.length - locked) +
          ' unlocked values within their ranges. Rolls can go down.',
      };
    }
    case 'ascend': {
      requireRule(i.tier < 7, 'Already Divine.');
      const nextTier = i.tier + 1;
      const quote = ascendPrice(nextTier);
      const rule = tradeRule({ ...i, tier: nextTier });
      let binding = rule === 'party' ? ' Party trade only.' : '';
      if (rule === 'bound') binding = ' Remains bound.';
      else if (bindsOnEquip(nextTier)) {
        if (i.location === 'equipped') binding = ' Binds immediately while equipped.';
        else binding += ' Binds on equip.';
      }
      return {
        cost: {
          ...quote,
          gold: discount(quote.gold),
          material: region,
        },
        description:
          'Ascend to ' + tiers[nextTier].name + ' and gain an affix. Existing rolls stay.' + binding,
      };
    }
    case 'enchant':
      requireRule(index > 0 && index <= 4, 'Choose an element.');
      requireRule(i.element !== index, 'Already enchanted with this element.');
      return {
        cost: { essence: f.enchant },
        description: 'Replace the innate element. Socketed elements take precedence.',
      };
    case 'extract':
      loose(i);
      requireRule(ordinaryEffect(i.effects[index]), 'Only standard effects can be extracted.');
      return {
        cost: { consume: i.id },
        description: 'Dismantle ' + i.name + ' for ' + effects[i.effects[index]].name + '. Return all runes.',
      };
    case 'imprint': {
      requireRule(ordinaryEffect(index) && acceptsEffect(i, index), 'Incompatible effect.');
      requireRule(!i.effects.includes(index), 'Already imprinted.');
      const k = a.replace ?? 0;
      requireRule(ordinaryEffect(i.effects[k]), 'Choose a replaceable effect on Legendary or better gear.');
      return {
        cost: { effect: index, essence: f.imprint },
        description: 'Replace ' + effects[i.effects[k]].name + ' with ' + effects[index].name + '.',
      };
    }
    case 'unlock':
      requireRule(i.sockets.length < tiers[i.tier].sockets, 'No socket capacity. Ascend first.');
      return {
        cost: { gold: discount(f.unlock), essence: f.unlockEssence },
        description: 'Open socket ' + (i.sockets.length + 1) + ' of ' + tiers[i.tier].sockets + '.',
      };
    case 'masterwork':
      requireRule(i.affixes[index] && i.affixes[index].masterwork < 3, 'Choose an affix below rank three.');
      return {
        cost: {
          crystals: 1 + i.affixes[index].masterwork,
          gold: discount(f.masterwork),
          ...material(f.masterMaterials),
        },
        description: 'Gain 20% of this roll. Permanently bind this item.',
      };
    case 'transmog':
      requireRule(
        i.slot === SlotId.MainHand
          ? !!weaponSkins[index]
          : p.cosmetics.includes(index) && !!armorSkins[index],
        'Unknown or locked appearance.',
      );
      requireRule(index !== i.skin, 'Already wearing that style.');
      return {
        cost: { gold: f.transmog },
        description:
          'Apply ' +
          (i.slot === SlotId.MainHand ? weaponSkins[index] : armorSkins[index]) +
          ' without changing stats.',
      };
    case 'salvage':
      return salvageQuote(i);
    case 'infuse':
      return infusionQuote(p, i, a.sacrifice);
  }
}
function salvageQuote(i: Gear) {
  loose(i);
  const y = salvageYield(i);
  const gains = [
    y.essence + ' Essence',
    y.crystals + ' Rift Crystals',
    y.quantity + ' ' + regions[i.region],
  ].join(', ');
  return {
    cost: { consume: i.id },
    description:
      'Dismantle ' +
      i.name +
      '. Return all runes. ' +
      (i.starter ? 'No resources for starter equipment.' : 'Gain ' + gains + '.'),
  };
}
function infusionQuote(p: Profile, i: Gear, sacrifice?: string) {
  const other = findById(p.items, sacrifice, 'sacrifice');
  loose(other);
  requireRule(other.level > i.level, 'Choose a higher-level sacrifice.');
  requireRule(other.slot === i.slot, 'Choose matching equipment.');
  requireRule(!other.starter, 'Starter items cannot be sacrificed.');
  // A donor must not bypass the high-rarity level premium or create
  // resale profit at low tiers, even after a perfect reforge.
  const floor = (level: number) =>
    i.tier >= economy.storage.protectFrom
      ? levelPremium(i.tier, level, i.slot === SlotId.RelicI)
      : salePrice(i.tier, level, 100, tiers[i.tier].sockets);
  const gold = Math.max(forgeDiscount(p, i)(economy.forge.infuse), floor(other.level) - floor(i.level));
  return {
    cost: { gold, essence: economy.forge.infuseEssence, consume: other.id },
    description:
      'Destroy ' +
      other.name +
      ' to raise ' +
      i.name +
      ' to level ' +
      other.level +
      '. Preserve all rolls and return runes.',
  };
}
/**
 * Revalidates the quote, charges the profile and applies the operation in place. Use the supplied
 * random stream for rerolls and new affixes.
 */
export function craft(p: Profile, a: CraftAction, rand: () => number) {
  const { cost } = previewCraft(p, a);
  const item = findById(p.items, a.item, 'item'),
    index = a.option ?? -1;
  if (a.op === 'salvage' && item.tier >= economy.storage.protectFrom)
    requireRule(a.confirmTier === item.tier, 'Confirm this high rarity item separately.');
  pay(p, cost);
  switch (a.op) {
    case 'upgrade':
      item.level++;
      break;
    case 'reforge':
      for (const affix of item.affixes) if (!affix.locked) roll(affix, rand);
      break;
    case 'ascend':
      item.tier++;
      fillCapacity(item, rand);
      if (item.location === 'equipped') bindEquipped(item);
      break;
    case 'enchant':
      item.element = index;
      break;
    case 'extract':
      p.effects[item.effects[index]]++;
      discard(p, item);
      break;
    case 'imprint':
      item.effects[a.replace ?? 0] = index;
      break;
    case 'unlock':
      item.sockets.push(null);
      break;
    case 'masterwork':
      item.bound = true;
      item.affixes[index].masterwork++;
      break;
    case 'transmog':
      item.skin = index;
      break;
    case 'salvage':
      gainSalvage(p, item);
      discard(p, item);
      break;
    case 'infuse': {
      const other = findById(p.items, a.sacrifice, 'sacrifice');
      item.level = other.level;
      // A sacrifice cannot launder restricted power into a market listing.
      if (tradeRule(other) !== 'open') item.bound = true;
      discard(p, other);
      break;
    }
  }
}
