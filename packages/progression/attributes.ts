import type { Stats } from '../sim/types';
import { formatStats } from './catalog';
import { requireRule } from './loot';
import type { Hero } from './types';

/** Stable attribute identifiers saved on heroes. Append new ones, never reorder. */
export const AttributeId = {
  Strength: 0,
  Vitality: 1,
  Agility: 2,
  Precision: 3,
  Intellect: 4,
  Fortification: 5,
  Bond: 6,
  Wisdom: 7,
} as const;
/** Each attribute can be chosen this many times per hero, so no single stat grows without limit. */
export const attributeCap = 3;
/** Extra hero XP in percent for each rank of Wisdom, until level 100. */
export const wisdomXp = 15;

interface Attribute {
  name: string;
  stats: Stats;
  description: string;
}
const attribute = (name: string, stats: Stats, description = formatStats(stats)): Attribute => ({
  name,
  stats,
  description,
});
/** Permanent bonuses for one rank. A hero chooses one attribute at every prestige. */
export const attributes: readonly Attribute[] = [
  attribute('Strength', { damage: 12, critDamage: 8 }),
  attribute('Vitality', { health: 12, regen: 6 }),
  attribute('Agility', { move: 4, dodge: 10 }),
  attribute('Precision', { crit: 4, weakpoint: 10 }),
  attribute('Intellect', { abilityDamage: 12, ultimate: 8 }),
  attribute('Fortification', { towerDamage: 10, towerHealth: 10 }),
  attribute('Bond', { petDamage: 15, petCooldown: 8 }),
  attribute('Wisdom', {}, '+' + wisdomXp + '% hero XP until level 100'),
];

type Prestiged = Pick<Hero, 'prestige' | 'attributes'>;
/** Times this hero has chosen one attribute. */
export const attributeRank = (hero: Pick<Hero, 'attributes'>, id: number) =>
  hero.attributes?.filter((choice) => choice === id).length ?? 0;
/** Choices the hero has earned but not made. Heroes from before attributes existed have one per rank. */
export const attributeChoices = (hero: Prestiged) =>
  Math.max(0, Math.min(hero.prestige, attributes.length * attributeCap) - (hero.attributes?.length ?? 0));
/** Combined bonuses of every chosen attribute. */
export const attributeStats = (hero: Pick<Hero, 'attributes'>): Stats[] =>
  (hero.attributes ?? []).flatMap((id) => attributes[id]?.stats ?? []);
/** Spend one choice for good. */
export function chooseAttribute(hero: Hero, id: number) {
  requireRule(attributes[id], 'Unknown attribute.');
  requireRule(attributeChoices(hero) > 0, 'Prestige to choose another attribute.');
  requireRule(
    attributeRank(hero, id) < attributeCap,
    attributes[id].name + ' is already at its highest rank.',
  );
  hero.attributes = [...(hero.attributes ?? []), id];
}
/** Hero XP from one award. Mastery overflow at level 100 stays the same for everyone. */
export const heroXp = (hero: Pick<Hero, 'level' | 'attributes'>, xp: number) =>
  hero.level < 100 ? Math.round(xp * (1 + (attributeRank(hero, AttributeId.Wisdom) * wisdomXp) / 100)) : xp;
