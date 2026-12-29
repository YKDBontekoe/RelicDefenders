import type { Receipt } from '../../../../packages/contracts';
import type { PrivateState } from '../../../../packages/sim/types';
import { currencies, rollQuality, salvageAmounts, type Profile } from '../../../../packages/progression';

function gains(before: number[], after: number[]) {
  return after.flatMap((n, id) => (n > before[id] ? [{ id, amount: n - before[id] }] : []));
}

/** Private secured totals survive reconnects. A complete pair of profiles also
 * captures side rolls, portal bonuses and automatic salvage at settlement. */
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
  const salvage = { count: 0, essence: 0, crystals: 0 };
  for (const item of recycled?.items ?? []) {
    const amounts = salvageAmounts(item.tier);
    salvage.count += item.count;
    salvage.essence += amounts.essence * item.count;
    salvage.crystals += amounts.crystals * item.count;
  }
  const total = (key: 'xp' | 'count' | (typeof currencies)[number]) =>
    secured ? (secured[key] ?? 0) : receipts.reduce((sum, r) => sum + (r[key] ?? 0), 0);
  const money = currencies.flatMap((key) => {
    const base = total(key) + (key === 'essence' || key === 'crystals' ? salvage[key] : 0);
    const amount = Math.max(base, prior ? (p.money[key] ?? 0) - (prior.money[key] ?? 0) : 0);
    return amount ? [{ key, amount }] : [];
  });
  const oldRunes = new Set(prior?.runes.map((r) => r.id));
  return {
    entry,
    prior,
    p,
    gear,
    recycled,
    money,
    salvaged: salvage.count,
    xp: total('xp'),
    count: Math.max(total('count'), gear.length + salvage.count),
    lost: secured?.lost ?? 0,
    materials: prior ? gains(prior.materials, p.materials) : [],
    eggs: prior ? gains(prior.eggs, p.eggs) : [],
    runes: prior ? p.runes.filter((r) => !oldRunes.has(r.id)) : [],
    bosses: [...new Set(info?.banked.filter((l) => l.source === 'boss' && l.boss >= 0).map((l) => l.boss))],
  };
}

export type RunRewards = ReturnType<typeof runRewards>;
