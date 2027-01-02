/** Ability symbols in catalog order: one row per hero, with the Ultimate last. */
import { type Icon, heroTints } from './iconShapes';

const symbols = [
  // Vanguard
  'shield-bash',
  'crested-helmet',
  'hunting-horn',
  'earth-crack',
  'stone-tower',
  // Arcanist
  'crystal-growth',
  'lightning-branches',
  'prism',
  'vortex',
  'burning-meteor',
  // Engineer
  'time-dynamite',
  'auto-repair',
  'gears',
  'missile-swarm',
  'beam-satellite',
  // Huntress
  'striking-arrows',
  'crown-of-thorns',
  'beast-eye',
  'wingfoot',
  'deer-head',
  // Reaper
  'bloody-sword',
  'hooded-assassin',
  'dread-skull',
  'reaper-scythe',
  'haunting',
  // Alchemist
  'round-potion',
  'small-fire',
  'bottled-bolt',
  'health-potion',
  'triorb',
];
export const abilityIcons = symbols.map((symbol, n): Icon => ({
  symbol,
  tint: heroTints[Math.floor(n / 5)],
}));
