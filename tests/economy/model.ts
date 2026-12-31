import { battlefield, ModeId, modes } from '../../packages/content';
import { rank } from '../../packages/content/assault';
import { random } from '../../packages/content/random';
import { canonical, canonicalSlots, slots, tiers } from '../../packages/progression/catalog';
import {
  balance,
  chestCounts,
  chestGrade,
  crownShards,
  economy,
  equipmentLevel,
  improves,
  killChance,
  rewardBonus,
  roundedDropCount,
  salePrice,
  salvageAmounts,
  senseEffects,
  sideChances,
  signatureChance,
  tierChances,
  waveGold,
} from '../../packages/progression/economy';
import { rollItem, rollQuality } from '../../packages/progression/loot';
import type { Sense } from '../../packages/progression/types';
import type { Trace, Wave } from './record';

export type Outcome = 'success' | 'flawless' | 'failed' | 'early' | 'restart' | 'silver';
export interface Scenario {
  mode: number;
  difficulty: number;
  size: number;
  outcome: Outcome;
  sense: Sense;
  level: number;
}

type Draw = () => number;
const stats = [
  'runs',
  'items',
  'ordinary',
  'rarePct',
  'legendary',
  'mythic',
  'ascendant',
  'divine',
  'inventorySeconds',
  'autoPct',
  'drops',
  'upgrades',
  'candidates',
  'decisions',
  'floor',
  'chests',
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendaryFound',
  'mythicFound',
  'ascendantFound',
  'divineFound',
  'signatures',
  'targeted',
  'quality',
  'pristine',
  'mission',
  'sold',
  'gross',
  'spent',
  'net',
  'sellAll',
  'materials',
  'crystals',
  'shards',
  'essence',
  'runes',
  'eggs',
  'power',
  'auto',
] as const;
export type Metric = (typeof stats)[number];
export type Summary = Record<Metric, number[]>;
export type Report = Scenario & { samples: number; traces: number; summary: Summary };
const cfg = economy;
const { study } = cfg;

// Invert the binomial CDF once per pack. All enemies of the same kind
// within a wave have the same independent chance to award equipment.
function binomial(n: number, p: number) {
  const cdf: number[] = [];
  let mass = (1 - p) ** n,
    sum = mass;
  cdf.push(sum);
  for (let k = 1; k <= n && sum < 1 - 1e-14; k++) {
    mass *= ((n - k + 1) * p) / (k * (1 - p));
    cdf.push((sum += mass));
  }
  cdf[cdf.length - 1] = 1;
  return (u: number) => {
    let lo = 0,
      hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (u > cdf[mid]) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
}

function rarity(d: number, bonus: number, twice: number) {
  let sum = 0;
  const cdf = tierChances(d, bonus, twice).map((p) => (sum += p));
  return (u: number) => {
    let i = 0;
    while (i < 7 && u >= cdf[i]) i++;
    return i;
  };
}

// Prices depend on roll percentage and socket count only. Sample those sufficient
// statistics without allocating millions of complete gear and affix objects.
function prices(d: number, tier: number, pristine: boolean) {
  const rand = random(2051 + d * 31 + tier);
  const size = study.prices;
  const quality = new Uint8Array(size);
  const count = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const item = rollItem('', rand, canonicalSlots[i % canonicalSlots.length], 0, tier, 1, 0, -1, [], {
      difficulty: d,
      pristine,
    });
    quality[i] = rollQuality(item);
    count[i] = item.sockets.length;
  }
  return { quality, count, size };
}

const capacity = canonicalSlots.map((slot) => slots.filter((_, s) => canonical(s) === slot).length);
const samples = cfg.ranks.map((_, d) => [false, true].flatMap((b) => tiers.map((_, i) => prices(d, i, b))));
const salvage = tiers.map((_, tier) => salvageAmounts(tier));

function prepareWave(context: Scenario, t: Trace, w: Wave, index: number, bonus: number) {
  const d = t.difficulty;
  const { rules } = modes[t.activity];
  const wave = index + 1;
  const limit = rules.endless ? 0 : (rules.waves ?? battlefield(w.region, t.activity).waves);
  const grade = chestGrade(rules.weaponsOnly, w.down, rules.weaponsOnly ? w.hurt : w.breached);
  const value = context.outcome === 'flawless' ? 2 : context.outcome === 'silver' ? 1 : grade;
  const chest = w.cleared && wave !== limit ? chestCounts(d, value) : [0, 0, 0];
  const pay = waveGold(t.activity, w.region, d, wave, limit, bonus);
  const credit = w.worth / rank(d).count;
  const gold =
    ((w.normal + w.elites) * pay.kill * credit) / t.size ** cfg.kill.partyExponent +
    (w.cleared ? pay.clear : 0);
  const effects = senseEffects(context.sense, context.level);
  const twice = effects.double;
  const bossBonus = bonus + (t.activity === ModeId.BossHunt ? cfg.boss.hunt : 0);
  return {
    ...w,
    wave,
    chest,
    gold: gold * effects.gold,
    isFinal: w.cleared && wave === limit,
    normalDrops: binomial(w.normal, killChance(d, false, t.size, credit)),
    eliteDrops: binomial(w.elites, killChance(d, true, t.size, credit)),
    killEssence: binomial(w.normal + w.elites, cfg.kill.essence * credit),
    regular: rarity(d, bonus, twice),
    bossBonus,
    boss: rarity(d, bossBonus, twice),
    waveRoll: rarity(d, bonus + cfg.chest.waveBonus * wave, twice),
    endRoll: rarity(d, bonus + cfg.chest.victoryBonus, twice),
  };
}
type Prepared = ReturnType<typeof prepareWave>;

function prepare(t: Trace, context: Scenario) {
  const d = t.difficulty;
  const rules = modes[t.activity].rules;
  const bonus = rewardBonus(t.mode, t.modifiers.length);
  const limit = rules.endless
    ? cfg.carrier.endlessWindow
    : (rules.waves ?? battlefield(t.waves[0].region, t.activity).waves);
  const cut = context.outcome === 'restart' ? 1 : t.waves.length;
  const failed = context.outcome === 'failed';
  const bank =
    failed && modes[t.activity].risk
      ? Math.floor(t.waves.filter((w) => w.cleared).length / rules.checkpointEvery) * rules.checkpointEvery
      : cut;
  const paid = t.waves.slice(0, bank).map((w, i) => prepareWave(context, t, w, i, bonus));
  const seconds = context.outcome === 'restart' ? t.waves[0].seconds : t.seconds;
  const extracts = context.outcome === 'early' || context.outcome === 'restart';
  const won = t.outcome === 'victory' && !extracts;
  // The room rounds once at each successful bank, not once per kill.
  let mission = 0,
    pending = 0;
  for (const w of paid) {
    pending += w.gold;
    if (!modes[t.activity].risk || w.wave % rules.checkpointEvery === 0) {
      mission += Math.round(pending);
      pending = 0;
    }
  }
  mission += Math.round(pending);
  const fights = paid.filter((w) => w.cleared && w.bosses > 0).length;
  const bosses = paid.reduce((n, w) => n + w.bosses, 0);
  return {
    paid,
    mission: Math.round(mission),
    seconds: seconds + study.transition + cut * study.prep,
    limit,
    crystals: bosses * (d >= cfg.boss.crystalFrom ? cfg.boss.hardCrystals : cfg.boss.crystals),
    shards: fights * crownShards(d),
    essence:
      bosses * cfg.boss.essence +
      paid.filter((w) => w.cleared).length * cfg.rewards.waveEssence +
      Number(won) * cfg.rewards.victoryEssence,
  };
}
type Budget = ReturnType<typeof prepare>;

class Roll {
  readonly tiers = new Int32Array(tiers.length);
  readonly pity = new Int32Array(10);
  readonly filled = new Uint8Array(canonicalSlots.length);
  readonly effects;
  readonly side;
  readonly carrier;
  readonly worn;
  readonly d;
  readonly level;
  rng: Draw;
  total = 0;
  quality = 0;
  targeted = 0;
  pristine = 0;
  upgrades = 0;
  candidates = 0;
  chests = 0;
  signatures = 0;
  auto = 0;
  sold = 0;
  all = 0;
  runes = 0;
  eggs = 0;
  materials = 0;
  essence = 0;
  crystals = 0;
  constructor(context: Scenario) {
    this.level = context.level;
    this.d = context.difficulty;
    this.effects = senseEffects(context.sense, this.level);
    this.worn = cfg.study.worn.findLast(([level]) => this.level >= level)![1];
    this.carrier = cfg.carrier.count * balance(this.d).density * this.effects.carrier;
    this.side = sideChances(this.d, this.effects.sides);
    this.rng = random(7243 + context.mode * 1723 + context.size * 53 + this.d * 19);
  }
  add(tier: number, wave: number) {
    const u = this.rng;
    const isPristine = u() < this.effects.pristine;
    const pool = samples[this.d][tier + Number(isPristine) * tiers.length];
    const index = Math.floor(u() * pool.size);
    const quality = pool.quality[index];
    const level = equipmentLevel(this.level, this.d, wave, u());
    const upgrade = improves(tier, level, this.worn, this.level);
    this.total++;
    this.tiers[tier]++;
    const slotDraw = u(),
      chance = this.effects.target;
    // The target is a weapon. Non-targets are uniform among the remaining
    // canonical slots. Count useful positions only once per run.
    const slot =
      slotDraw < chance
        ? 0
        : 1 + Math.floor(((slotDraw - chance) / (1 - chance)) * (canonicalSlots.length - 1));
    this.targeted += +(slot === 0);
    if (upgrade) {
      this.candidates++;
      if (this.filled[slot] < capacity[slot]) {
        this.filled[slot]++;
        this.upgrades++;
      }
    }
    this.quality += quality;
    this.pristine += +isPristine;
    this.materials += +(u() < this.side.material);
    this.runes += +(u() < this.side.rune);
    this.eggs += +(u() < this.side.egg);
    const price = salePrice(tier, level, quality, pool.count[index]);
    this.all += price;
    if (upgrade) return;
    if (tier >= cfg.storage.protectFrom) return;
    if (tier <= study.autoThrough || u() < study.craftShare) {
      this.auto += Number(tier <= study.autoThrough);
      const amount = salvage[tier];
      this.materials += amount.quantity;
      this.essence += amount.essence;
      this.crystals += amount.crystals;
    } else this.sold += price;
  }
  wave(w: Prepared, carrierWave: number) {
    const u = this.rng;
    this.essence += w.killEssence(u());
    const kills = w.normalDrops(u()) + w.eliteDrops(u());
    for (let i = 0; i < kills; i++) this.add(w.regular(u()), w.wave);
    if (w.wave === carrierWave && w.cleared) {
      for (let i = roundedDropCount(this.carrier, u()); i > 0; i--)
        this.add(Math.max(1, w.regular(u())), w.wave);
    }
    for (let i = 0; i < w.bosses; i++) {
      for (let j = 0; j < cfg.boss.count; j++) this.add(Math.max(2, w.boss(u())), w.wave);
      if (u() * 100 < signatureChance(this.pity[w.region], w.bossBonus)) {
        this.signatures++;
        this.pity[w.region] = 0;
        this.runes += cfg.sides.signatureRunes;
        this.materials += cfg.sides.signatureMaterials;
        this.eggs += +(u() < cfg.sides.signatureEgg);
      } else this.pity[w.region]++;
    }
    const before = this.total;
    for (let min = 0; min < 3; min++) {
      for (let i = roundedDropCount(w.chest[min], u()); i > 0; i--)
        this.add(Math.max(min, w.waveRoll(u())), w.wave);
    }
    if (w.isFinal) for (let i = 0; i < cfg.chest.victory; i++) this.add(Math.max(1, w.endRoll(u())), w.wave);
    this.chests += this.total - before;
  }
  run(plan: Budget, output: Float64Array[], i: number) {
    this.tiers.fill(0);
    this.filled.fill(0);
    this.candidates = this.chests = 0;
    this.total = this.quality = this.targeted = this.pristine = this.upgrades = this.signatures = 0;
    this.auto = this.sold = this.all = this.runes = this.eggs = this.materials = 0;
    this.essence = plan.essence;
    this.crystals = plan.crystals;
    const first = cfg.carrier.firstWave;
    const carrierWave = first + Math.floor(this.rng() * (plan.limit - first + 1));
    for (const w of plan.paid) this.wave(w, carrierWave);
    const items = this.total + this.signatures;
    const decisions = items - this.auto;
    const inventory = (this.sold ? study.batch * 2 : 0) + decisions * study.decision;
    const hours = (plan.seconds + inventory + items * study.pickup) / 3600;
    const per = 1 / hours;
    const spent =
      plan.mission >= cfg.forge.reforge && this.essence >= cfg.forge.reforgeEssence ? cfg.forge.reforge : 0;
    const net = plan.mission + this.sold - spent;
    const total = Math.max(this.total, 1);
    let col = 0;
    output[col++][i] = per;
    output[col++][i] = items;
    output[col++][i] = this.total;
    output[col++][i] = (100 * (this.total - this.tiers[0] - this.tiers[1])) / total;
    for (let t = 4; t < 8; t++) output[col++][i] = this.tiers[t];
    output[col++][i] = inventory;
    output[col++][i] = (100 * this.auto) / Math.max(1, items);
    output[col++][i] = items * per;
    output[col++][i] = this.upgrades * per;
    output[col++][i] = this.candidates * per;
    output[col++][i] = decisions;
    output[col++][i] = items - this.chests;
    output[col++][i] = this.chests;
    for (let t = 0; t < 8; t++) output[col++][i] = this.tiers[t] * per;
    output[col++][i] = this.signatures * per;
    output[col++][i] = this.targeted * per;
    output[col++][i] = this.quality / total;
    output[col++][i] = this.pristine * per;
    output[col++][i] = plan.mission * per;
    output[col++][i] = this.sold * per;
    output[col++][i] = (plan.mission + this.sold) * per;
    output[col++][i] = spent * per;
    output[col++][i] = net * per;
    // Liquidation requires inspecting every candidate, with automatic salvage disabled.
    output[col++][i] =
      ((plan.mission + this.all) * 3600) /
      (plan.seconds + items * (study.pickup + study.decision) + study.batch);
    output[col++][i] = this.materials * per;
    output[col++][i] = this.crystals * per;
    output[col++][i] = plan.shards * per;
    output[col++][i] = (this.essence - (spent ? cfg.forge.reforgeEssence : 0)) * per;
    output[col++][i] = this.runes * per;
    output[col++][i] = this.eggs * per;
    output[col++][i] = (net * per) / cfg.base[4];
    output[col][i] = this.auto * per;
  }
}

export function describe(data: Float64Array) {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];
  data.sort();
  const stats = [sum / data.length, ...[0.5, 0.1, 0.9].map((p) => data[Math.floor(data.length * p)])];
  return stats.map((x) => Math.round(x * 1e7) / 1e7);
}

export function simulate(context: Scenario, records: Trace[], n: number): Report {
  const budgets = records.map((t) => prepare(t, context));
  const sim = new Roll(context);
  const output = stats.map(() => new Float64Array(n));
  const select = random(448);
  for (let i = 0; i < n; i++) sim.run(budgets[Math.floor(select() * budgets.length)], output, i);
  const summary = Object.fromEntries(stats.map((key, i) => [key, describe(output[i])])) as Summary;
  return { ...context, traces: records.length, samples: n, summary };
}
