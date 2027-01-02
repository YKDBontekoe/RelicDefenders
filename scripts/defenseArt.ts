/** Defense symbols in catalog order, four per hero. They sit higher to clear the price on the build bar. */
import { defenses } from '../packages/content';
import { type Icon, heroTints } from './iconShapes';

const symbols = [
  // Vanguard
  'defensive-wall',
  'spiked-fence',
  'cannon',
  'vertical-banner',
  // Arcanist
  'snowflake-1',
  'tesla-coil',
  'laser-precision',
  'concentration-orb',
  // Engineer
  'sentry-gun',
  'delivery-drone',
  'mortar',
  'anvil-impact',
  // Huntress
  'ballista',
  'wolf-trap',
  'stalactites',
  'scarecrow',
  // Reaper
  'raise-skeleton',
  'lantern-flame',
  'dungeon-gate',
  'spinning-blades',
  // Alchemist
  'poison-gas',
  'flamethrower',
  'bubbling-bowl',
  'land-mine',
];
export const defenseIcons = defenses.map(({ classId }, n): Icon => ({
  symbol: symbols[n],
  tint: heroTints[classId],
}));
