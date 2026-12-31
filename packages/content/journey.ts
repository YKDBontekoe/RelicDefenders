import { FacilityId } from './facilities';
import type { CatalogTable } from './ids';

/** Stable stop identifiers on an Expedition route. Append new entries. */
export const StopId = { Supplies: 0, Warband: 1, Merchant: 2, Shrine: 3, Encounter: 4, Gate: 5 } as const;

/** Stable burden identifiers. Append new entries. */
export const BurdenId = { LeadenBoots: 0, DullEdge: 1, TollDebt: 2, FoggedMind: 3 } as const;

/** Stable identifiers for goods on the wagon. Append new entries. */
export const WareId = { Boon: 0, Balm: 1, Storm: 2 } as const;

/** Shared by the simulation and the descriptions below. Mana is spent and earned inside one run. */
export const journeyRules = {
  /** Each region is one act: a stop, a second stop, then the boss gate. */
  acts: 3,
  rows: 3,
  /** Stops side by side in the first and second row. Stop i leads to stops i and i + 1. */
  first: 3,
  second: 4,
  /** Seconds the rest of the party has to choose after the first vote. */
  voteSeconds: 20,
  supplies: 120,
  /** Added chance for each marching troop to be an elite. */
  warbandElites: 0.24,
  /** Percent added to the maximum health of every Heartstone for the rest of the run. */
  shrineHealth: 15,
  /** Paid instead of a boon when none are left to choose. */
  noBoonMana: 100,
  /** Share of maximum health a balm restores to every Heartstone. */
  balm: 0.25,
  prices: { boon: 150, balm: 90, storm: 60 },
};

const r = journeyRules;
interface Stop {
  name: string;
  description: string;
}
/** Every stop ends in a wave on the current battlefield. */
export const stops: CatalogTable<typeof StopId, Stop> = {
  [StopId.Supplies]: {
    name: 'Supply cache',
    description: `Each defender gains ${r.supplies} mana before the fight.`,
  },
  [StopId.Warband]: {
    name: 'Warband',
    description: 'Many more elites march in this wave. Clear it and each defender chooses a boon.',
  },
  [StopId.Merchant]: {
    name: 'Vesper’s wagon',
    description: 'Spend mana on boons and remedies before the fight.',
  },
  [StopId.Shrine]: {
    name: 'Shrine',
    description: `Restores every Heartstone, raises its maximum health by ${r.shrineHealth}% for the run and lifts all burdens.`,
  },
  [StopId.Encounter]: {
    name: 'Encounter',
    description: 'Someone waits by the road with an offer. Each defender answers for themselves.',
  },
  [StopId.Gate]: {
    name: 'Boss gate',
    description: 'Defeat the region’s boss to travel on. Each defender chooses a boon.',
  },
};

interface Burden {
  name: string;
  description: string;
  /** Percentages added to every hero in the deck and to standing defenses until lifted. */
  stats: { move?: number; damage?: number; towerCost?: number; cooldown?: number };
}
/** Drawbacks carried until the run ends or the party reaches a shrine. */
export const burdens: CatalogTable<typeof BurdenId, Burden> = {
  [BurdenId.LeadenBoots]: {
    name: 'Leaden Boots',
    description: 'Your heroes move 12% slower.',
    stats: { move: -12 },
  },
  [BurdenId.DullEdge]: {
    name: 'Dull Edge',
    description: 'Your weapons deal 15% less damage.',
    stats: { damage: -15 },
  },
  [BurdenId.TollDebt]: {
    name: 'Toll Debt',
    description: 'Your defenses cost 12% more mana.',
    stats: { towerCost: -12 },
  },
  [BurdenId.FoggedMind]: {
    name: 'Fogged Mind',
    description: 'Your abilities recharge 15% slower.',
    stats: { cooldown: -15 },
  },
};

/** Goods Vesper sells for mana. Each can be bought once per visit. */
export const wares: CatalogTable<typeof WareId, Stop> = {
  [WareId.Boon]: { name: 'Sealed boon', description: 'Yours until this run ends.' },
  [WareId.Balm]: {
    name: 'Heartstone balm',
    description: `Restores ${100 * r.balm}% health to every Heartstone.`,
  },
  [WareId.Storm]: { name: 'Bottled storm', description: 'Fully charges every Ultimate in your deck.' },
};

/** What one answer gives. Effects apply in this order. */
export interface Outcome {
  mana?: number;
  ultimate?: true;
  /** A draft of three, or one drawn at random. */
  boon?: 'choose' | 'random';
  burden?: true;
}
/** One answer to an encounter, with its price in mana. */
export interface Offer {
  label: string;
  cost?: number;
  /** Probability of `gain`. Without one the gain is certain. */
  chance?: number;
  gain: Outcome;
  loss?: Outcome;
}
interface Encounter {
  name: string;
  /** Resident who waits here, by facility. */
  host: number;
  line: string;
  offers: readonly [Offer, Offer, Offer];
}
/** Encounters by saved position. The last offer is always free and safe. Append new entries. */
export const encounters: readonly Encounter[] = [
  {
    name: 'The restless rune',
    host: FacilityId.RuneLaboratory,
    line: 'This rune works. It also bites. I would value a second opinion.',
    offers: [
      { label: 'Take it as it is', gain: { boon: 'random', burden: true } },
      { label: 'Pay for a tame one', cost: 120, gain: { boon: 'choose' } },
      { label: 'Decline politely', gain: { mana: 40 } },
    ],
  },
  {
    name: 'Goldleaf’s coin',
    host: FacilityId.Marketplace,
    line: 'My mother said to keep it moving. Call it in the air?',
    offers: [
      { label: 'Stake a little', cost: 60, chance: 0.5, gain: { mana: 150 } },
      { label: 'Stake a fortune', cost: 160, chance: 0.5, gain: { mana: 400 } },
      { label: 'Keep your purse shut', gain: { mana: 40 } },
    ],
  },
  {
    name: 'A bout by the roadside',
    host: FacilityId.TrainingGrounds,
    line: 'You have been walking all day. Good. Fight me tired.',
    offers: [
      { label: 'Fight in earnest', gain: { boon: 'choose', burden: true } },
      { label: 'Trade a few blows', gain: { ultimate: true } },
      { label: 'Share the campfire', gain: { mana: 40 } },
    ],
  },
  {
    name: 'The roadside forge',
    host: FacilityId.Blacksmith,
    line: 'Wheel’s broken, fire’s lit. Might as well do some work while I wait.',
    offers: [
      { label: 'Buy what’s on the anvil', cost: 80, gain: { boon: 'random' } },
      { label: 'Haul the scrap', gain: { mana: 170, burden: true } },
      { label: 'Help with the wheel', gain: { mana: 40 } },
    ],
  },
  {
    name: 'A door left ajar',
    host: FacilityId.PortalChamber,
    line: 'I did not open this one. Something on the far side is holding out its hand.',
    offers: [
      { label: 'Take the hand', chance: 0.6, gain: { boon: 'random' }, loss: { burden: true } },
      { label: 'Let it through', gain: { mana: 200, burden: true } },
      { label: 'Close the door', gain: { mana: 40 } },
    ],
  },
  {
    name: 'The heavy trophy',
    host: FacilityId.TrophyHall,
    line: 'I felled this beast right here. Took me a day. Carrying it home has taken me a week.',
    offers: [
      { label: 'Carry it a while', gain: { boon: 'random', mana: 60, burden: true } },
      { label: 'Hear the whole story', cost: 50, gain: { ultimate: true, mana: 20 } },
      { label: 'Wish Orin luck', gain: { mana: 40 } },
    ],
  },
];

function outcomeText(o: Outcome) {
  const parts = [];
  if (o.mana) parts.push(`gain ${o.mana} mana`);
  if (o.ultimate) parts.push('charge every Ultimate');
  if (o.boon) parts.push(o.boon === 'choose' ? 'choose a boon' : 'gain a random boon');
  if (o.burden) parts.push('take a random burden');
  return parts.join(' and ');
}
/** State the exact price, chance and result, so no answer hides its cost. */
export function offerText({ cost, chance, gain, loss }: Offer) {
  const odds = chance === undefined ? '' : `${Math.round(100 * chance)}% chance to `;
  const text =
    (cost ? `Pay ${cost} mana. ` : '') +
    odds +
    outcomeText(gain) +
    (loss ? `, otherwise ${outcomeText(loss)}` : '');
  const start = cost ? `Pay ${cost} mana. `.length : 0;
  return text.slice(0, start) + text.charAt(start).toUpperCase() + text.slice(start + 1) + '.';
}
