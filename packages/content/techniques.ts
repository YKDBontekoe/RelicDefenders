import type { CatalogTable } from './ids';
import { WeaponId } from './ids';

/** Steps of a weapon's mastery. Zero is untrained. */
export const MasteryRank = {
  Untrained: 0,
  Learned: 1,
  Momentum: 2,
  Evolved: 3,
  Holster: 4,
  Mastered: 5,
} as const;
/** One of the steps in {@link MasteryRank}. */
export type TechniqueRank = (typeof MasteryRank)[keyof typeof MasteryRank];
interface MasteryStep {
  rank: TechniqueRank;
  /** Total practice that reaches this step. */
  practice: number;
  name: string;
  /** What it adds to every weapon. Empty where the weapon's own move says it. */
  text: string;
}
/** What each step of a weapon's mastery adds, and the practice it takes. A full mission is worth about 100. */
export const masterySteps: readonly MasteryStep[] = [
  { rank: MasteryRank.Learned, practice: 400, name: 'Learned', text: '' },
  {
    rank: MasteryRank.Momentum,
    practice: 1200,
    name: 'Momentum',
    text: 'Enemies you defeat with this weapon bring the move back sooner. Elites and bosses count for more.',
  },
  { rank: MasteryRank.Evolved, practice: 3000, name: 'Evolved', text: '' },
  {
    rank: MasteryRank.Holster,
    practice: 6000,
    name: 'Quick holster',
    text: 'The move comes back twice as fast while you fight with another weapon or hero.',
  },
  {
    rank: MasteryRank.Mastered,
    practice: 10000,
    name: 'Mastered',
    text: 'Hold two uses of the move at once.',
  },
];
/** Which step an amount of practice has reached. */
export const techniqueRank = (practice: number) =>
  masterySteps.filter((step) => practice >= step.practice).length as TechniqueRank;
/** What a step does for this weapon, in the player's words. */
export function stepText(weapon: number, rank: number) {
  const { description, evolved } = techniques[weapon];
  return rank === MasteryRank.Learned
    ? description
    : rank === MasteryRank.Evolved
      ? evolved
      : masterySteps[rank - 1].text;
}
/** Uses of the move at hand after this many ticks of rest are left. A mastered move holds two. */
export function moveUses(weapon: number, rank: number, rest: number) {
  if (!rank) return 0;
  if (rank < MasteryRank.Mastered) return +!rest;
  return rest ? +(rest <= techniques[weapon].cooldown * 30) : 2;
}

/** The player-facing contract of one mastery move. */
export interface Technique {
  name: string;
  /** What the move does, in the player's words. */
  description: string;
  /** What the evolved form adds. */
  evolved: string;
  /** Seconds before the move is ready again. */
  cooldown: number;
  /** Ticks to a full charge for a move that is held and released. */
  charge?: number;
  /** Ticks after the press during which the move keeps the weapon busy. */
  busy?: number;
}
/** One move per weapon. IDs are weapon IDs. Damage is a multiple of one ordinary hit in the simulation. */
export const techniques: CatalogTable<typeof WeaponId, Technique> = {
  [WeaponId.AssaultRifle]: {
    name: 'Tracer round',
    description: 'Tag an enemy for 6 seconds. Your bullets bend toward it wherever you aim.',
    evolved: 'When the target falls, the tag jumps to the nearest enemy.',
    cooldown: 12,
  },
  [WeaponId.Shotgun]: {
    name: 'Blast jump',
    description: 'Fire both barrels. Enemies in front are thrown back and you are launched the other way.',
    evolved: 'Fire a second blast within 3 seconds, even in midair.',
    cooldown: 9,
  },
  [WeaponId.SniperRifle]: {
    name: 'Wallbreaker',
    description: 'Hold to charge, then fire through walls and every enemy in line.',
    evolved: 'Hit a weak point to have it ready again in 2 seconds.',
    cooldown: 14,
    charge: 30,
  },
  [WeaponId.Minigun]: {
    name: 'Lead curtain',
    description: 'For 4 seconds, shoot enemy projectiles out of the air and slow anyone who walks in.',
    evolved: 'The curtain covers every side instead of only the front.',
    cooldown: 16,
    busy: 120,
  },
  [WeaponId.RocketLauncher]: {
    name: 'Guided rocket',
    description: 'Hold to steer a heavy rocket with your aim. Release to detonate it.',
    evolved: 'Releasing it also splits off four homing rockets.',
    cooldown: 13,
  },
  [WeaponId.Bow]: {
    name: 'Skewer',
    description: 'One arrow drags up to three ground enemies along its path and pins them together.',
    evolved: 'Catches six. Pinned enemies share a part of every hit for 5 seconds.',
    cooldown: 12,
  },
  [WeaponId.Crossbow]: {
    name: 'Harpoon',
    description: 'Yank a small enemy to your feet, or reel yourself in to a wall or a larger one.',
    evolved: 'Arriving, or landing your catch, stuns everything nearby.',
    cooldown: 8,
  },
  [WeaponId.Staff]: {
    name: 'Mirror focus',
    description:
      'Leave a floating focus for 8 seconds. It repeats your orbs at half strength from where it stands.',
    evolved: 'Press again to trade places with the focus.',
    cooldown: 15,
  },
  [WeaponId.Wand]: {
    name: 'Arc leash',
    description:
      'Tie lightning to an enemy for 6 seconds. It burns everyone who touches the line between you.',
    evolved: 'Ties a second enemy, and a loose end jumps to someone new.',
    cooldown: 13,
  },
  [WeaponId.Greatsword]: {
    name: 'Falling cleave',
    description: 'Leap up to 13 meters to where you aim and bring the blade down on landing.',
    evolved: 'The landing sends a crack 14 meters straight ahead.',
    cooldown: 10,
  },
  [WeaponId.DualDaggers]: {
    name: 'Knife step',
    description: 'Throw a knife that sticks. Press again to appear beside it and cut everyone around you.',
    evolved: 'Press a third time to slip back to where you came from.',
    cooldown: 10,
  },
  [WeaponId.Scythe]: {
    name: 'Reap',
    description: 'Hook every enemy in front of you and drag them to your feet.',
    evolved: 'Enemies below 30% health do not survive the pull. Bosses are immune.',
    cooldown: 11,
  },
  [WeaponId.Hammer]: {
    name: 'Hammer throw',
    description:
      'Hold for distance, then throw. It hits on the way out and back. Press again to call it early.',
    evolved: 'Catching it sends a shockwave out around you.',
    cooldown: 10,
    charge: 24,
  },
  [WeaponId.SwordAndShield]: {
    name: 'Shield throw',
    description:
      'Your shield bounces between four enemies and interrupts each one. You cannot block until it returns.',
    evolved: 'Bounces to six, and everyone it hits turns on you.',
    cooldown: 9,
  },
  [WeaponId.GrenadeLauncher]: {
    name: 'Gas canister',
    description: 'Leaves a poison cloud for 8 seconds. Any grenade of yours that bursts inside sets it off.',
    evolved: 'The canister leaves another cloud at each bounce, and clouds set each other off.',
    cooldown: 14,
  },
};
