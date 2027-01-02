/** Boss power symbols in catalog order. */
import type { Icon } from './iconShapes';

const symbols = [
  'fire-shield',
  'thorny-vine',
  'wave-crest',
  'crystal-shine',
  'snowing',
  'volcano',
  'lightning-storm',
  'eclipse',
  'breaking-chain',
  'implosion',
];
export const powerIcons = symbols.map((symbol): Icon => ({ symbol }));
