import { DefenseId } from '../../../packages/content/ids';
import {
  defenses,
  mortarDeadZone,
  branches,
  evolutions,
  supportBranches,
  supportDefenses,
  supportEvolutions,
} from '../../../packages/content';
import type { DefenseProfile, Tower } from '../../../packages/sim/types';

/** The same choices are shown in the Codex and in an actual upgrade. */
export function upgrades(t: Pick<Tower, 'kind' | 'tier'>) {
  const support = supportDefenses.includes(t.kind);
  return t.tier === 2 ? (support ? supportBranches : branches) : support ? supportEvolutions : evolutions;
}

// exhibitTower uses the low bit for specialization, then two bits for the
// final evolution. Keep display order grouped by tier and specialization.
export const defenseModels = defenses.map((_, kind) => {
  const paths = upgrades({ kind, tier: 2 }),
    final = upgrades({ kind, tier: 4 });
  const variants = [
    { name: 'Tier I', tier: 1, variant: 0 },
    { name: 'Tier II', tier: 2, variant: 0 },
  ];
  for (const tier of [3, 4]) {
    paths.forEach((name, variant) =>
      variants.push({ name: (tier === 3 ? 'III' : 'IV') + ' · ' + name, tier, variant }),
    );
  }
  paths.forEach((path, branch) =>
    final.forEach((name, evolution) =>
      variants.push({
        name: 'V · ' + path + ' · ' + name,
        tier: 5,
        variant: 2 * evolution + branch,
      }),
    ),
  );
  return variants;
});

/** A moved tower keeps its original builder's equipment and upgrades, even
 * after the player changes heroes. Never combine it with the current slot. */
export function placementProfile(kind: number, slot?: DefenseProfile, moving?: Tower) {
  const spec = defenses[kind];
  const equipped = moving ?? (slot?.kind === kind ? slot : undefined);
  return {
    kind,
    range: equipped?.range ?? spec.range,
    arc: equipped?.arc ?? (spec.arc * Math.PI) / 180,
    element: equipped?.element ?? spec.element,
    tier: moving?.tier ?? 1,
    branch: moving?.branch ?? -1,
    evolution: moving?.evolution ?? -1,
  };
}

export function reachText(profile: Pick<DefenseProfile, 'kind' | 'range'> & { arc?: number }) {
  const degrees =
    profile.arc == null ? defenses[profile.kind].arc : Math.round((profile.arc * 180) / Math.PI);
  const reach = Number(profile.range.toFixed(1));
  const inside = profile.kind === DefenseId.Mortar ? mortarDeadZone + '–' : '';
  return inside + reach + ' m · ' + degrees + '°';
}
