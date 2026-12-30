/** Stable boon identifiers. Append new entries and keep numeric values when changing display names. */
export const BoonId = {
  QuickWinding: 0,
  KeenEdge: 1,
  SkippingStones: 2,
  DoubleTrigger: 3,
  LiveWire: 4,
  BattleRhythm: 5,
  SecondWind: 6,
  CompoundInterest: 7,
} as const;

/** Choices shown per draft. */
export const boonChoices = 3;

/** Shared by the simulation and the descriptions below. Times are in seconds, distances in metres. */
export const boonRules = {
  /** Extra percent on the mana price of a trap. */
  trapPrice: 50,
  /** Share of the first strike's damage dealt by the repeat. */
  trapRepeat: 0.6,
  trapDelay: 0.4,
  wireRange: 20,
  wireCooldown: 1,
  rhythm: 3,
  wind: 5,
  interest: 0.2,
  interestCap: 200,
};

interface Boon {
  name: string;
  description: string;
  /** Percentages, except for the flat ricochet count. Applied to every hero in the deck and placed defense. */
  stats?: { towerSpeed?: number; crit?: number; critDamage?: number; ricochet?: number };
  /** Offer only when a hero in the deck has a trap equipped. */
  needsTrap?: true;
}

const r = boonRules;
/** Temporary Endless Rift powers in `BoonId` order. Nothing here is saved to a profile. */
export const boons: readonly Boon[] = [
  {
    name: 'Quick Winding',
    description: 'Your defenses attack 20% faster.',
    stats: { towerSpeed: 20 },
  },
  {
    name: 'Keen Edge',
    description: 'You and your defenses gain 15% critical chance and 25% critical damage.',
    stats: { crit: 15, critDamage: 25 },
  },
  {
    name: 'Skipping Stones',
    description: 'Your hits and your defenses’ hits bounce to one more enemy.',
    stats: { ricochet: 1 },
  },
  {
    name: 'Double Trigger',
    description: `Your traps strike again for ${100 * r.trapRepeat}% damage. New traps cost ${r.trapPrice}% more mana.`,
    needsTrap: true,
  },
  {
    name: 'Live Wire',
    description: `Critical weapon hits make your nearest defense within ${r.wireRange} m attack at once. Works once per second.`,
  },
  {
    name: 'Battle Rhythm',
    description: `Casting an ability or Ultimate reloads your weapon and grants Inspire for ${r.rhythm} seconds.`,
  },
  {
    name: 'Second Wind',
    description: `Once per wave, a blow that would down you leaves you at 55% health with Fortified and Inspire for ${r.wind} seconds.`,
  },
  {
    name: 'Compound Interest',
    description: `When a wave ends, gain ${100 * r.interest}% of your unspent mana, up to ${r.interestCap}.`,
  },
];
