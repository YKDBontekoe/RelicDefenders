import { coreBonuses, coreQuality, coreRolls, defenses, isUnique, twists } from '../content';
import { economy } from './economy';
import { requireRule } from './loot';
import type { Action, Core, CoreVault, Profile } from './types';

const empty = (): CoreVault => ({ list: [], fitted: {}, shards: 0 });
/** Saved cores. Profiles without one carry no field, so read them through here. */
export const coreVault = (p: Profile): CoreVault => p.cores ?? empty();
const { limit, scrap, shatter, reroll, echo } = economy.cores;

/** Defense that a saved core belongs to. */
export const coreDefense = (core: Core) => twists[core.twist].defense;
/** Whether this core is the one equipped for its defense. */
export const coreFitted = (p: Profile, core: Core) => coreVault(p).fitted[coreDefense(core)] === core.id;
/** The named core of this kind that the player already owns. There is only ever one. */
export const ownedUnique = (vault: CoreVault, twist: number) =>
  isUnique(twist) ? vault.list.find((c) => c.twist === twist) : undefined;
/** Order from best to worst by grade, then by the average quality of the bonuses. */
export function rankCores(a: Core, b: Core) {
  const mean = ({ rolls }: Core) => (rolls ? rolls.reduce((sum, r) => sum + r.quality, 0) / rolls.length : 0);
  return b.grade - a.grade || mean(b) - mean(a);
}
/** Shards from breaking a core down. */
export const coreScrap = (core: Core) => scrap[core.grade - 1];

/** Bank the cores a mission sealed and the shards of the ones it broke. */
export function grantCores(
  p: Profile,
  sealed: readonly { twist: number; grade: number }[],
  shattered: readonly number[],
  uuid: () => string,
) {
  if (!sealed.length && !shattered.length) return;
  const vault = (p.cores ??= empty());
  for (const grade of shattered) vault.shards += shatter[grade - 1];
  for (const { twist, grade } of sealed)
    if (ownedUnique(vault, twist)) vault.shards += echo;
    else vault.list.push({ id: uuid(), twist, grade });
  while (vault.list.length > limit) {
    // A full shelf breaks down its worst spare. Equipped and named cores are never touched.
    const spare = vault.list
      .filter((c) => !coreFitted(p, c) && !isUnique(c.twist))
      .sort(rankCores)
      .at(-1)!;
    vault.shards += coreScrap(spare);
    vault.list = vault.list.filter((c) => c !== spare);
  }
}
function owned(p: Profile, id: string) {
  const core = coreVault(p).list.find((c) => c.id === id);
  requireRule(core, 'You no longer have this core.');
  return core;
}
const quality = (grade: number, rand: () => number) => {
  const [low, high] = coreQuality[grade - 1];
  return low + Math.floor(rand() * (high - low + 1));
};
/** Crack a sealed core open and roll its bonuses. */
export function openCore(p: Profile, a: Extract<Action, { type: 'openCore' }>, rand: () => number) {
  const core = owned(p, a.id);
  requireRule(!core.rolls, 'This core is already open.');
  const kinds = [...coreBonuses.keys()];
  core.rolls = Array.from({ length: coreRolls[core.grade - 1] }, () => ({
    kind: kinds.splice(Math.floor(rand() * kinds.length), 1)[0],
    quality: quality(core.grade, rand),
  }));
}
/** Break spare cores into shards. */
export function breakCores(p: Profile, a: Extract<Action, { type: 'breakCores' }>) {
  const chosen = a.ids.map((id) => owned(p, id));
  requireRule(!chosen.some((c) => coreFitted(p, c)), 'Remove this core from its defense first.');
  requireRule(!chosen.some((c) => isUnique(c.twist)), 'A named core cannot be broken down.');
  const vault = p.cores!;
  for (const core of chosen) vault.shards += coreScrap(core);
  vault.list = vault.list.filter((c) => !chosen.includes(c));
}
/** Best quality this core's grade allows. A roll there cannot improve. */
export const rollCap = (core: Core) => coreQuality[core.grade - 1][1];
/** Core shards for one reroll, set by the grade. */
export const rerollCost = (core: Core) => reroll[core.grade - 1];
/** Spend shards on one bonus. It keeps the better of the old and the new roll. */
export function rerollCore(p: Profile, a: Extract<Action, { type: 'rerollCore' }>, rand: () => number) {
  const core = owned(p, a.id);
  const roll = core.rolls?.[a.roll];
  requireRule(roll, 'Open this core first.');
  requireRule(roll.quality < rollCap(core), 'This bonus is already at its best.');
  const cost = rerollCost(core);
  requireRule(p.cores!.shards >= cost, 'Not enough core shards.');
  p.cores!.shards -= cost;
  roll.quality = Math.max(roll.quality, quality(core.grade, rand));
}
/** Equip an opened core on its defense for every hero, or clear the slot with null. */
export function fitCore(p: Profile, a: Extract<Action, { type: 'fitCore' }>) {
  requireRule(defenses[a.defense], 'Unknown defense.');
  if (a.id === null) {
    if (p.cores) delete p.cores.fitted[a.defense];
    return;
  }
  const core = owned(p, a.id);
  requireRule(coreDefense(core) === a.defense, 'This core belongs to another defense.');
  requireRule(core.rolls, 'Open this core first.');
  p.cores!.fitted[a.defense] = core.id;
}
/** Cores that are in `p` but not in an earlier copy of it. */
export function coreGains(prior: Profile, p: Profile) {
  const known = new Set(coreVault(prior).list.map((c) => c.id));
  return coreVault(p).list.filter((c) => !known.has(c.id));
}
/** Carry seasonal cores into the Eternal profile. Eternal choices win where both have one, and a second
 * copy of a named core becomes shards. */
export function mergeCores(p: Profile, season: Profile) {
  if (!season.cores) return;
  const own = (p.cores ??= empty());
  own.shards += season.cores.shards;
  const fitted = { ...season.cores.fitted };
  for (const core of season.cores.list) {
    const twin = ownedUnique(own, core.twist);
    if (!twin) own.list.push(core);
    else {
      own.shards += echo;
      // The copy that stays takes over the slot. An unopened one has to be opened first.
      if (fitted[coreDefense(core)] === core.id) {
        if (twin.rolls) fitted[coreDefense(core)] = twin.id;
        else delete fitted[coreDefense(core)];
      }
    }
  }
  own.fitted = { ...fitted, ...own.fitted };
}
