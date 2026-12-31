import { emberfall } from './emberfall';
import { regions } from './regions';
import { boss, hearth, outcome } from './scenes';
import type { Theme } from './theme';

/** Every piece in the game, by the name used on the command line of scripts/score.ts. */
export const themes: Record<string, () => Theme> = {
  hearth,
  boss,
  outcome,
  region0: emberfall,
  ...Object.fromEntries(regions.map((theme, i) => [`region${i + 1}`, theme])),
};
