/** Pet symbols in catalog order. */
import type { Icon } from './iconShapes';

const symbols = [
  'dragon-head',
  'owl',
  'fox-head',
  'golem-head',
  'eagle-emblem',
  'slime',
  'wolf-head',
  'mimic-chest',
  'deer',
  'scarab-beetle',
  'moth',
  'otter',
  'lynx-head',
  'finch',
  'manta-ray',
];
export const petIcons = symbols.map((symbol): Icon => ({ symbol }));
