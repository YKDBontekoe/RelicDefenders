import type { Drop, Loot, PrivateState } from './types';

// Floor rolls can outlive several waves. Reuse an unchanged, detached view
// from this recipient's last successful delivery. Never return the arena row.
function receipt(item: Loot, prior?: Loot): Loot {
  if (
    prior &&
    item.id === prior.id &&
    item.seed === prior.seed &&
    item.map === prior.map &&
    item.wave === prior.wave &&
    item.boss === prior.boss &&
    item.bonus === prior.bonus &&
    item.roll?.level === prior.roll?.level &&
    item.roll?.target === prior.roll?.target &&
    item.roll?.pity === prior.roll?.pity &&
    item.party.length === prior.party.length &&
    item.party.every((id, i) => id === prior.party[i])
  )
    return prior;
  const copy = { ...item, party: item.party.slice() };
  if (item.roll) copy.roll = { ...item.roll };
  return copy;
}

function floor(item: Drop, prior?: Drop): Drop {
  const loot = receipt(item.loot, prior?.loot);
  if (prior?.loot === loot && item.x === prior.x && item.y === prior.y && item.z === prior.z) return prior;
  return { ...item, loot };
}

function retained<T>(source: T[], previous: T[] | undefined, detach: (value: T, before?: T) => T): T[] {
  if (!previous || previous.length !== source.length)
    return source.map((entry, i) => detach(entry, previous?.[i]));
  let out = previous;
  for (let i = 0; i < source.length; i++) {
    const row = detach(source[i], previous[i]);
    if (row === previous[i]) continue;
    if (out === previous) out = previous.slice();
    out[i] = row;
  }
  return out;
}

/** Snapshot all mutable seat data. Only an explicit prior frame allows
 * structural sharing of unchanged loot. Full baselines are independent. */
export function privateView(data: PrivateState, previous?: PrivateState): PrivateState {
  const copy = structuredClone<PrivateState>({ ...data, drops: [], risk: [], banked: [] });
  copy.drops = retained(data.drops, previous?.drops, floor);
  copy.risk = retained(data.risk, previous?.risk, receipt);
  copy.banked = retained(data.banked, previous?.banked, receipt);
  return copy;
}
