import { EnemyId, enemyById, ModifierId } from '../content';
import { StopId, journeyRules } from '../content/journey';
import type { Arena, Spawn } from './arena';
import { currentStop } from './route';
import { assault, rank } from '../content/assault';
import { HZ } from './move';

/** Apply region, wave and Rift modifiers to every enemy. Scheduled troops have
 * their own gradual health and damage curves. Encounters retain their full scaling. */
export function pressure(a: Arena, scheduled: boolean) {
  const d = a.config.difficulty;
  const rift = d >= 6 ? Math.pow(d - 5, 0.82) * 0.45 : 0;
  const base = rank(d).pressure;
  const level = scheduled ? 1 + rift / base : base + rift;
  return (
    level *
    (1 + a.world.map * assault.regionGrowth) *
    (1 + Math.min(a.world.wave - 1, 15) * assault.waveGrowth) *
    (1 + assault.dangerGrowth * a.danger) *
    (a.activity.rules.endless ? 1 + Math.max(0, a.world.wave - 5) * assault.endlessGrowth : 1)
  );
}

interface Schedule {
  size: number;
  gates: number;
  roster: readonly number[];
  formation?: readonly (readonly number[])[];
  dispatch: number;
  count: number;
  rand: () => number;
}

function column(main: number, gates: number, pack: number, index: number, tactic: number, split: boolean) {
  // A third gate joins the mixed push on Nightmare and above. Spread pressure
  // across the front instead of stacking every body in the same splash radius.
  if (split && tactic === 4) return (main + (index % 3) * Math.floor(gates / 3)) % gates;
  const flank = tactic === 2 ? index < 2 : index >= Math.ceil(pack * 0.7);
  return flank ? (main + Math.ceil(gates / 2)) % gates : main;
}

/** Preserve authored indoor formations. Outside, pair attacks at opposite gates
 * with rotating columns of infantry, fast flankers and ranged support. */
export function troops(a: Arena, { size, gates, roster, formation, dispatch, count, rand }: Schedule) {
  const { difficulty } = a.config,
    { wave } = a.world;
  const pack =
    rank(difficulty).packBonus +
    (formation
      ? 3 + Math.floor(wave / 2)
      : assault.pack + Math.min(assault.packGrowth, Math.floor(wave / 3)) + Math.floor((size - 1) / 2));
  const groups = Math.ceil(count / pack);
  const gap = ((dispatch - assault.tailSeconds) * HZ) / groups;
  const chance =
    (a.has(ModifierId.Vanguard) ? assault.vanguardChance : 0) +
    Math.min(assault.eliteLimit, assault.eliteChance * difficulty) +
    a.danger * assault.dangerChance +
    (currentStop(a)?.kind === StopId.Warband ? journeyRules.warbandElites : 0);
  const front = roster.filter((k) => enemyById[k].armored);
  const flank = roster.filter((k) => enemyById[k].speed >= 3);
  const support = roster.filter((k) => enemyById[k].reach >= 4);
  const first = Math.floor(rand() * gates),
    pattern = Math.floor(rand() * 5);
  const pick = (options: readonly number[]) => options[Math.floor(rand() * options.length)];
  const list: Spawn[] = [];
  for (let group = 0; group < groups; group++) {
    const ordered = formation?.[(group + 2 * (wave - 1)) % formation.length];
    const main = (first + group) % gates;
    const tactic = (group + pattern + wave) % 5;
    const offset = (index: number) => (index % assault.rushEvery === 0 && index > 0 ? assault.rushLead : 0);
    const start = assault.opening + gap * (group - offset(group));
    const interval = Math.min(assault.spacing, (gap * (1 - offset(group + 1))) / pack);
    for (let j = 0; j < pack && list.length < count; j++) {
      const lane = ordered
        ? ordered[j % ordered.length]
        : column(main, gates, pack, j, tactic, difficulty >= 2 && gates >= 3);
      let kind: number;
      if ((wave === 1 && list.length < 2) || tactic === 0) kind = EnemyId.Grunt;
      else if (tactic === 1 && j === 0 && front.length) kind = pick(front);
      else if (tactic === 2 && j < 2 && flank.length) kind = pick(flank);
      else if (tactic === 3 && j === pack - 1 && support.length) kind = pick(support);
      else kind = rand() < 0.28 ? EnemyId.Grunt : pick(roster);
      const due = Math.round(start + j * interval);
      list.push({ kind, due, lane, boss: -1, elite: rand() < chance });
      a.world.forecast[kind]++;
    }
  }
  return list;
}
