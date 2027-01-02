import { Art } from '../common';

type Symbol = ['powers' | 'techniques' | 'pets' | 'defenses', number];
const victory: Symbol = ['techniques', 9];
// Borrow symbols that players already know from battle. Cell numbers follow each sheet.
const symbols: Record<string, Symbol> = {
  heroes: ['defenses', 17],
  wins: victory,
  wins25: ['defenses', 3],
  kills: ['techniques', 10],
  bosses: ['pets', 0],
  bossesSeen: ['pets', 0],
  fullDeck: ['techniques', 13],
  craft: ['defenses', 11],
  'craft-masterwork': ['defenses', 11],
  gold: ['pets', 7],
  drops: ['pets', 7],
  crits: ['techniques', 0],
  createdRunes: ['powers', 3],
  fusions: ['powers', 3],
  weaponsUsed: ['techniques', 3],
  bestWeapon: ['techniques', 7],
  defensesUsed: ['defenses', 0],
  bestDefense: ['defenses', 2],
  repairs: ['techniques', 12],
  mapsSeen: ['defenses', 18],
  allMaps: ['powers', 9],
  secrets: ['defenses', 17],
  homeSecrets: ['defenses', 18],
  partyWins: ['techniques', 13],
  revives: ['powers', 5],
  raids: ['defenses', 3],
  hardcore: ['defenses', 16],
  flawless: ['powers', 0],
  hybrid: ['techniques', 1],
  decorations: ['defenses', 0],
  modded: ['powers', 8],
  rare: ['pets', 1],
  endless: ['defenses', 19],
};
export function MedalArt({ metric }: { metric: string }) {
  const [sheet, n] = symbols[metric] ?? victory;
  return <Art sheet={sheet} n={n} />;
}
