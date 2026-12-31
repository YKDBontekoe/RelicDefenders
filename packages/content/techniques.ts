import type { CatalogTable } from './ids';
import { WeaponId } from './ids';

/** Proficiency ranks that unlock a weapon's mastery move and then its second half. */
export const techniqueRanks = [10, 25] as const;
/** 0 while locked, 1 once the move is learned and 2 once it is mastered. */
export type TechniqueRank = 0 | 1 | 2;
/** Which part of a move a proficiency rank has earned. */
export const techniqueRank = (proficiency: number) =>
  techniqueRanks.filter((rank) => proficiency >= rank).length as TechniqueRank;

/** The player-facing contract of one mastery move. */
export interface Technique {
  name: string;
  /** What the move does, in the player's words. */
  description: string;
  /** What the mastered form adds. */
  mastered: string;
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
    mastered: 'When the target falls, the tag jumps to the nearest enemy.',
    cooldown: 12,
  },
  [WeaponId.Shotgun]: {
    name: 'Blast jump',
    description: 'Fire both barrels. Enemies in front are thrown back and you are launched the other way.',
    mastered: 'Fire a second blast within 3 seconds, even in midair.',
    cooldown: 9,
  },
  [WeaponId.SniperRifle]: {
    name: 'Wallbreaker',
    description: 'Hold to charge, then fire through walls and every enemy in line.',
    mastered: 'Hit a weak point to have it ready again in 2 seconds.',
    cooldown: 14,
    charge: 30,
  },
  [WeaponId.Minigun]: {
    name: 'Lead curtain',
    description: 'For 4 seconds, shoot enemy projectiles out of the air and slow anyone who walks in.',
    mastered: 'The curtain covers every side instead of only the front.',
    cooldown: 16,
    busy: 120,
  },
  [WeaponId.RocketLauncher]: {
    name: 'Guided rocket',
    description: 'Hold to steer a heavy rocket with your aim. Release to detonate it.',
    mastered: 'Releasing it also splits off four homing rockets.',
    cooldown: 13,
  },
  [WeaponId.Bow]: {
    name: 'Skewer',
    description: 'One arrow drags up to three ground enemies along its path and pins them together.',
    mastered: 'Catches six. Pinned enemies share a part of every hit for 5 seconds.',
    cooldown: 12,
  },
  [WeaponId.Crossbow]: {
    name: 'Harpoon',
    description: 'Yank a small enemy to your feet, or reel yourself in to a wall or a larger one.',
    mastered: 'Arriving, or landing your catch, stuns everything nearby.',
    cooldown: 8,
  },
  [WeaponId.Staff]: {
    name: 'Mirror focus',
    description:
      'Leave a floating focus for 8 seconds. It repeats your orbs at half strength from where it stands.',
    mastered: 'Press again to trade places with the focus.',
    cooldown: 15,
  },
  [WeaponId.Wand]: {
    name: 'Arc leash',
    description:
      'Tie lightning to an enemy for 6 seconds. It burns everyone who touches the line between you.',
    mastered: 'Ties a second enemy, and a loose end jumps to someone new.',
    cooldown: 13,
  },
  [WeaponId.Greatsword]: {
    name: 'Falling cleave',
    description: 'Leap up to 13 meters to where you aim and bring the blade down on landing.',
    mastered: 'The landing sends a crack 14 meters straight ahead.',
    cooldown: 10,
  },
  [WeaponId.DualDaggers]: {
    name: 'Knife step',
    description: 'Throw a knife that sticks. Press again to appear beside it and cut everyone around you.',
    mastered: 'Press a third time to slip back to where you came from.',
    cooldown: 10,
  },
  [WeaponId.Scythe]: {
    name: 'Reap',
    description: 'Hook every enemy in front of you and drag them to your feet.',
    mastered: 'Enemies below 30% health do not survive the pull. Bosses are immune.',
    cooldown: 11,
  },
  [WeaponId.Hammer]: {
    name: 'Hammer throw',
    description:
      'Hold for distance, then throw. It hits on the way out and back. Press again to call it early.',
    mastered: 'Catching it sends a shockwave out around you.',
    cooldown: 10,
    charge: 24,
  },
  [WeaponId.SwordAndShield]: {
    name: 'Shield throw',
    description:
      'Your shield bounces between four enemies and interrupts each one. You cannot block until it returns.',
    mastered: 'Bounces to six, and everyone it hits turns on you.',
    cooldown: 9,
  },
  [WeaponId.GrenadeLauncher]: {
    name: 'Gas canister',
    description: 'Leaves a poison cloud for 8 seconds. Any grenade of yours that bursts inside sets it off.',
    mastered: 'The canister leaves another cloud at each bounce, and clouds set each other off.',
    cooldown: 14,
  },
};
