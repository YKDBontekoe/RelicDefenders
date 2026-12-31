import { modes, battlefield, ModeId, ModifierId } from '../content';
import { assault, rank, wavePlan } from '../content/assault';
import type { Profile, Sense } from './types';

/**
 * One set of economic inputs for the mission, progression, quotes, map and simulation.
 * Ranks are Normal through Rift. Rates are fractions unless explicitly percentages.
 * Rare rates below are BEFORE chest and boss guarantees. The last four entries
 * are exclusive probabilities, so a Mythic never also counts as a Legendary.
 */
export const economy = {
  ranks: [
    {
      density: 1,
      target: [35, 45],
      income: 3000,
      mission: 3200,
      floor: 0,
      common: 0.65,
      rare: 0.042,
      epic: 0.009,
      high: [0.00654, 0.000754, 0.000045, 0.0000025],
    },
    {
      density: 1.25,
      target: [45, 55],
      income: 5000,
      mission: 5250,
      floor: 0,
      common: 0.52,
      rare: 0.141,
      epic: 0.032,
      high: [0.0101, 0.00141, 0.000135, 0.000006],
    },
    {
      density: 1.5,
      target: [55, 70],
      income: 8000,
      mission: 7650,
      floor: 0.1,
      common: 0.41,
      rare: 0.239,
      epic: 0.053,
      high: [0.0145, 0.00193, 0.000202, 0.0000202],
    },
    {
      density: 1.85,
      target: [70, 90],
      income: 12000,
      mission: 9500,
      floor: 0.2,
      common: 0.31,
      rare: 0.344,
      epic: 0.078,
      high: [0.0188, 0.00276, 0.000313, 0.0000313],
    },
    {
      density: 2.15,
      target: [90, 120],
      income: 18000,
      mission: 12750,
      floor: 0.3,
      common: 0.22,
      rare: 0.468,
      epic: 0.11,
      high: [0.024, 0.0038, 0.00044, 0.000049],
    },
    {
      density: 2.15,
      target: [90, 120],
      income: 18000,
      mission: 13900,
      floor: 0.3,
      common: 0.16,
      rare: 0.55,
      epic: 0.135,
      high: [0.0294, 0.00496, 0.000613, 0.0000706],
    },
    {
      density: 2.15,
      target: [90, 120],
      income: 18000,
      mission: 14500,
      floor: 0.3,
      common: 0.155,
      rare: 0.554,
      epic: 0.14,
      high: [0.0281, 0.00474, 0.000585, 0.0000675],
    },
  ],
  kill: { normal: 0.035, opening: 0.0385, elite: 0.16, essence: 0.08, partyExponent: 0.43 },
  chest: { bronze: 2, silver: 1, gold: 1, victory: 3, victoryBonus: 30, cacheBonus: 35, waveBonus: 2 },
  boss: {
    count: 3,
    base: 8,
    increment: 2,
    pity: 15,
    chanceCap: 95,
    bonusCap: 300,
    echo: 50,
    hunt: 20,
    essence: 10,
    crystals: 1,
    hardCrystals: 2,
    crystalFrom: 2,
    shards: [0, 0, 0, 0, 1, 2, 2],
  },
  carrier: { count: 4, firstWave: 2, reach: 2.6, endlessWindow: 5 },
  rewards: {
    waveEssence: 3,
    victoryEssence: 15,
    secretEssence: 12,
    modifier: 10,
    danger: 20,
    featured: 15,
    daily: 20,
    valor: 3,
    dailyValor: 5,
    maxBonus: 300,
  },
  sides: {
    rune: 0.06,
    egg: 0.02,
    material: 0.4,
    signatureRunes: 1,
    signatureEgg: 0.4,
    signatureMaterials: 3,
  },
  gear: {
    cap: 100,
    riftRate: 4,
    riftLimit: 40,
    betterSocketsFrom: 3,
    levelRange: 5,
    levelStart: -1,
    waveDivisor: 3,
    difficultyLevels: 1.5,
    localWeapon: 0.5,
  },
  odds: { modifierPower: 5, chaosFrom: 4, twinsFrom: 5, modifiers: 5 },
  legacy: {
    growth: 0.53,
    rank: 0.094,
    weight: 0.45,
    rune: 0.17,
    egg: 0.06,
    material: 1,
  },
  oldOdds: [10, 25, 35, 20, 8, 1.8, 0.19, 0.01],
  sense: {
    default: 'keen',
    maximum: 100,
    keen: 0.25,
    target: 0.55,
    seeker: 0.75,
    pristine: 0.25,
    pristineFloor: 0.5,
    prospector: 0.5,
  },
  base: [12, 26, 52, 120, 2500, 20000, 75000, 270000],
  sell: { share: 0.2, high: [120, 400, 1200, 4000] },
  price: {
    qualityFloor: 0.7,
    qualityScale: 0.6,
    socket: 0.05,
    perLevel: 0.03,
    marketMin: 0.25,
    marketMax: 4,
    marketPairs: 3,
    marketDays: 30,
    history: 2000,
    similarLevels: 10,
  },
  forge: {
    ascendGold: [0, 50, 100, 150, 2150, 14000, 50000, 180000],
    ascendMaterials: [0, 1, 2, 3, 10, 25, 50, 100],
    ascendCrystals: [0, 0, 0, 0, 2, 8, 20, 50],
    divineShards: 30,
    upgrade: 12,
    upgradePerLevel: 2,
    reforge: 20,
    lock: 10,
    reforgeEssence: 2,
    unlock: 30,
    unlockEssence: 8,
    enchant: 12,
    imprint: 18,
    masterwork: 100,
    masterMaterials: 2,
    transmog: 10,
    infuse: 25,
    infuseEssence: 5,
    room: 0.06,
    relicRoom: 0.04,
    roomCap: 3,
  },
  salvage: { tierBase: 1, materialDivisor: 2, crystalFrom: 4 },
  trade: { winCount: 1, roomFee: 1, baseFee: 5 },
  mira: {
    stock: 8,
    legendaryChance: 0.15,
    weights: [0.1, 0.4, 0.35, 0.15],
    room: 0.1,
    egg: 90,
    petGear: 55,
    petEssence: 5,
    accessoryValor: 4,
    armorPrices: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 25, 40, 60],
    commission: 2,
    exchange: 3,
    day: 86400000,
  },
  storage: {
    bag: 120,
    vault: 20,
    overflow: 400,
    batch: 200,
    pickup: 24,
    protectFrom: 4,
    receipts: 96,
    history: 520,
  },
  start: { money: { gold: 400, essence: 60, crystals: 2, valor: 8, shards: 0 }, material: 3 },
  /** Most cores a player can keep, shards for a second copy of a named core, shards per grade for
   * breaking one down or losing it in a fight, and the price of one reroll. */
  cores: {
    limit: 120,
    echo: 60,
    scrap: [2, 4, 8, 15, 30],
    shatter: [1, 2, 4, 7, 12],
    reroll: [2, 3, 5, 8, 12],
  },
  rooms: { gold: 80, essence: 15, rune: 20, laboratory: 3 },
  vesper: {
    random: 0.75,
    standard: 1,
    premium: 1.15,
    seals: [
      { name: 'Wax', min: -5, max: 0, cap: 95, base: 110, perLevel: 3 },
      { name: 'Silver', min: 1, max: 3, cap: 99, base: 175, perLevel: 5 },
      { name: 'Obsidian', min: 4, max: 7, cap: 100, base: 275, perLevel: 8 },
    ],
    outcomes: [
      { name: 'Ruined', weight: 150, low: 0, high: 0, scale: 0.22, curses: 0, buyback: 0.08 },
      { name: 'Unfortunate', weight: 250, low: 0, high: 1, scale: 0.65, curses: 0, buyback: 0.14 },
      { name: 'Ordinary', weight: 300, low: 1, high: 2, scale: 1, curses: 0, buyback: 0.22 },
      { name: 'Fortunate', weight: 180, low: 2, high: 3, scale: 1.1, curses: 0, buyback: 0.29 },
      { name: 'Exceptional', weight: 90, low: 3, high: 4, scale: 1.25, curses: 1, buyback: 0.38 },
      { name: 'Forbidden', weight: 25, low: 4, high: 5, scale: 1.4, curses: 2, buyback: 0.49 },
      { name: 'Exalted', weight: 5, low: 5, high: 6, scale: 1.6, curses: 2, buyback: 0.6 },
    ],
  },
  challenges: {
    daily: 15,
    weekly: 200,
    dayReward: { gold: 45, essence: 8, valor: 2 },
    weekReward: { gold: 180, essence: 35, crystals: 2, valor: 6 },
    milestone: { gold: 60, valor: 4, essence: 10 },
  },
  hours: [
    [0.5, 1],
    [2, 3],
    [5, 8],
    [12, 20],
  ],
  mission: {
    perMode: [1, 1.2, 0.985, 1.08, 1.04, 1, 1.18, 0, 0.975, 1.24],
    prep: 20,
    kills: 0.12,
    early: 0.24,
    late: 1.3,
    finish: 0.23,
    bonusScale: 0.002,
    maxBonus: 0.15,
    portal: 0.03,
    mentorValor: 1,
    riftStep: 0.012,
    riftMax: 0.15,
  },
  study: {
    transition: 40,
    prep: 20,
    pickup: 0.85,
    decision: 1.5,
    batch: 6,
    autoThrough: 1,
    craftShare: 0.5,
    level: [1, 20, 40, 65, 85, 100, 100],
    worn: [
      [1, 1],
      [20, 2],
      [40, 3],
      [65, 4],
      [100, 5],
    ],
    samples: 100000,
    prices: 2048,
  },
} as const;

/** Clamp numbered Rifts to the final probability band. */
export const balance = (difficulty: number) =>
  economy.ranks[Math.min(economy.ranks.length - 1, Math.max(0, difficulty))];

/** All hooks receive the same frozen fraction of maximum strength. */
interface Hooks {
  name: string;
  description: string;
  rarity?: (power: number) => number;
  slot?: (power: number) => number;
  quality?: (power: number) => number;
  secondary?: (power: number) => number;
  carrier?: (power: number) => number;
  gold?: (power: number) => number;
  unlock?: (p: Profile) => boolean;
}
const tuning = economy.sense;
/** Released treasure senses only. Hooks return a probability or multiplier, never consume randomness. */
export const senses: Record<Sense, Hooks> = {
  keen: {
    name: 'Keen Eye',
    description: 'Roll rarity twice and keep the better result.',
    rarity: (p) => p * tuning.keen,
  },
  seeker: {
    name: 'Seeker',
    description: 'Find your chosen equipment slot more often.',
    slot: (p) => tuning.target + p * (tuning.seeker - tuning.target),
  },
  artisan: {
    name: 'Artisan',
    description: 'Find Pristine equipment with every bonus in the top half.',
    quality: (p) => p * tuning.pristine,
  },
  prospector: {
    name: 'Prospector',
    description: 'Find extra materials, runes and eggs.',
    secondary: (p) => 1 + p * tuning.prospector,
  },
};

/** Effective level is bounded and prestige keeps full Sense strength, independent of item level. */
export function treasure(p: Profile) {
  const level = Math.max(
    1,
    ...p.heroes.filter((h) => p.deck.includes(h.id)).map((h) => (h.prestige ? tuning.maximum : h.level)),
  );
  return { sense: p.sense ?? tuning.default, strength: Math.min(level, tuning.maximum) };
}

/** Resolve one immutable Sense snapshot. A missing hook has neutral behaviour. */
export function senseEffects(sense: Sense = tuning.default, strength = 0) {
  const h = senses[sense],
    power = Math.min(1, Math.max(0, strength / tuning.maximum));
  return {
    double: h.rarity?.(power) ?? 0,
    target: h.slot?.(power) ?? tuning.target,
    pristine: h.quality?.(power) ?? 0,
    sides: h.secondary?.(power) ?? 1,
    carrier: h.carrier?.(power) ?? 1,
    gold: h.gold?.(power) ?? 1,
  };
}

/** Exclusive tier probabilities, with the exact better-of-two transform and guaranteed minimum tier. */
export function tierChances(difficulty: number, bonus = 0, twice = 0, minimum = 0) {
  const { common, rare, epic, high } = balance(difficulty);
  const items = [
    common,
    1 - rare - common,
    rare - epic - high.reduce<number>((a, b) => a + b, 0),
    epic,
    ...high,
  ];
  const modifier = 1 + Math.min(economy.rewards.maxBonus, Math.max(0, bonus)) / 100;
  const weights = items.map((p, tier) => p * Math.pow(modifier, tier / economy.odds.modifierPower));
  const sum = weights.reduce((a, b) => a + b);
  let cumulative = 0;
  return weights.map((p, i) => {
    const start = cumulative;
    cumulative += p / sum;
    if (i < minimum) return 0;
    const prev = i === minimum ? 0 : start;
    return (cumulative - prev) * (1 - twice + twice * (cumulative + prev));
  });
}

/** Chance for one actual enemy, normalized to the scheduled pack and party. */
export function killChance(
  difficulty: number,
  elite: boolean,
  size: number,
  credit = 1 / rank(difficulty).count,
) {
  const { kill } = economy;
  const rate = elite ? kill.elite : difficulty === 0 ? kill.opening : kill.normal;
  return (rate * credit * balance(difficulty).density) / Math.pow(Math.max(1, size), kill.partyExponent);
}

/** Normalized fractional counts by minimum tier, rounded independently by the caller. */
export function chestCounts(difficulty: number, grade: number) {
  const scale = balance(difficulty).density;
  const { bronze, silver, gold } = economy.chest;
  return [bronze * scale, grade >= 1 ? silver * scale : 0, grade >= 2 ? gold * scale : 0];
}

/** No health loss in Survival outranks staying up. Elsewhere count the two independent objectives. */
export function chestGrade(survival: boolean, down: boolean, damaged: boolean) {
  if (survival) return down ? 0 : damaged ? 1 : 2;
  return Number(!down) + Number(!damaged);
}

/** An unbiased count without affecting other chests, drops or viewers. */
export const roundedDropCount = (n: number, u: number) => Math.floor(n) + Number(u < n - Math.floor(n));

/** Bonus and socket quantities are rates relative to a standard roll. */
export function rollFloor(difficulty: number, pristine = false) {
  return Math.max(balance(difficulty).floor, pristine ? economy.sense.pristineFloor : 0);
}

/** The numbered Rift level bonus grows slowly and stops independently of combat pressure. */
export const riftLevels = (difficulty: number) =>
  Math.min(
    economy.gear.riftLimit,
    Math.floor(economy.gear.riftRate * Math.sqrt(Math.max(0, difficulty - 5))),
  );

/** Shared bonus for the authoritative rolls and their preview. */
export function rewardBonus(mode: number, modifiers: number, featured = false, danger = 0) {
  const b = economy.rewards;
  return (
    b.modifier * modifiers +
    danger * b.danger +
    (featured ? b.featured : 0) +
    (mode === ModeId.DailyChallenge ? b.daily : 0)
  );
}

/** Expected personal equipment and tier mix before bonus signatures. For
 * endless games show the first checkpoint. Routes use the selected region. */
export function forecastLoot(
  mode: number,
  map: number,
  difficulty: number,
  size: number,
  grade = 2,
  modifiers: number[] = [],
  bonus = rewardBonus(mode, modifiers.length),
  twice = 0,
  carrierMultiplier = 1,
) {
  const rules = modes[mode].rules;
  const waves = rules.waves ?? battlefield(map, mode).waves;
  const limit = waves || rules.checkpointEvery;
  const { odds, boss, chest, carrier } = economy;
  const rotating = difficulty >= odds.chaosFrom ? 1 / odds.modifiers : 0;
  const elite =
    Math.min(assault.eliteLimit, assault.eliteChance * difficulty) +
    assault.vanguardChance * (modifiers.includes(ModifierId.Vanguard) ? 1 : rotating);
  const rate = (1 - elite) * killChance(difficulty, false, size) + elite * killChance(difficulty, true, size);
  const doubles = difficulty >= odds.twinsFrom || modifiers.includes(ModifierId.Twins) ? 1 : rotating;
  let fights = 0,
    kills = 0;
  const minimum = [0, 0, 0],
    expected = Array<number>(economy.base.length).fill(0);
  const add = (count: number, min: number, extra = 0) => {
    minimum[min] += count;
    tierChances(difficulty, bonus + extra, twice, min).forEach(
      (chance, i) => (expected[i] += count * chance),
    );
  };
  for (let w = 1; w <= limit; w++) {
    const { count, worth } = wavePlan(mode, map, w, difficulty, size);
    kills += count * worth * rate;
    if (w === waves || (rules.bossEvery && w % rules.bossEvery === 0)) fights++;
    if (w !== waves) chestCounts(difficulty, grade).forEach((n, min) => add(n, min, chest.waveBonus * w));
  }
  const bosses = fights * (1 + doubles);
  add(kills, 0);
  add(carrier.count * balance(difficulty).density * carrierMultiplier, 1);
  add(bosses * boss.count, 2, mode === ModeId.BossHunt ? boss.hunt : 0);
  if (waves) add(chest.victory, 1, chest.victoryBonus);
  const total = minimum.reduce((a, b) => a + b);
  return {
    minimum,
    total,
    waves: limit,
    bosses,
    fights,
    chests: limit - Number(!!waves),
    odds: expected.map((n) => (100 * n) / total),
  };
}

/** A fight pays once, even when Twins adds a second body. Cache echoes do not count. */
export function crownShards(difficulty: number) {
  return economy.boss.shards[Math.min(difficulty, economy.boss.shards.length - 1)];
}

/** Time budget uses authored waves only. Waiting or kiting cannot generate gold.
 * Deposit most value on wave completion, with an additional end-of-run premium. */
export function waveGold(
  mode: number,
  map: number,
  difficulty: number,
  wave: number,
  waves: number,
  bonus: number,
) {
  const m = economy.mission;
  const rules = modes[mode].rules;
  const length = waves || rules.checkpointEvery;
  const phase = waves ? wave : 1 + ((wave - 1) % length);
  const duration = rules.duration(wave, battlefield(map, mode).waves);
  const risk = 1 + Math.min(m.maxBonus, bonus * m.bonusScale);
  const rift = 1 + Math.min(m.riftMax, Math.max(0, difficulty - 5) * m.riftStep);
  const value = (balance(difficulty).mission * m.perMode[mode] * risk * rift * (duration + m.prep)) / 3600;
  const weight = m.early + ((m.late - m.early) * (phase - 1)) / Math.max(1, length - 1);
  const win = phase === length ? m.finish * length : 0;
  return {
    kill: (value * m.kills) / Math.max(1, duration * rules.pace(wave, map)),
    clear: value * ((1 - m.kills) * weight + win),
  };
}

/** Base upgrade price before discounts. Used by both Brann and Mira. */
export function upgradePrice(level: number) {
  return economy.forge.upgrade + economy.forge.upgradePerLevel * level;
}

/** Ascension consumes the material of the item's original region. */
export function ascendPrice(tier: number) {
  const forge = economy.forge;
  return {
    gold: forge.ascendGold[tier],
    quantity: forge.ascendMaterials[tier],
    crystals: forge.ascendCrystals[tier],
    ...(tier === 7 ? { shards: forge.divineShards } : {}),
  };
}

/** Whole-unit salvage output without a gold component. */
export function salvageAmounts(tier: number) {
  const { tierBase, materialDivisor, crystalFrom } = economy.salvage;
  return {
    essence: tierBase + tier,
    quantity: Math.floor((tier + tierBase) / materialDivisor),
    crystals: Number(tier >= crystalFrom),
  };
}

/** Actual level sampling for ordinary drops. Numbered Rifts alone can exceed the forge cap. */
export function equipmentLevel(level: number, difficulty: number, wave: number, u: number) {
  const g = economy.gear;
  return (
    Math.max(
      1,
      Math.min(
        g.cap,
        Math.floor(
          level + u * g.levelRange + g.levelStart + wave / g.waveDivisor + difficulty * g.difficultyLevels,
        ),
      ),
    ) + riftLevels(difficulty)
  );
}

/** Independent per-drop side chances, including Prospector but excluding signature bonuses. */
export function sideChances(difficulty: number, multiplier = 1) {
  const { material, rune, egg } = economy.sides;
  const rate = multiplier / balance(difficulty).density;
  return { material: material * rate, rune: rune * rate, egg: egg * rate };
}

/** A level or rarity improvement cannot compensate for losing the other dimension. */
export function improves(tier: number, level: number, wornTier: number, wornLevel: number) {
  return tier >= wornTier && level >= wornLevel && (tier > wornTier || level > wornLevel);
}

function cumulativeUpgrade(relic: boolean) {
  const { room, relicRoom, roomCap } = economy.forge;
  const discount = 1 - roomCap * room - (relic ? roomCap * relicRoom : 0);
  let cost = 0;
  return Array.from({ length: economy.gear.cap + 1 }, (_, level) => {
    if (level > 1) cost += Math.round(upgradePrice(level - 1) * discount);
    return cost;
  });
}
const premium = [cumulativeUpgrade(false), cumulativeUpgrade(true)];

/** Minimum cumulative forge spend. Case levels and infusion use the same discounted floor. */
export function levelPremium(tier: number, level: number, relic = false) {
  return tier >= economy.storage.protectFrom ? premium[+relic][Math.min(economy.gear.cap, level)] : 0;
}

/** A high-tier level premium may not exceed even the cheapest forge path.
 * The case itself never uses the buyer's room levels. */
export function appraisalPrice(tier: number, level: number, quality: number, sockets: number, relic = false) {
  const { price, base } = economy;
  const roll = price.qualityFloor + (price.qualityScale * quality) / 100;
  const slots = 1 + sockets * price.socket;
  const high = tier >= economy.storage.protectFrom;
  const surcharge = levelPremium(tier, level, relic);
  const growth = high ? 1 : 1 + price.perLevel * (level - 1);
  return Math.round(base[tier] * roll * slots * growth) + surcharge;
}

/** Mira's offer is independent of upgrades or added sockets at Legendary and up. */
export function salePrice(tier: number, level: number, quality: number, sockets: number) {
  const { price, sell, storage } = economy;
  return tier < storage.protectFrom
    ? Math.floor(appraisalPrice(tier, level, quality, sockets) * sell.share)
    : Math.round(
        sell.high[tier - storage.protectFrom] * (price.qualityFloor + (price.qualityScale * quality) / 100),
      );
}

/** The first qualifying signature roll after fourteen misses succeeds unconditionally. */
export function signatureChance(misses: number, bonus: number) {
  const b = economy.boss;
  return misses >= b.pity - 1
    ? 100
    : Math.min(
        b.chanceCap,
        Math.round((b.base + b.increment * misses) * (100 + Math.min(b.bonusCap, Math.max(0, bonus)))) / 100,
      );
}

/** Derive a deterministic drop receipt from the mission ID and reward serial. */
export function dropId(run: string, n: number) {
  // Rotate a unique run UUID suffix. A deterministic fixture can replay the
  // same run with no access to wall-clock time or a platform UUID generator.
  const text = run.replaceAll('-', '');
  if (!/^[a-f0-9]{32}$/i.test(text)) return run + '-' + n.toString(36);
  const suffix = ((parseInt(text.slice(24), 16) + n) >>> 0).toString(16).padStart(8, '0');
  return run.slice(0, -8) + suffix;
}

/** Match the stable run portion of an existing drop receipt, including checkpoint deliveries. */
export function dropFromRun(run: string, id?: string) {
  if (!id || !run) return false;
  if (!/^[a-f0-9]{32}$/i.test(run.replaceAll('-', '')))
    return id.startsWith(run + '-') && /^[a-z0-9]+$/.test(id.slice(run.length + 1));
  return id.length === run.length && id.startsWith(run.slice(0, -8)) && /^[a-f0-9]{8}$/i.test(id.slice(-8));
}
