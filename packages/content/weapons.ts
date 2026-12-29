import { ElementId, WeaponId } from './ids';
/**
 * Weapon IDs are stored on gear and packed into hit events. Intervals and reloads use simulation
 * ticks, ranges use metres and zero ammunition means no magazine.
 */
export const weapons = [
  {
    icon: 0,
    name: 'Assault rifle',
    primary: 'Automatic fire',
    alternate: 'Charged burst',
    damage: 21,
    interval: 4,
    range: 50,
    ammo: 36,
    reload: 39,
    element: ElementId.Physical,
  },
  {
    icon: 1,
    name: 'Shotgun',
    primary: 'Pellet spread',
    alternate: 'Explosive slug',
    damage: 24,
    interval: 23,
    range: 23,
    ammo: 7,
    reload: 48,
    element: ElementId.Physical,
  },
  {
    icon: 2,
    name: 'Sniper rifle',
    primary: 'Precision shot',
    alternate: 'Piercing beam',
    damage: 198,
    interval: 34,
    range: 120,
    ammo: 5,
    reload: 55,
    element: ElementId.Physical,
  },
  {
    icon: 3,
    name: 'Minigun',
    primary: 'Sustained fire',
    alternate: 'Overdrive',
    damage: 14,
    interval: 3,
    range: 44,
    ammo: 90,
    reload: 66,
    element: ElementId.Physical,
  },
  {
    icon: 4,
    name: 'Rocket launcher',
    primary: 'Rockets',
    alternate: 'Homing barrage',
    damage: 158,
    interval: 31,
    range: 58,
    ammo: 5,
    reload: 58,
    element: ElementId.Fire,
  },
  {
    icon: 5,
    name: 'Bow',
    primary: 'Charged arrows',
    alternate: 'Arrow rain',
    damage: 161,
    interval: 24,
    range: 80,
    ammo: 0,
    reload: 0,
    element: ElementId.Physical,
  },
  {
    icon: 6,
    name: 'Crossbow',
    primary: 'Rapid bolts',
    alternate: 'Explosive bolt',
    damage: 47,
    interval: 8,
    range: 56,
    ammo: 15,
    reload: 34,
    element: ElementId.Physical,
  },
  {
    icon: 7,
    name: 'Staff',
    primary: 'Elemental orbs',
    alternate: 'Channeled beam',
    damage: 78,
    interval: 16,
    range: 46,
    ammo: 0,
    reload: 0,
    element: ElementId.Ice,
  },
  {
    icon: 8,
    name: 'Wand',
    primary: 'Magic bolts',
    alternate: 'Detonation',
    damage: 33,
    interval: 6,
    range: 37,
    ammo: 0,
    reload: 0,
    element: ElementId.Electricity,
  },
  {
    icon: 9,
    name: 'Greatsword',
    primary: 'Heavy chain',
    alternate: 'Ground slam',
    damage: 130,
    interval: 22,
    range: 4.2,
    ammo: 0,
    reload: 0,
    element: ElementId.Physical,
  },
  {
    icon: 10,
    name: 'Dual daggers',
    primary: 'Quick strikes',
    alternate: 'Shadow dash',
    damage: 42,
    interval: 6,
    range: 2.9,
    ammo: 0,
    reload: 0,
    element: ElementId.Physical,
  },
  {
    icon: 11,
    name: 'Scythe',
    primary: 'Wide sweeps',
    alternate: 'Soul extraction',
    damage: 93,
    interval: 16,
    range: 4.7,
    ammo: 0,
    reload: 0,
    element: ElementId.Physical,
  },
  {
    icon: 12,
    name: 'Hammer',
    primary: 'Crushing strikes',
    alternate: 'Shockwave',
    damage: 168,
    interval: 26,
    range: 3.8,
    ammo: 0,
    reload: 0,
    element: ElementId.Physical,
  },
  {
    icon: 13,
    name: 'Sword and shield',
    primary: 'Combo',
    alternate: 'Block and parry',
    damage: 74,
    interval: 13,
    range: 3.5,
    ammo: 0,
    reload: 0,
    element: ElementId.Physical,
  },
  {
    icon: 14,
    name: 'Grenade launcher',
    primary: 'Bouncing grenades',
    alternate: 'Remote detonation',
    damage: 137,
    interval: 24,
    range: 38,
    ammo: 7,
    reload: 52,
    element: ElementId.Poison,
  },
].map((weapon) => ({ ...weapon, melee: weapon.range < 6 }));

/** Number of held ticks before release. A tap can release a partial draw. */
export function drawTicks(id: number, fire: boolean, alt: boolean) {
  if (id === WeaponId.Bow && !alt && fire) return 22;
  if (id === WeaponId.AssaultRifle && alt) return 14;
  return 0;
}

/** Rounds per discharge for weapons with a magazine. A final single round can still fire. */
export const ammoCost = (id: number, alt: boolean) => (id === WeaponId.Minigun && alt ? 2 : 1);

function timingRate(percent: number) {
  return Math.min(6, Math.max(0.2, 1 + percent / 100));
}

/** Unrounded recovery in ticks, including attack speed but before temporary haste. */
export function weaponDelay(id: number, alt: boolean, speed: number) {
  const w = weapons[id];
  let ticks = w.interval;
  if (w.melee && alt) ticks *= 1.8;
  if (id === WeaponId.AssaultRifle && alt) ticks = 7;
  if (id === WeaponId.Minigun && alt) ticks = 1.5;
  if (id === WeaponId.Bow && !alt) ticks = 4;
  if (id === WeaponId.Staff && alt) ticks = 3;
  if (id === WeaponId.Wand && alt) ticks = 32;
  return ticks / timingRate(speed);
}

/** Apply haste before rounding and allow at most one discharge each simulation tick. */
export const shotInterval = (delay: number, boost: boolean) =>
  Math.max(1, Math.round(delay / (boost ? 1.45 : 1)));

/** Reload duration in ticks for the supplied percentage bonus. Round fractional ticks up. */
export const reloadTicks = (id: number, reload: number) => Math.ceil(weapons[id].reload / timingRate(reload));
