import { uniques } from '../../../packages/progression';
import type { PrivateState } from '../../../packages/sim/types';

export interface SignatureDrop {
  id: string;
  boss: number;
  name: string;
}
/** The boss item in `now` that was not there before. Loot found on joining a battle is not news. */
export function newSignature(old: PrivateState | undefined, now: PrivateState | undefined) {
  if (!old || !now) return;
  const known = new Set(old.drops.map(({ loot }) => loot.id));
  const found = now.drops.find(
    ({ loot }) => loot.roll?.signature && uniques[loot.boss] && !known.has(loot.id),
  );
  if (!found) return;
  const { id, boss } = found.loot;
  return { id, boss, name: uniques[boss].name };
}
