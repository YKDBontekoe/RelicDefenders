import { milestonesBetween, pointRules } from '../../../packages/progression/skills';
import type { Player, Rise, Snapshot } from '../../../packages/sim/types';

export interface LevelUp {
  /** Distinguishes two gains in a row. */
  key: string;
  hero: string;
  name: string;
  classId: number;
  from: number;
  to: number;
  points: number;
  /** Passed a tenth level, which gives extra points and the golden version of the moment. */
  grand: boolean;
  others: { name: string; classId: number; to: number }[];
}
/** A reward older than this arrived through a reconnect and is no longer news. */
const freshTicks = 90;

/** The gain a player made between two states of the same run. */
export function newRise(old: Snapshot | undefined, s: Snapshot | undefined, id: string): Rise | undefined {
  if (!old || !s || old.config.runId !== s.config.runId) return;
  const rise = s.players.find((p) => p.id === id)?.rise;
  if (!rise || s.tick - rise.tick > freshTicks) return;
  return rise.tick === old.players.find((p) => p.id === id)?.rise?.tick ? undefined : rise;
}
/** Lead with the hero in play. The rest of the deck earns the same XP and follows in one line. */
export function describeRise(p: Player, rise: Rise): LevelUp | undefined {
  const rows = rise.gains.flatMap((gain) => {
    const hero = p.deck.find((h) => h.id === gain.hero);
    return hero ? [{ ...gain, name: hero.name, classId: hero.classId }] : [];
  });
  const lead = rows.find((r) => r.hero === p.deck[p.active]?.id) ?? rows[0];
  if (!lead) return;
  const { hero, name, classId, from, to } = lead;
  const milestones = milestonesBetween(from, to);
  return {
    key: rise.tick + hero,
    hero,
    name,
    classId,
    from,
    to,
    points: to - from + milestones * pointRules.milestone,
    grand: milestones > 0,
    others: rows.filter((r) => r !== lead).map((r) => ({ name: r.name, classId: r.classId, to: r.to })),
  };
}
/** Whether a teammate's name should still announce a new level. */
export const risen = (p: Player, tick: number) => !!p.rise && tick >= p.rise.tick && tick - p.rise.tick < 120;
