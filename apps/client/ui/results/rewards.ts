import type { Receipt } from '../../../../packages/contracts';
import type { PrivateState } from '../../../../packages/sim/types';
import {
  coreGains,
  currencies,
  dropExtras,
  portalBonus,
  rollQuality,
  salvageAmounts,
  type Profile,
} from '../../../../packages/progression';

function amounts(values: number[]) {
  return values.flatMap((amount, id) => (amount > 0 ? [{ id, amount }] : []));
}

/** Only use committed private rolls. Bag salvage, claims and market payouts
 * can all change the same balances while the mission is in progress. */
function extras(p: Profile, difficulty: number, drops: PrivateState['banked'], materials: number[]) {
  const eggs = p.eggs.map(() => 0);
  const signatures = new Set(p.items.filter((g) => g.unique >= 0).map((g) => g.sourceDrop));
  const runes = [];
  for (const drop of drops) {
    const side = dropExtras(drop, difficulty, !!drop.roll?.signature || signatures.has(drop.id));
    materials[drop.map] += side.materials;
    if (side.egg >= 0) eggs[side.egg]++;
    if (side.rune >= 0) runes.push({ id: drop.id, kind: side.rune, level: 1 });
  }
  return { materials: amounts(materials), eggs: amounts(eggs), runes };
}

export function runRewards(
  run: string,
  current: Profile,
  start: Profile | null,
  end: Profile | null,
  info: Pick<PrivateState, 'secured' | 'banked'> | undefined,
  receipts: Receipt[],
) {
  const owns = (p: Profile | null) =>
    p?.id === current.id && p.realm === current.realm && p.season === current.season;
  const p = end && owns(end) && end.records.some((r) => r.runId === run) ? end : current;
  const entry = p.records.find((r) => r.runId === run);
  const prior = start && owns(start) && !start.records.some((r) => r.runId === run) ? start : undefined;
  const secured = info?.secured;
  const bank = new Set(info?.banked.map((l) => l.id));
  const old = new Set(prior?.items.map((i) => i.id));
  const retained = new Set(
    p.items
      .filter((i) => i.sourceDrop && (bank.has(i.sourceDrop) || (prior && !old.has(i.id))))
      .map((i) => i.id),
  );
  const gear = current.items
    .filter((i) => retained.has(i.id))
    .sort(
      (a, b) =>
        b.tier - a.tier ||
        Number(b.unique >= 0) - Number(a.unique >= 0) ||
        b.level - a.level ||
        rollQuality(b) - rollQuality(a) ||
        a.id.localeCompare(b.id),
    );
  const recycled = p.recycled?.run === run ? p.recycled : undefined;
  const materials = p.materials.map(() => 0);
  const salvage = { count: 0, essence: 0, crystals: 0 };
  for (const item of recycled?.items ?? []) {
    const amounts = salvageAmounts(item.tier);
    salvage.count += item.count;
    salvage.essence += amounts.essence * item.count;
    salvage.crystals += amounts.crystals * item.count;
    materials[item.region] += amounts.quantity * item.count;
  }
  const total = (key: 'xp' | 'count' | (typeof currencies)[number]) =>
    secured ? (secured[key] ?? 0) : receipts.reduce((sum, r) => sum + (r[key] ?? 0), 0);
  const gold = receipts.reduce((sum, r) => sum + portalBonus(p, r.gold), 0);
  const money = currencies.flatMap((key) => {
    const amount =
      total(key) + (key === 'gold' ? gold : key === 'essence' || key === 'crystals' ? salvage[key] : 0);
    return amount ? [{ key, amount }] : [];
  });
  const count = Math.max(total('count'), gear.length + salvage.count);
  const unreceipted = total('gold') - receipts.reduce((sum, r) => sum + r.gold, 0);
  return {
    entry,
    prior,
    cores: prior ? coreGains(prior, p) : [],
    p,
    gear,
    recycled,
    money,
    salvaged: salvage.count,
    xp: total('xp'),
    count,
    lost: secured?.lost ?? 0,
    ...(entry && prior
      ? extras(p, entry.difficulty, info?.banked ?? [], materials)
      : { materials: [], eggs: [], runes: [] }),
    partialDrops: count > bank.size,
    partialGold: portalBonus(p, unreceipted) > 0,
    bosses: [...new Set(info?.banked.filter((l) => l.source === 'boss' && l.boss >= 0).map((l) => l.boss))],
  };
}

export type RunRewards = ReturnType<typeof runRewards>;
