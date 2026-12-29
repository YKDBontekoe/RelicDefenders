import { WeaponId } from './ids';
/**
 * Hero archetypes in saved class order. Weapon pairs seed new heroes and affinity lists determine
 * class weapon damage bonuses.
 */
export const classes = [
  {
    name: 'Vanguard',
    resource: 'Rage',
    weapons: [WeaponId.Greatsword, WeaponId.SwordAndShield] as number[],
    affinity: [WeaponId.Greatsword, WeaponId.Hammer, WeaponId.SwordAndShield] as number[],
    hp: 240,
    color: '#ef8966',
    passive: 'Taking or dealing damage builds Rage. Resist the last blow below 30% health.',
  },
  {
    name: 'Arcanist',
    resource: 'Arcana',
    weapons: [WeaponId.Staff, WeaponId.Wand] as number[],
    affinity: [WeaponId.Staff, WeaponId.Wand] as number[],
    hp: 150,
    color: '#ae9bfc',
    passive: 'Regenerate Arcana and recover more from spell chains.',
  },
  {
    name: 'Engineer',
    resource: 'Energy',
    weapons: [WeaponId.AssaultRifle, WeaponId.Shotgun] as number[],
    affinity: [WeaponId.AssaultRifle, WeaponId.Shotgun, WeaponId.SniperRifle, WeaponId.Minigun] as number[],
    hp: 185,
    color: '#eec26c',
    passive: 'Hits and defense damage restore Energy. Repair for less mana.',
  },
  {
    name: 'Huntress',
    resource: 'Focus',
    weapons: [WeaponId.Bow, WeaponId.Crossbow] as number[],
    affinity: [WeaponId.Bow, WeaponId.Crossbow] as number[],
    hp: 170,
    color: '#8ecb85',
    passive: 'Precision hits and traps generate Focus. Gain increased weak point damage.',
  },
  {
    name: 'Reaper',
    resource: 'Souls',
    weapons: [WeaponId.Scythe, WeaponId.DualDaggers] as number[],
    affinity: [WeaponId.DualDaggers, WeaponId.Scythe] as number[],
    hp: 195,
    color: '#d48fd4',
    passive: 'Harvest Souls and health on kills.',
  },
  {
    name: 'Alchemist',
    resource: 'Catalysts',
    weapons: [WeaponId.RocketLauncher, WeaponId.GrenadeLauncher] as number[],
    affinity: [WeaponId.RocketLauncher, WeaponId.GrenadeLauncher] as number[],
    hp: 175,
    color: '#73dfd0',
    passive: 'Gain Catalysts on elemental hits and reactions. Carry a larger area of effect.',
  },
];
