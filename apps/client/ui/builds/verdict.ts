import type { Gear, Hero, Profile } from '../../../../packages/progression';
import { compareGear } from '../../play/pickups';

type View = NonNullable<ReturnType<typeof compareGear>>;

/** Every change counts once. Only a clean sweep is called an upgrade, because the game cannot know
 * whether a player values speed over health. */
export function verdict(changes: { value: number }[], powerGained: boolean, powerLost: boolean) {
  const better = changes.filter((c) => c.value > 0).length + +powerGained;
  const worse = changes.filter((c) => c.value < 0).length + +powerLost;
  const title = !better && !worse ? 'No difference' : !worse ? 'Upgrade' : !better ? 'Weaker' : 'Trade-off';
  return { better, worse, title };
}

export function viewVerdict({ gear, worn, changes }: Pick<View, 'gear' | 'worn' | 'changes'>) {
  const swapped = gear.unique !== worn?.unique;
  return verdict(changes, swapped && gear.unique >= 0, swapped && (worn?.unique ?? -1) >= 0);
}

/** Decides every green arrow, so an arrow never contradicts the comparison of the same item. */
export const isUpgrade = (view: Pick<View, 'gear' | 'worn' | 'changes'>) =>
  viewVerdict(view).title === 'Upgrade';

export function upgradesHero(p: Profile, h: Hero, g: Gear) {
  if (h.gear.includes(g.id)) return false;
  // Another player's item can hold runes that this profile knows nothing about.
  if (g.sockets.some((id) => id && !p.runes.some((rune) => rune.id === id))) return false;
  const view = compareGear(p, { id: h.id, weapon: 0 }, g, -1);
  return !!view && isUpgrade(view);
}
