import { techniqueRank } from '../../../../packages/content';
import {
  masteryRequired,
  petStage,
  petStageXP,
  proficiency,
  proficiencyXP,
  runeXP,
  xpRequired,
  type Profile,
} from '../../../../packages/progression';

interface Level {
  level: number;
  xp: number;
}

export interface Progress {
  from: number;
  earned: number;
  at: (fraction: number) => Level & { goal?: number };
}

/** Hero and rune XP resets on each level. Include every crossed threshold,
 * counting only XP retained by this track when a cap redirects or drops the rest. */
export function levels(before: Level, after: Level, rune = false): Progress {
  const cost = rune ? runeXP : xpRequired;
  const cap = rune ? 10 : 100;
  let earned = after.xp - before.xp;
  for (let i = before.level; i < after.level; i++) earned += cost(i);
  return {
    from: before.level,
    earned,
    at(fraction) {
      let level = before.level;
      let xp = before.xp + Math.floor(earned * fraction);
      while (level < after.level && xp >= cost(level)) {
        xp -= cost(level);
        level++;
      }
      return { level, xp, goal: level < cap ? cost(level) : undefined };
    },
  };
}

/** The other tracks have lifetime counters or a fixed cost per rank. */
function cumulative(
  before: number,
  after: number,
  rank: (total: number) => number,
  threshold: (level: number) => number | undefined,
): Progress {
  const earned = after - before;
  return {
    from: rank(before),
    earned,
    at(fraction) {
      const current = before + Math.floor(earned * fraction);
      const level = rank(current);
      const start = threshold(level)!;
      const next = threshold(level + 1);
      return { level, xp: current - start, goal: next === undefined ? undefined : next - start };
    },
  };
}

const totalMastery = (p: Profile) => p.mastery * masteryRequired + p.masteryXp;

export function masteryProgress(before: Profile, after: Profile) {
  return cumulative(
    totalMastery(before),
    totalMastery(after),
    (xp) => Math.floor(xp / masteryRequired),
    (level) => level * masteryRequired,
  );
}

function training(before: number[], after: number[], sheet: 'equipment' | 'defenses') {
  return after.flatMap((xp, id) => {
    if (!(xp > before[id])) return [];
    const progress = cumulative(before[id], xp, proficiency, (level) =>
      level > 50 ? undefined : proficiencyXP(level),
    );
    return [{ sheet, id, progress }];
  });
}

/** Mastery moves learned or mastered in this run. */
export function newMoves(prior: Profile, p: Profile) {
  return p.weapons.flatMap((xp, weapon) => {
    const rank = techniqueRank(proficiency(xp));
    return rank > techniqueRank(proficiency(prior.weapons[weapon])) ? [{ weapon, rank }] : [];
  });
}

export function progressGains(prior: Profile, p: Profile) {
  const oldRunes = new Map(prior.runes.map((r) => [r.id, r]));
  const oldPets = new Map(prior.pets.map((pet) => [pet.id, pet.xp]));
  return {
    tools: [
      ...training(prior.weapons, p.weapons, 'equipment'),
      ...training(prior.defenses, p.defenses, 'defenses'),
    ],
    companions: p.pets.flatMap(({ id, kind, xp }) => {
      const before = oldPets.get(id);
      return before !== undefined && xp > before
        ? [{ id, kind, progress: cumulative(before, xp, petStage, (i) => petStageXP[i]) }]
        : [];
    }),
    runes: p.runes.flatMap((r) => {
      const before = oldRunes.get(r.id);
      if (!before) return [];
      const progress = levels(before, r, true);
      return progress.earned > 0 ? [{ id: r.id, kind: r.kind, progress }] : [];
    }),
  };
}
