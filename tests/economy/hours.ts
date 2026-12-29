import { random } from '../../packages/content/random';
import { canonical, canonicalSlots, slots, tiers } from '../../packages/progression/catalog';
import { ascendPrice, economy, senseEffects } from '../../packages/progression/economy';
import { rollItem } from '../../packages/progression/loot';
import { appraise } from '../../packages/progression/mira';
import { describe, type Report } from './model';

const found = ['legendaryFound', 'mythicFound', 'ascendantFound', 'divineFound'] as const;
const { samples, prices } = economy.study;
const capacity = canonicalSlots.map((slot) => slots.filter((_, s) => canonical(s) === slot).length);
const waits = new Map<number, ReturnType<typeof arrivals>>();

// Unit-rate Poisson approximation. Scale by the measured *exclusive* finds per hour.
// Change focus to the category with the most empty positions after each find.
// Use the actual target chance, with misses uniform over the other categories.
function arrivals(chance: number) {
  const rand = random(21679);
  const first = new Float64Array(samples),
    full = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    const left = capacity.slice();
    let remaining = slots.length;
    let elapsed = 0;
    while (remaining > 0) {
      elapsed -= Math.log1p(-rand());
      if (remaining === slots.length) first[i] = elapsed;
      let target = 0;
      for (let j = 1; j < left.length; j++) if (left[j] > left[target]) target = j;
      const miss = Math.floor(rand() * (left.length - 1));
      const slot = rand() < chance ? target : miss + Number(miss >= target);
      if (left[slot] > 0) {
        left[slot]--;
        remaining--;
      }
    }
    full[i] = elapsed;
  }
  return { first: describe(first), full: describe(full) };
}

function quotes(index: number) {
  const tier = index + economy.storage.protectFrom;
  const rand = random(13401 + tier);
  const pool = Array.from({ length: prices }, (_, i) =>
    appraise(rollItem('', rand, canonicalSlots[i % canonicalSlots.length], 0, tier, 1, 0)),
  );
  const first = new Float64Array(samples),
    full = new Float64Array(samples);
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < slots.length; j++) {
      full[i] += pool[Math.floor(rand() * prices)];
      if (!j) first[i] = full[i];
    }
  }
  const chain = { gold: 0, materials: 0, crystals: 0, shards: 0 };
  for (let i = 1; i <= tier; i++) {
    const cost = ascendPrice(i);
    chain.gold += cost.gold;
    chain.materials += cost.quantity;
    chain.crystals += cost.crystals;
    chain.shards += cost.shards ?? 0;
  }
  return { first: describe(first), full: describe(full), chain, tier: tiers[tier].name };
}

const offers = found.map((_, i) => quotes(i));
const time = (cost: number, income: number) => (!cost ? 0 : income > 0 ? cost / income : Infinity);

// Price and search variation use steady measured rates. For the deterministic
// recipe, report the time at mean and median pace and at the two tail paces.
// The limiting resource sets the deadline. No free materials or shards.
export function hours(r: Report) {
  const s = r.summary;
  const chance = senseEffects(r.sense, r.level).target;
  if (!waits.has(chance)) waits.set(chance, arrivals(chance));
  const drops = waits.get(chance)!;
  return offers.map(({ first, full, chain, tier }, i) => {
    const rate = s[found[i]][0];
    const buy = (gold: number, n = 1) => Math.max(time(gold, s.net[0]), time(n * chain.shards, s.shards[0]));
    const ascend = [0, 1, 3, 2].map((q) =>
      Math.max(
        time(chain.gold, s.net[q]),
        time(chain.materials, s.materials[q]),
        time(chain.crystals, s.crystals[q]),
        time(chain.shards, s.shards[q]),
      ),
    );
    return {
      tier,
      find: drops.first.map((n) => time(n, rate)),
      findSet: drops.full.map((n) => time(n, rate)),
      buy: first.map((price) => buy(price)),
      buySet: full.map((price) => buy(price, slots.length)),
      ascend,
      ascendSet: ascend.map((t) => t * slots.length),
    };
  });
}
