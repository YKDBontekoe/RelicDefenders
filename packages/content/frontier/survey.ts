import { type Cell, field, landSeed } from './land';
import { anchor, landProblem, metres } from './placement';
import { castleRules } from './rules';

/** A survey can suggest sites up to two districts away. The query also covers
 * the complete expansion radius of neighbors beyond the last candidate. */
export const surveyRules = {
  range: 2 * field.districts,
  margin: 16,
  spacing: field.chunk / 2,
  cooldown: 150,
} as const;

/** Search outwards from the actual traveler. No claim is made until construction
 * checks a chosen anchor again in the regular first-come transaction. */
export function openLand(seed: number, origin: Cell, taken: readonly Cell[]) {
  const { range, spacing, margin } = surveyRules;
  const angle = (landSeed(seed, Math.round(origin.x), Math.round(origin.z)) / 0x100000000) * Math.PI * 2;
  for (let r = spacing; r <= range; r += spacing) {
    const count = Math.ceil((2 * Math.PI * r) / spacing);
    for (let j = 0; j < count; j++) {
      const a = angle + (j * Math.PI * 2) / count;
      const x = Math.round(origin.x + Math.sin(a) * r),
        z = Math.round(origin.z + Math.cos(a) * r);
      if (taken.some((p) => metres({ x, z }, p) < castleRules.reserve * 2 + margin)) continue;
      const at = anchor(seed, { x, z });
      if (!landProblem(seed, at, [])) return { x, z };
    }
  }
}
