import { biomeAt, biomes } from './land';
import type { Castle, Component, Produce, Project } from './estate';
import { castleRules, production, specification, type Design } from './rules';
import { improvePrice } from '../defenses';
import { siegeRules } from './siege';

/** Price, in gold, of another permanent worker. */
export function hireCost(total: number) {
  return Math.ceil(castleRules.builderCost * (1 + 0.5 * (total - castleRules.builderBase)));
}

/** Construction prices never include the value of damage that has already been lost. */
export function nextTier(item: Design) {
  return item.defense
    ? Math.ceil(improvePrice(item.defense.kind, item.tier) * castleRules.defenseRate)
    : Math.ceil(specification(item).cost * castleRules.priceGrowth ** item.tier);
}

/** Full price of a fresh piece and all included upgrades. */
export function purchasePrice(piece: Design, base = specification(piece).cost) {
  for (let tier = 1; tier < piece.tier; tier++) base += nextTier({ ...piece, tier });
  return base;
}

/** Eligible paid value of a surviving keep, including the core and accepted work. */
export function invested(c: Castle) {
  const done = c.parts.reduce((sum, p) => sum + p.cost, c.cost);
  return c.jobs.reduce((sum, j) => sum + (j.task === 'upgrade' || j.task === 'core' ? j.paid : 0), done);
}

/** Damage reduces the refund. Repairs, fees and unfinished upgrades never increase it. */
export function salvage(p: Component) {
  return Math.floor(Math.min(p.cost, (p.cost * castleRules.refund * Math.max(0, p.hp)) / p.maxHp));
}

type Target = Pick<Component, 'hp' | 'maxHp' | 'cost' | 'discount'>;
type RepairTarget = Castle | Component;
/** Damaged HP that has no builder assigned or paid to restore it. */
export function openDamage(target: Target, job?: Project) {
  return Math.max(0, target.maxHp - target.hp - (job?.restore ?? 0));
}

/** Index only the work that has already been paid for. A queued job also reserves its damage. */
export function prepaidRepairs(c: Castle) {
  return new Map(c.jobs.filter((j) => j.task === 'repair').map((j) => [j.part, j]));
}

/** Round the emergency quote on just the additional damage since the builder order. */
export function emergencyQuote(c: Castle, target: RepairTarget) {
  const id = typeof target.id === 'number' ? target.id : 0;
  const job = c.jobs.find((q) => q.part === id && q.task === 'repair');
  return repairQuote(target, true, openDamage(target, job));
}

/** Count new unpaid damage at settlement and in the owner's pre-settlement estimate. */
export function siegeDiscount(target: Target, prior: number, job?: Project) {
  return Math.min(
    target.maxHp - target.hp,
    (target.discount ?? 0) + Math.max(0, openDamage(target, job) - prior),
  );
}

function repairGroup(p: Castle | Component) {
  if (!('kind' in p)) return 0;
  if (p.kind === 'defense') return 1;
  const group = specification(p).group;
  if (group === 'Fortification' || group === 'Structure') return 2;
  if (group === 'Facility' || group === 'Production') return 3;
  return 4;
}

/** The preview and the builder queue agree even when gold will run out halfway down the list. */
export function repairPriority(a: Castle | Component, b: Castle | Component) {
  return repairGroup(a) - repairGroup(b) || a.hp / a.maxHp - b.hp / b.maxHp;
}

/** Do not include an accepted builder order again in the price for restoring the castle. */
export function repairBalance(c: Castle, prior?: Record<number, number>) {
  const paid = prepaidRepairs(c);
  let total = 0;
  for (const p of [c, ...c.parts]) {
    if (p.hp >= p.maxHp) continue;
    const id = typeof p.id === 'number' ? p.id : 0;
    const job = paid.get(id);
    const credit = prior ? siegeDiscount(p, prior[id] ?? 0, job) : (p.discount ?? 0);
    const discount = Math.max(0, credit - (job?.restoreDiscount ?? job?.restore ?? 0));
    total += repairQuote(
      { hp: p.hp, maxHp: p.maxHp, cost: p.cost, discount },
      false,
      openDamage(p, job),
    ).cost;
  }
  return total;
}

/** Capture only damage present at confirmation. Progress survives the normal battle checkpoint. */
export function emergencyWork(target: Target, amount = target.maxHp - target.hp) {
  const steps = Math.max(1, Math.min(amount, Math.ceil((amount * siegeRules.repairSteps) / target.maxHp)));
  return { amount, steps, done: 0, cost: target.cost, maxHp: target.maxHp };
}

/** Round once over the total restored by a single uninterrupted repair order. */
export function emergencyCost(target: Pick<Target, 'cost' | 'maxHp'>, amount: number) {
  return Math.ceil(
    (target.cost * castleRules.repairRate * castleRules.emergencyRate * amount) / target.maxHp,
  );
}

/** A successful siege discounts only the HP lost during that run. */
export function repairQuote(target: Target, emergency = false, maxHealth = Infinity) {
  const missing = Math.min(Math.max(0, target.maxHp - target.hp), maxHealth);
  const reduced = emergency ? 0 : Math.min(missing, target.discount ?? 0);
  if (emergency)
    return {
      cost: emergencyCost(target, missing),
      missing,
      duration: emergencyWork(target, missing).steps * siegeRules.emergencyInterval,
    };
  const units = missing - reduced * (1 - castleRules.discount);
  const cost = Math.ceil((target.cost * castleRules.repairRate * units) / target.maxHp);
  const duration = Math.max(1, Math.ceil(((reduced === missing ? 4 : 9) * missing) / target.maxHp));
  return { cost, missing, duration };
}

/** Return the current daily rate for a single source, including biome and tier. */
export function yieldPerDay(seed: number, c: Castle, p: Component) {
  if (!Object.hasOwn(production, p.kind) || p.hp <= 0 || p.unfinished) return 0;
  const biome = biomes[biomeAt(seed, c.x + p.x, c.z + p.z)];
  const base = production[p.kind as keyof typeof production];
  return (
    base *
    castleRules.productionFactor *
    (1 + 0.4 * (p.tier - 1)) *
    (1 + (biome.boosts === p.kind ? biome.bonus : 0))
  );
}

/** Add production for this interval only. Call before changing location, tier or health. */
export function yieldInto(stock: Produce, seed: number, c: Castle, p: Component, now: number) {
  if (!p.producedAt || now <= p.producedAt) return;
  const gain = ((now - p.producedAt) / 86400000) * yieldPerDay(seed, c, p);
  if (p.kind === 'farm') stock.gold += gain;
  if (p.kind === 'lumber') stock.essence += gain;
  if (p.kind === 'workshop') stock.crystals += gain;
  if (p.kind === 'mine') {
    const index = biomes[biomeAt(seed, c.x + p.x, c.z + p.z)].region;
    stock.materials[index] = (stock.materials[index] ?? 0) + gain;
  }
}

/** Quote unbounded income without writing to either the live castle or the last snapshot. */
export function yields(seed: number, c: Castle, now: number) {
  const stock = { ...c.stock, materials: c.stock.materials.slice() };
  for (const p of c.parts) yieldInto(stock, seed, c, p, now);
  return stock;
}
