import type { FittedTwist, FormId, TechniqueRank } from '../content';
import type { Appearance, GearFinish } from '../progression/types';

/** Percent modifiers, except flat counts multishot through echoes. All optional. */
export type Stat =
  | 'damage'
  | 'speed'
  | 'range'
  | 'health'
  | 'armor'
  | 'move'
  | 'jump'
  | 'crit'
  | 'critDamage'
  | 'weakpoint'
  | 'reload'
  | 'magazine'
  | 'dodge'
  | 'towerDamage'
  | 'towerSpeed'
  | 'towerRange'
  | 'towerHealth'
  | 'towerCost'
  | 'repair'
  | 'mana'
  | 'abilityDamage'
  | 'cooldown'
  | 'resource'
  | 'ultimate'
  | 'petDamage'
  | 'petCooldown'
  | 'healing'
  | 'splash'
  | 'elemental'
  | 'duration'
  | 'bossDamage'
  | 'eliteDamage'
  | 'lifesteal'
  | 'execute'
  | 'knockback'
  | 'regen'
  | 'multishot'
  | 'ricochet'
  | 'pierce'
  | 'homing'
  | 'split'
  | 'critBlast'
  | 'echoes'
  | 'chainOnCrit'
  | 'summonOnCrit';
/** Sparse modifiers from the build. A missing stat adds zero before the relevant cap or multiplier. */
export type Stats = Partial<Record<Stat, number>>;
/** Movement skill requested by a held input. The active hero must have the corresponding unlock. */
export type Mobility = 'airDash' | 'wallRun' | 'glide' | 'grapple' | 'slam' | 'teleport';
/** One slot in a combat build. Resolve `id` in the slot’s catalog and apply its own stat bonuses. */
export interface Tool {
  id: number;
  element?: number;
  stats?: Stats;
  skin?: number;
  finish?: GearFinish;
  /** Mastery step of a weapon. Omitted until its move is learned. */
  technique?: TechniqueRank;
  /** Boss whose power the weapon or relic in this slot carries. */
  power?: number;
  /** Behavior twist fitted to a defense. */
  twist?: FittedTwist;
}
/**
 * Server projection of one equipped hero. The order of weapons and defenses defines command slots.
 * Keep owned item IDs and unequipped inventory outside the mission.
 */
export interface HeroBuild {
  id: string;
  name: string;
  classId: number;
  level: number;
  /** Times this hero started over from level 100. Shown to the party, without an effect of its own. */
  prestige?: number;
  appearance?: Appearance;
  weapons: Tool[];
  defenses: Tool[];
  abilities: Tool[];
  ultimate: Tool;
  pet?: Tool & { stage: number; rare: boolean; accessory: number; form?: FormId };
  stats?: Stats;
  mobility?: Mobility[];
  /** Bosses whose powers come with worn equipment. */
  powers?: number[];
}
