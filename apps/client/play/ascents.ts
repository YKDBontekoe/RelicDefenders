import type { Snapshot } from '../../../packages/sim/types';

export interface Ascent {
  player: string;
  name: string;
  hero: string;
  rank: number;
}
/** Party members whose hero reached a higher prestige between two states. A hero that merely joined
 * the deck or a player who just arrived is no news. */
export function ascents(old: Snapshot | undefined, s: Snapshot | undefined): Ascent[] {
  // A hero can only prestige at camp or in the headquarters, and only the latter is shared.
  if (!old || !s || s.phase !== 'fortress' || old.config.runId !== s.config.runId) return [];
  return s.players.flatMap((p) => {
    const before = old.players.find((v) => v.id === p.id);
    if (!before || before.deck === p.deck) return [];
    return p.deck.flatMap((hero) => {
      const rank = hero.prestige ?? 0;
      const prior = before.deck.find((v) => v.id === hero.id);
      return prior && rank > (prior.prestige ?? 0)
        ? [{ player: p.id, name: p.name, hero: hero.name, rank }]
        : [];
    });
  });
}
