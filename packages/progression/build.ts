import { economy } from './economy';
import { curseStats } from './curses';
import {
  bonusValue,
  classes,
  CoreBonusId,
  novaGrade,
  perfectQuality,
  techniqueRank,
  type FittedTwist,
} from '../content';
import type { HeroBuild, Mobility, Stats, Tool } from '../sim/types';
import { addStats, availableAppearance, fits, gearFinish, petGear, petSkills, sets, RoomId } from './catalog';
import { bagSpace, bindEquipped, findById, itemStats, requireRule, resolvedElement } from './loot';
import { attributeStats } from './attributes';
import { skillPoints, skillPreview, skillTree, unlocked } from './skills';
import type { Core, Hero, Inspection, Loadout, Pet, Profile } from './types';

/** Hero XP spent to leave the current level. At level 100, settlement sends overflow to mastery. */
export const xpRequired = (level: number) => 80 + 20 * level;
/** Excess hero XP consumed for each account mastery rank. */
export const masteryRequired = 2500;
/** Converts cumulative weapon or defense XP to a whole rank, capped at 50. */
export const proficiency = (xp: number) => Math.min(50, Math.floor(Math.sqrt(xp / 16)));
/** Core equipped on a defense. Every hero shares it. */
export const fittedCore = (p: Profile, defense: number) => {
  const id = p.cores?.fitted[defense];
  return id === undefined ? undefined : p.cores!.list.find((c) => c.id === id && c.rolls);
};
/** Whether an opened core has the special look. */
export const isPerfect = (core: Pick<Core, 'grade' | 'rolls'>) =>
  core.grade === novaGrade && !!core.rolls?.every((r) => r.quality >= perfectQuality);
/** Split an opened core into its twist and the ordinary stats of its bonuses. */
export function coreTool(core: Core): { twist: FittedTwist; stats: Stats } {
  const twist: FittedTwist = { id: core.twist, grade: core.grade };
  const stats: Stats = {};
  for (const { kind, quality } of core.rolls ?? []) {
    const n = bonusValue(kind, quality);
    if (kind === CoreBonusId.Steady) twist.steady = n;
    else if (kind === CoreBonusId.Potent) twist.potent = n;
    else if (kind === CoreBonusId.Sturdy) stats.towerHealth = n;
    else if (kind === CoreBonusId.Thrifty) stats.towerCost = n;
    else stats.repair = n;
  }
  if (isPerfect(core)) twist.perfect = true;
  return { twist, stats };
}
/** Minimum cumulative XP for a weapon or defense rank from zero through 50. */
export const proficiencyXP = (level: number) => 16 * level * level;
/** XP spent on one rune level. Level 10 runes stop accumulating XP. */
export const runeXP = (level: number) => 80 + 20 * level;
/** Lifetime XP required to reach Hatchling, Young and Mature. */
export const petStageXP = [0, 700, 3600] as const;
/** Growth stage from lifetime companion XP. Leveling never spends this XP. */
export const petStage = (xp: number): 0 | 1 | 2 => (xp >= petStageXP[2] ? 2 : xp >= petStageXP[1] ? 1 : 0);
/** Total skill selections a companion can sustain at its current growth stage. */
export const petPoints = (pet: Pet) => 1 + 2 * pet.stage;
/** Charge for changing to nondefault companion gear. The plain collar is free. */
export function petGearCost(p: Profile) {
  const { mira } = economy;
  return {
    gold: Math.round(mira.petGear * (1 - p.home.rooms[RoomId.PetSanctuary] * mira.room)),
    essence: mira.petEssence,
  };
}
/** Valor charged for changing to a nonzero accessory. Removing one is free. */
export const accessoryCost = { valor: economy.mira.accessoryValor };

/** Counts equipped pieces by set ID. Standalone gear contributes to no set. */
export function setCounts(p: Profile, hero: Hero): number[] {
  const counts = sets.map(() => 0);
  for (const id of hero.gear) {
    const gear = p.items.find((i) => i.id === id);
    if (gear && gear.set >= 0) counts[gear.set]++;
  }
  return counts;
}

/**
 * Resolves a saved hero for combat. Armor, sets and companions affect the hero. Weapon and relic
 * bonuses stay on their respective tools.
 */
export function buildHero(p: Profile, h: Hero): HeroBuild {
  const skills = h.skills.map((id) => skillTree[id]);
  const mobility: Mobility[] = [];
  const mastery = Math.min(10, p.mastery * 0.25);
  const stats: Stats = { health: mastery, damage: mastery, towerDamage: mastery };
  for (const n of skills) {
    if (n.mobility) mobility.push(n.mobility);
    if (n.tree === 'class' || (n.tree === 'shared' && n.weapon === undefined)) addStats(stats, n.stats);
  }
  addStats(stats, ...attributeStats(h));
  // Curses always affect the wearer, even when carried by a weapon or
  // a relic. Aggregate separately so swapping hands cannot hide a cost.
  const sealed = p.items.filter((item) => item.merchant?.curses.length && h.gear.includes(item.id));
  if (sealed.length) addStats(stats, curseStats(sealed));
  const appearance = availableAppearance(p, h.appearance);
  const worn: number[] = [];
  for (let i = 2; i < 12; i++) {
    const gear = p.items.find((g) => g.id === h.gear[i]);
    if (!gear) continue;
    addStats(stats, itemStats(p, gear, false));
    if (gear.unique >= 0) worn.push(gear.unique);
    if (gear.skin && (!appearance.armor || i === 3)) appearance.armor = gear.skin;
  }
  setCounts(p, h).forEach((pieces, i) => {
    for (let n = 0; n < 3; n++) if (pieces >= 2 * (n + 1)) addStats(stats, sets[i].bonuses[n]);
  });
  const tool = (type: 'weapon' | 'defense' | 'ability', id: number, slot = -1): Tool => {
    const power: Stats = {};
    const gear = p.items.find((item) => item.id === h.gear[slot]);
    if (type === 'weapon') id = gear?.weapon ?? classes[h.classId].weapons[slot];
    const part: Tool = { id, stats: power };
    if (type === 'weapon') {
      const level = proficiency(p.weapons[id]);
      power.damage = level * 0.5;
      const rank = techniqueRank(p.practice?.[id] ?? 0);
      if (rank) part.technique = rank;
    }
    if (type === 'defense') {
      power.towerDamage = proficiency(p.defenses[id]) * 0.5;
      const core = fittedCore(p, id);
      if (core) {
        const { twist, stats } = coreTool(core);
        part.twist = twist;
        addStats(power, stats);
      }
    }
    for (const n of skills)
      if (type === 'weapon' ? n.weapon === id : n.tree === type && n.subject === id) {
        addStats(power, n.stats);
        if (n.element) part.element = n.element;
      }
    if (gear) {
      addStats(power, itemStats(p, gear, false));
      const el = resolvedElement(p, gear);
      if (el) part.element = el;
      part.skin = gear.skin;
      const finish = gearFinish(gear.tier);
      if (type === 'weapon' && finish) part.finish = finish;
      if (gear.unique >= 0) part.power = gear.unique;
    }
    return part;
  };
  const result: HeroBuild = {
    id: h.id,
    name: h.name,
    classId: h.classId,
    level: h.level,
    appearance,
    stats,
    mobility,
    weapons: [tool('weapon', 0, 0), tool('weapon', 0, 1)],
    defenses: h.defenses.map((id, i) => tool('defense', id, 12 + i)),
    abilities: h.abilities.map((id) => tool('ability', id)),
    ultimate: tool('ability', h.ultimate),
  };
  if (h.prestige) result.prestige = h.prestige;
  if (worn.length) result.powers = worn;
  const pet = p.pets.find((x) => x.id === h.pet);
  if (pet) {
    result.pet = { id: pet.kind, stage: pet.stage, rare: pet.rare, accessory: pet.accessory };
    if (pet.form !== undefined) result.pet.form = pet.form;
    addStats(
      stats,
      { petDamage: pet.stage * 8 },
      petGear[pet.gear].stats,
      ...pet.skills.map((id) => petSkills[id].stats),
    );
  }
  return result;
}
/** Builds the active deck in saved order. A dangling hero ID raises RuleError. */
export function toLoadout(p: Profile): HeroBuild[] {
  return p.deck.map((id) => buildHero(p, findById(p.heroes, id, 'hero')));
}
/**
 * Projects the roster, headquarters and equipped gear for another player. Inventory IDs, source drops
 * and party restrictions stay private.
 */
export function inspection(p: Profile): Inspection {
  const active = toLoadout(p);
  return {
    id: p.id,
    name: p.name,
    code: p.code,
    realm: p.realm,
    deck: active,
    home: p.home,
    shop: p.shop,
    gear: p.deck.map((id) =>
      findById(p.heroes, id, 'hero').gear.flatMap((itemId, slot) => {
        const item = p.items.find((i) => i.id === itemId);
        if (!item) return [];
        const { name, tier, level, weapon, element, set, unique, affixes, effects, skin } = item;
        return [{ name, tier, level, slot, weapon, element, set, unique, affixes, effects, skin }];
      }),
    ),
    pets: p.pets
      .filter((pet) => !p.deck.some((id) => p.heroes.find((h) => h.id === id)?.pet === pet.id))
      .map(({ kind, stage, rare, accessory, form }) => ({
        kind,
        stage,
        rare,
        accessory,
        ...(form !== undefined && { form }),
      })),
    display: p.heroes.filter((h) => !p.deck.includes(h.id)).map((h) => buildHero(p, h)),
  };
}
/**
 * Equips an owned item, moving it from another hero if needed, or clears a slot with null. Rejects
 * incompatible or escrowed gear. The displaced item goes to overflow if the bag is full.
 */
export function setEquipment(p: Profile, hero: Hero, slot: number, id: string | null) {
  const previous = hero.gear[slot];
  if (previous === id) return;
  if (id) {
    const item = findById(p.items, id, 'equipment');
    requireRule(fits(item, slot), 'That gear does not fit this slot.');
    requireRule(item.location !== 'escrow', 'Withdraw this item first.');
    // Explicit equipping is also an ownership-preserving move from another hero.
    for (const h of p.heroes) {
      const index = h.gear.indexOf(id);
      if (index !== -1) h.gear[index] = null;
    }
    item.location = 'equipped';
    bindEquipped(item);
  }
  if (previous) {
    const old = findById(p.items, previous, 'equipment');
    old.location = bagSpace(p) <= 0 ? 'overflow' : 'bag';
  }
  hero.gear[slot] = id;
}
/** Moves an owned companion to this hero, clearing its previous assignment. Null dismisses it. */
export function assignPet(p: Profile, hero: Hero, id: string | null) {
  if (id) {
    findById(p.pets, id, 'companion');
    for (const h of p.heroes) if (h.pet === id) h.pet = null;
  }
  hero.pet = id;
}
/**
 * Copies the active build into an existing preset or the next free slot. Skipping slots or exceeding
 * eight presets raises RuleError.
 */
export function saveLoadout(h: Hero, index: number, name?: string) {
  requireRule(index <= h.loadouts.length && index < 8, 'Choose one of eight loadout slots.');
  const { gear, pet, skills, abilities, defenses, ultimate } = h;
  h.loadouts[index] = structuredClone({
    name: name ?? 'Build ' + (index + 1),
    gear,
    pet,
    skills,
    abilities,
    defenses,
    ultimate,
  });
}
/**
 * Applies a preset against current skills, unlocks and inventory. Discard the working profile on
 * failure because earlier changes may already be applied.
 */
export function restoreLoadout(p: Profile, h: Hero, loadout: Loadout) {
  const problem = skillPreview({ ...h, skills: loadout.skills }, loadout.skills, skillPoints(p, h));
  requireRule(!problem, problem);
  h.skills = [...loadout.skills];
  h.defenses = [...loadout.defenses];
  h.abilities = [...loadout.abilities];
  h.ultimate = loadout.ultimate;
  requireRule(
    h.abilities.every((id) => unlocked(h, 'ability', id)) &&
      h.defenses.every((id) => unlocked(h, 'defense', id)) &&
      unlocked(h, 'ultimate', h.ultimate),
    'Some tools are locked.',
  );
  loadout.gear.forEach((id, slot) => setEquipment(p, h, slot, id));
  assignPet(p, h, loadout.pet);
}

/** Resolve permanent defenses from an owned hero, including unlocked tools outside the deck.
 * An unequipped tool cannot borrow another tool's relic. */
export function castleTool(profile: Profile, heroId: string, kind: number) {
  const hero = profile.heroes.find((h) => h.id === heroId);
  requireRule(
    hero && unlocked(hero, 'defense', kind),
    'Recruit or unlock the source hero and defense first.',
  );
  const source = buildHero(profile, hero);
  let tool = source.defenses.find((t) => t.id === kind);
  if (!tool) {
    const gear = hero.gear.slice();
    gear[12] = null;
    tool = buildHero(profile, { ...hero, defenses: [kind, ...hero.defenses.slice(1)], gear }).defenses[0];
  }
  return { source, tool };
}
