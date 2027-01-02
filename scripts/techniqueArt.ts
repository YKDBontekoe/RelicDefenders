/** Mastery move symbols in weapon order. */
import type { Icon } from './iconShapes';

const symbols = [
  'bullseye',
  'jump-across',
  'broken-wall',
  'bullets',
  'rocket',
  'pierced-body',
  'harpoon-chain',
  'crystal-wand',
  'electric-whip',
  'winged-sword',
  'thrown-knife',
  'scythe',
  'thor-hammer',
  'shield-echoes',
  'smoke-bomb',
];
export const techniqueIcons = symbols.map((symbol): Icon => ({ symbol }));
