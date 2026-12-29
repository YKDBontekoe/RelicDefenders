import { appraisalPrice, economy, tierChances } from './economy';
import type { Appearance, Cost, Money, Profile, Gear, GearFinish, Skill } from './types';
import type { Stat, Stats } from '../sim/types';

const published = tierChances(5).map((p) => p * 100);
/**
 * Rarity IDs in ascending order. Each row sets the base drop weight and the limits on affixes, sockets
 * and effects.
 */
export const tiers = [
  { name: 'Common', color: '#e4e6ed', icon: '◇', chance: published[0], affixes: 1, sockets: 0, effects: 0 },
  { name: 'Uncommon', color: '#97dc86', icon: '◈', chance: published[1], affixes: 2, sockets: 0, effects: 0 },
  { name: 'Rare', color: '#76baff', icon: '✦', chance: published[2], affixes: 3, sockets: 1, effects: 0 },
  { name: 'Epic', color: '#d89aff', icon: '✧', chance: published[3], affixes: 4, sockets: 2, effects: 0 },
  {
    name: 'Legendary',
    color: '#ffb159',
    icon: '✶',
    chance: published[4],
    affixes: 5,
    sockets: 3,
    effects: 1,
  },
  { name: 'Mythic', color: '#ff687c', icon: '✹', chance: published[5], affixes: 6, sockets: 4, effects: 1 },
  {
    name: 'Ascendant',
    color: '#66f6f7',
    icon: '❖',
    chance: published[6],
    affixes: 7,
    sockets: 5,
    effects: 2,
  },
  { name: 'Divine', color: '#ffe288', icon: '✵', chance: published[7], affixes: 8, sockets: 6, effects: 2 },
];
const finishes: readonly GearFinish[] = [0, 0, 0, 0, 1, 2, 3, 4];
/** Map a rarity to its cosmetic finish. Common through Epic, missing and
 * unknown tiers use the standard model. Legendary through Divine add trim. */
export function gearFinish(tier = 0): GearFinish {
  return finishes[tier] ?? 0;
}
/** Stable equipment slot identifiers. Keep numeric values when changing display names. */
export const SlotId = {
  MainHand: 0,
  OffHand: 1,
  Helm: 2,
  Chest: 3,
  Legs: 4,
  Gloves: 5,
  Boots: 6,
  Necklace: 7,
  LeftRing: 8,
  RightRing: 9,
  Belt: 10,
  Cape: 11,
  RelicI: 12,
  RelicIi: 13,
  RelicIii: 14,
  RelicIv: 15,
} as const;
/** Labels for the ordered positions in Hero.gear, including both hands and each individual relic. */
export const slots = [
  'Main hand',
  'Off hand',
  'Helm',
  'Chest',
  'Legs',
  'Gloves',
  'Boots',
  'Necklace',
  'Left ring',
  'Right ring',
  'Belt',
  'Cape',
  'Relic I',
  'Relic II',
  'Relic III',
  'Relic IV',
];
/**
 * Distinct equipment categories used by loot rolls and buy orders. Repeated positions share a single
 * category.
 */
export const canonicalSlots = [0, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12];
/** Item names indexed by equipment position. Repeated positions share a name within each category. */
export const slotNames = [
  'Weapon',
  'Weapon',
  'Helm',
  'Cuirass',
  'Greaves',
  'Gauntlets',
  'Boots',
  'Pendant',
  'Ring',
  'Ring',
  'Girdle',
  'Mantle',
  'Relic',
  'Relic',
  'Relic',
  'Relic',
];
/**
 * Collapses equivalent positions to the slot stored on gear. Off hand maps to main hand, right ring to
 * left ring, and all relics to the first relic slot.
 */
export function canonical(slot: number): number {
  return slot === SlotId.OffHand ? 0 : slot === SlotId.RightRing ? 8 : slot >= SlotId.RelicI ? 12 : slot;
}
/** Tests slot compatibility only. The caller must still check ownership and escrow. */
export function fits(item: Gear, slot: number): boolean {
  return item.slot === canonical(slot);
}
/** Stable species identifiers. Keep numeric values when changing display names. */
export const SpeciesId = { Human: 0, Elf: 1, Dwarf: 2, Beastfolk: 3, Construct: 4 } as const;
/** Ancestry labels keyed by the saved appearance. Species selection has no combat modifiers. */
export const species = ['Human', 'Elf', 'Dwarf', 'Beastfolk', 'Construct'];
/** Stable body type identifiers. Keep numeric values when changing display names. */
export const BodyId = { Balanced: 0, Slender: 1, Broad: 2 } as const;
/** Silhouette choices indexed by Appearance.body. Preserve the order used by saved heroes. */
export const bodyTypes = ['Balanced', 'Slender', 'Broad'];
/** Stable hair identifiers. Keep numeric values when changing display names. */
export const HairId = {
  Windswept: 0,
  Tied: 1,
  Spiked: 2,
  Long: 3,
  TwinTails: 4,
  SweptFringe: 5,
  Bangs: 6,
  Bun: 7,
} as const;
/** Hair model names indexed by Appearance.hair. Hair color is stored separately. */
export const hairStyles = [
  'Windswept',
  'Tied',
  'Spiked',
  'Long',
  'Twin tails',
  'Swept fringe',
  'Bangs',
  'Bun',
];
/** Stable marking identifiers. Keep numeric values when changing display names. */
export const MarkId = { None: 0, Pigment: 1, Scar: 2, GoldStreak: 3, Glowing: 4 } as const;
/** Face detail choices indexed by Appearance.mark. Zero leaves the face unmarked. */
export const markings = ['None', 'Pigment', 'Scar', 'Gold streak', 'Glowing'];
/** Voice set labels keyed by the hero's saved voice index. */
export const voices = ['Resolute', 'Radiant', 'Rugged', 'Quiet'];
/** Idle stance names indexed by Appearance.idle for the hero preview. */
export const poses = ['Ready', 'Watchful', 'Proud', 'Resting'];
/** Victory pose choices in the order stored on each hero. */
export const celebrations = ['Salute', 'Cheer', 'Bow', 'Triumph'];
/** Stable headquarters room identifiers. Keep numeric values when changing display names. */
export const RoomId = {
  GreatHall: 0,
  Blacksmith: 1,
  ArcaneLibrary: 2,
  RuneLaboratory: 3,
  TrainingGrounds: 4,
  PetSanctuary: 5,
  TrophyHall: 6,
  Armory: 7,
  PortalChamber: 8,
  Marketplace: 9,
  Vault: 10,
  DefenseWorkshop: 11,
} as const;
/**
 * Restoration tracks indexed by Home.rooms. Keep these positions aligned with facility discounts and
 * benefits.
 */
export const rooms = [
  'Great Hall',
  'Blacksmith',
  'Arcane Library',
  'Rune Laboratory',
  'Training Grounds',
  'Pet Sanctuary',
  'Trophy Hall',
  'Armory',
  'Portal Chamber',
  'Marketplace',
  'Vault',
  'Defense Workshop',
];
/**
 * Placeable models indexed by Decoration.kind. Trophy and weapon stand variants refer to discovered
 * content.
 */
export const decorations = [
  'Brazier',
  'Banner',
  'Oak',
  'Spire',
  'Statue',
  'Bench',
  'Chest',
  'Crystal',
  'Trophy',
  'Weapon stand',
  'Rune circle',
  'Archway',
];
/** Headquarters environment presets indexed by Home.theme for the host and visitors. */
export const themes = ['Highland', 'Frost', 'Coral', 'Eclipse'];
/** Time-of-day choices indexed by Home.light. These set the scene independently of the server clock. */
export const lighting = ['Noon', 'Dusk', 'Night', 'Dawn'];
/** Local scenery effects indexed by Home.weather for headquarters visits. */
export const weather = ['Clear', 'Rain', 'Snow', 'Fireflies'];
/**
 * Crafting material names in region order. A map index addresses the same entry in Profile.materials.
 */
export const regions = [
  'Embersteel',
  'Heartwood',
  'River copper',
  'Rose quartz',
  'Rimeglass',
  'Cinderslag',
  'Storm silk',
  'Star dust',
  'Black iron',
  'Riftstone',
];
/** Stable armor appearance identifiers. Keep numeric values when changing display names. */
export const ArmorSkinId = {
  ClassRegalia: 0,
  CinderMarshal: 1,
  ThornRegent: 2,
  Millbreaker: 3,
  QuartzMaw: 4,
  RimeMatron: 5,
  MoltenColossus: 6,
  TempestRoc: 7,
  PaleAstronomer: 8,
  ChainSovereign: 9,
  RiftArchitect: 10,
  AstralRegalia: 11,
  Sunfire: 12,
  Moonsteel: 13,
  CrownGuard: 14,
  Runebound: 15,
} as const;
/** Account cosmetic IDs used for armor unlocks and transmog. Zero selects class regalia. */
export const armorSkins = [
  'Class regalia',
  'Cinder Marshal',
  'Thorn Regent',
  'Millbreaker',
  'Quartz Maw',
  'Rime Matron',
  'Molten Colossus',
  'Tempest Roc',
  'Pale Astronomer',
  'Chain Sovereign',
  'Rift Architect',
  'Astral regalia',
  'Sunfire',
  'Moonsteel',
  'Crown guard',
  'Runebound',
];
/** Stable aura and trail identifiers. Keep numeric values when changing display names. */
export const StyleId = { Off: 0, Ember: 1, Ice: 2, Storm: 3, Grove: 4, Gold: 5 } as const;
/**
 * Palette IDs saved for aura and trail. Each column gives the boss armor unlock required across both
 * realms.
 */
export const styleEffects = [
  { name: 'Off', aura: 0, trail: 0 },
  { name: 'Ember', aura: 1, trail: 6 },
  { name: 'Ice', aura: 5, trail: 4 },
  { name: 'Storm', aura: 7, trail: 8 },
  { name: 'Grove', aura: 3, trail: 2 },
  { name: 'Gold', aura: 9, trail: 10 },
];
/** Checks the armor unlock for one effect channel. Either channel can always be switched off. */
export function styleUnlocked(p: Profile, kind: 'aura' | 'trail', id: number) {
  return id === StyleId.Off || p.cosmetics.includes(styleEffects[id]?.[kind]);
}
/** Older heroes could select any effect. Keep those preferences dormant until earned. */
export function availableAppearance(p: Profile, a: Appearance): Appearance {
  return {
    ...a,
    aura: styleUnlocked(p, 'aura', a.aura) ? a.aura : 0,
    trail: styleUnlocked(p, 'trail', a.trail) ? a.trail : 0,
  };
}
/** Returns the effect label earned with a boss skin, or undefined for a skin without an effect. */
export function styleReward(skin: number) {
  const effect = styleEffects.find((e) => e.aura === skin || e.trail === skin);
  if (skin && effect) return effect.name + (effect.aura === skin ? ' aura' : ' trail');
}
/** Stable weapon appearance identifiers. Keep numeric values when changing display names. */
export const WeaponSkinId = { Plain: 0, Ivory: 1, Copper: 2, Verdant: 3, Obsidian: 4, Runic: 5 } as const;
/** Weapon finishes indexed by Gear.skin for weapons. Zero is the plain finish. */
export const weaponSkins = ['Plain', 'Ivory', 'Copper', 'Verdant', 'Obsidian', 'Runic'];
const armorPrices = economy.mira.armorPrices;
/** Default dye colors by class, matched to the starter portrait palette. */
export const hues = ['#4062a8', '#325eb9', '#c27338', '#587233', '#513173', '#268a79'];
const defaults: Omit<Appearance, 'dye' | 'armor' | 'trail' | 'aura' | 'cape'>[] = [
  {
    species: 0,
    body: 2,
    face: 14,
    hair: 0,
    skin: '#c8845c',
    hairColor: '#251d26',
    eyes: '#6a3629',
    trim: '#f1ba6d',
    mark: 2,
    voice: 0,
    idle: 2,
    celebration: 0,
  },
  {
    species: 1,
    body: 1,
    face: 0,
    hair: 3,
    skin: '#edb093',
    hairColor: '#ede6fa',
    eyes: '#539ffa',
    trim: '#efbf69',
    mark: 0,
    voice: 1,
    idle: 1,
    celebration: 2,
  },
  {
    species: 0,
    body: 1,
    face: 1,
    hair: 7,
    skin: '#de9364',
    hairColor: '#bd441e',
    eyes: '#5f3924',
    trim: '#f1b852',
    mark: 1,
    voice: 1,
    idle: 0,
    celebration: 1,
  },
  {
    species: 0,
    body: 1,
    face: 5,
    hair: 5,
    skin: '#925037',
    hairColor: '#241c23',
    eyes: '#a3682c',
    trim: '#f0ca89',
    mark: 3,
    voice: 0,
    idle: 1,
    celebration: 0,
  },
  {
    species: 0,
    body: 0,
    face: 15,
    hair: 6,
    skin: '#654b62',
    hairColor: '#24182e',
    eyes: '#b963fc',
    trim: '#bcaccf',
    mark: 0,
    voice: 3,
    idle: 3,
    celebration: 3,
  },
  {
    species: 2,
    body: 2,
    face: 9,
    hair: 2,
    skin: '#da885f',
    hairColor: '#f6e1ba',
    eyes: '#b8e63e',
    trim: '#e2a04b',
    mark: 0,
    voice: 2,
    idle: 2,
    celebration: 1,
  },
];
/** Creates an editable class preset with optional effects off. Unknown classes use the first preset. */
export function defaultAppearance(classId: number): Appearance {
  return {
    ...(defaults[classId] ?? defaults[0]),
    dye: hues[classId] ?? hues[0],
    armor: 0,
    trail: 0,
    aura: 0,
    cape: 0,
  };
}
/** Player-facing labels for stat keys. The keys remain stable when wording changes. */
export const statNames: Record<Stat, string> = {
  damage: 'Weapon damage',
  speed: 'Attack speed',
  range: 'Reach',
  health: 'Health',
  armor: 'Armor',
  move: 'Move speed',
  jump: 'Jump height',
  crit: 'Crit chance',
  critDamage: 'Crit damage',
  weakpoint: 'Precision damage',
  reload: 'Reload speed',
  magazine: 'Magazine size',
  dodge: 'Dodge recovery',
  towerDamage: 'Defense power',
  towerSpeed: 'Defense speed',
  towerRange: 'Defense range',
  towerHealth: 'Defense health',
  towerCost: 'Build discount',
  repair: 'Repair efficiency',
  mana: 'Mana gain',
  abilityDamage: 'Ability power',
  cooldown: 'Cooldown recovery',
  resource: 'Resource gain',
  ultimate: 'Ultimate charge',
  petDamage: 'Pet power',
  petCooldown: 'Pet cooldown recovery',
  healing: 'Healing',
  splash: 'Area size',
  elemental: 'Elemental power',
  duration: 'Duration',
  bossDamage: 'Boss damage',
  eliteDamage: 'Elite damage',
  lifesteal: 'Lifesteal',
  execute: 'Execution',
  knockback: 'Knockback',
  regen: 'Regeneration',
  multishot: 'Extra shots',
  ricochet: 'Bounces',
  pierce: 'Piercing',
  homing: 'Seeking',
  split: 'Fragments',
  critBlast: 'Critical explosions',
  echoes: 'Elemental echoes',
  chainOnCrit: 'Chain on crit',
  summonOnCrit: 'Conjure turret on crit',
};
/** Stats measured in whole activations or projectiles. Their formatted values omit the percent sign. */
export const countStats = new Set<Stat>([
  'multishot',
  'ricochet',
  'pierce',
  'homing',
  'split',
  'critBlast',
  'echoes',
  'chainOnCrit',
  'summonOnCrit',
]);
/**
 * Formats nonzero bonuses to at most two decimals. Ability resource bonuses describe casting
 * efficiency.
 */
export function formatStats(stats: Stats, scope?: Skill['tree']): string {
  return (Object.keys(stats) as Stat[])
    .filter((key) => stats[key])
    .map((key) => {
      const v = Math.round((stats[key] ?? 0) * 100) / 100;
      // Resource on an individual ability reduces its cost instead of boosting hero regeneration.
      const label = scope === 'ability' && key === 'resource' ? 'Casting efficiency' : statNames[key];
      return (v >= 0 ? '+' : '') + v + (countStats.has(key) ? '' : '%') + ' ' + label;
    })
    .join(' · ');
}
/**
 * Adds each source into the target in order and returns it. Each addition rounds to the nearest
 * thousandth.
 */
export function addStats(target: Stats, ...sources: (Stats | undefined)[]): Stats {
  for (const source of sources)
    if (source)
      for (const key of Object.keys(source) as Stat[]) {
        target[key] = Math.round(((target[key] ?? 0) + (source[key] ?? 0)) * 1000) / 1000;
      }
  return target;
}
type Effect = {
  name: string;
  stats: Stats;
  description: string;
  group: 'all' | 'weapon' | 'relic' | 'armor';
};
/** Set bonuses accumulate at two, four and six equipped pieces. Gear stores the row index. */
export const sets: { name: string; bonuses: [Stats, Stats, Stats] }[] = [
  { name: 'Stormcall', bonuses: [{ damage: 8, towerDamage: 8 }, { chainOnCrit: 1 }, { summonOnCrit: 1 }] },
  {
    name: 'Rampart',
    bonuses: [
      { armor: 6, health: 10 },
      { repair: 20, towerHealth: 20 },
      { towerCost: 10, towerDamage: 15 },
    ],
  },
  {
    name: 'Sunstrider',
    bonuses: [
      { move: 6, dodge: 10 },
      { crit: 8, weakpoint: 12 },
      { multishot: 1, execute: 8 },
    ],
  },
  {
    name: 'Starweave',
    bonuses: [
      { resource: 10, abilityDamage: 10 },
      { cooldown: 12, duration: 12 },
      { echoes: 1, ultimate: 25 },
    ],
  },
  {
    name: 'Wildheart',
    bonuses: [
      { petDamage: 12, healing: 10 },
      { petCooldown: 18, regen: 6 },
      { lifesteal: 5, bossDamage: 20 },
    ],
  },
];
function effect(name: string, stats: Stats, group: Effect['group'] = 'all'): Effect {
  return { name, stats, description: formatStats(stats), group };
}
/**
 * Gear effect IDs also index stored essences. Preserve existing positions, including boss signatures.
 */
export const effects: Effect[] = [
  effect('Scatter barrel', { multishot: 1, damage: -6 }, 'weapon'),
  effect('Seeking sigil', { homing: 1, weakpoint: 6 }, 'weapon'),
  effect('Long fuse', { splash: 12, elemental: 8 }),
  effect('Mercy', { lifesteal: 3, healing: 8 }),
  effect('Resonance', { echoes: 1, duration: 12 }),
  effect('False sunrise', { critBlast: 1, crit: 4 }),
  effect('Counterweight', { towerSpeed: 16, towerRange: -4 }, 'relic'),
  effect('Far sight', { towerRange: 12, pierce: 1 }, 'relic'),
  effect('Adrenaline', { dodge: 12, ultimate: 12 }, 'armor'),
  effect('Second skin', { health: 16, armor: 4 }, 'armor'),
  effect('Clockwork heart', { reload: 10, cooldown: 10 }),
  effect('Carrion', { eliteDamage: 20, execute: 6 }),
  // Unique signatures are non-extractable. Each is tied to one encounter.
  effect('Marshal’s vengeance', { critBlast: 1, bossDamage: 18 }),
  effect('Briar covenant', { regen: 12, lifesteal: 5 }),
  effect('Gale wheel', { towerSpeed: 18, ricochet: 1 }),
  effect('Refracted beam', { split: 1, crit: 8 }),
  effect('Endless winter', { duration: 22, towerHealth: 22 }),
  effect('Magma heart', { splash: 18, critBlast: 1 }),
  effect('Windborne', { jump: 12, move: 12, homing: 1 }),
  effect('Twin stars', { echoes: 1, ultimate: 25 }),
  effect('Severance', { chainOnCrit: 1, execute: 10 }),
  effect('Open rift', { summonOnCrit: 1, crit: 6 }),
];
/**
 * Boss equipment templates keyed by encounter ID. The template fixes slot, weapon family and element.
 */
export const uniques = [
  { signature: 12, name: 'Ashen Oath', slot: 0, weapon: 13, element: 1 },
  { signature: 13, name: 'Briar Crown', slot: 2, weapon: -1, element: 4 },
  { signature: 14, name: 'Waterwheel', slot: 12, weapon: -1, element: 3 },
  { signature: 15, name: 'Shardspitter', slot: 0, weapon: 2, element: 3 },
  { signature: 16, name: 'Mantle of White', slot: 11, weapon: -1, element: 2 },
  { signature: 17, name: 'Vulcan', slot: 0, weapon: 12, element: 1 },
  { signature: 18, name: 'Skyrunner', slot: 6, weapon: -1, element: 3 },
  { signature: 19, name: 'Equinox', slot: 7, weapon: -1, element: 2 },
  { signature: 20, name: 'Crown Breaker', slot: 0, weapon: 11, element: 4 },
  { signature: 21, name: 'Event Horizon', slot: 12, weapon: -1, element: 3 },
];
/** Only ordinary effects can roll freely, be extracted or replace an existing imprint. */
export function ordinaryEffect(id: number) {
  return !!effects[id] && !uniques.some((u) => u.signature === id);
}
/**
 * Checks the effect's gear category. Extraction and imprinting rules are enforced separately by
 * previewCraft.
 */
export function acceptsEffect(item: Gear, index: number): boolean {
  const group = effects[index]?.group;
  return (
    group === 'all' ||
    group === (item.slot === SlotId.MainHand ? 'weapon' : item.slot === SlotId.RelicI ? 'relic' : 'armor')
  );
}
type Specialization = { name: string; stats: Stats };
type RuneKind = {
  name: string;
  element: number;
  stat: Stat;
  scale: Stat;
  specs: Specialization[];
  description: string;
};
function rune(name: string, stat: Stat, scale: Stat, specs: [string, Stats][], element = 0): RuneKind {
  return {
    name,
    stat,
    element,
    scale,
    specs: specs.map(([name, stats]) => ({ name, stats })),
    description: statNames[stat] + ' · ' + statNames[scale],
  };
}
/**
 * Rune families indexed by Rune.kind. Each defines an optional element, two stat contributions and
 * specialization choices.
 */
export const runeTypes: RuneKind[] = [
  rune(
    'Cinder',
    'elemental',
    'critDamage',
    [
      ['Wildfire', { critBlast: 1 }],
      ['Smolder', { duration: 14 }],
      ['Incinerate', { execute: 6 }],
      ['Inferno', { splash: 12 }],
    ],
    1,
  ),
  rune(
    'Rime',
    'duration',
    'elemental',
    [
      ['Shatter', { weakpoint: 16 }],
      ['Avalanche', { splash: 12 }],
      ['Absolute zero', { duration: 14 }],
      ['Tundra', { towerRange: 12 }],
    ],
    2,
  ),
  rune(
    'Spark',
    'crit',
    'elemental',
    [
      ['Discharge', { chainOnCrit: 1 }],
      ['Surge', { crit: 6 }],
      ['Magnet', { homing: 1 }],
      ['Thunderhead', { critBlast: 1 }],
    ],
    3,
  ),
  rune(
    'Venom',
    'elemental',
    'execute',
    [
      ['Miasma', { splash: 14 }],
      ['Blight', { duration: 16 }],
      ['Antidote', { healing: 14 }],
      ['Necrosis', { eliteDamage: 20 }],
    ],
    4,
  ),
  rune('Volley', 'multishot', 'crit', [
    ['Wide fan', { multishot: 1 }],
    ['Needle storm', { pierce: 1 }],
    ['Lock on', { homing: 1 }],
    ['Precision', { weakpoint: 18 }],
  ]),
  rune('Ricochet', 'ricochet', 'critDamage', [
    ['Extra bounces', { ricochet: 2 }],
    ['Accelerating force', { damage: 12, towerDamage: 12 }],
    ['Fragmentation', { split: 1 }],
    ['Elemental echoes', { echoes: 1 }],
  ]),
  rune('Compass', 'homing', 'weakpoint', [
    ['Deadeye', { crit: 7 }],
    ['Follow through', { pierce: 1 }],
    ['Chaser', { ricochet: 1 }],
    ['Hunt', { eliteDamage: 18 }],
  ]),
  rune('Lance', 'pierce', 'bossDamage', [
    ['Drill', { pierce: 2 }],
    ['Sundering', { critDamage: 18 }],
    ['Galvanize', { chainOnCrit: 1 }],
    ['Concussive', { knockback: 14 }],
  ]),
  rune('Leech', 'lifesteal', 'healing', [
    ['Sacrifice', { damage: 15, health: -5 }],
    ['Feast', { lifesteal: 3 }],
    ['Transfusion', { healing: 20 }],
    ['Resilience', { health: 16 }],
  ]),
  rune('Fork', 'split', 'critDamage', [
    ['Shards', { split: 1 }],
    ['Arc', { chainOnCrit: 1 }],
    ['Rebound', { ricochet: 1 }],
    ['Momentum', { speed: 10, towerSpeed: 10 }],
  ]),
  rune('Nova', 'critBlast', 'crit', [
    ['Supernova', { splash: 16 }],
    ['Annihilate', { critDamage: 20 }],
    ['Conjunction', { crit: 6 }],
    ['Constellation', { echoes: 1 }],
  ]),
];
/**
 * Single-point companion talents. A negative parent marks a root, otherwise the parent must also be
 * selected.
 */
export const petSkills = [
  { name: 'Bond', description: 'Grow together', parent: -1, stats: { petDamage: 8 } },
  { name: 'Vigil', description: 'Command more often', parent: 0, stats: { petCooldown: 8 } },
  { name: 'Pack leader', description: 'Hunt elites', parent: 0, stats: { eliteDamage: 8 } },
  { name: 'Second wind', description: 'Improve healing', parent: 1, stats: { healing: 12 } },
  { name: 'Sentinel', description: 'Fortify defenses', parent: 1, stats: { towerHealth: 14 } },
  { name: 'Apex predator', description: 'Command stronger attacks', parent: 2, stats: { petDamage: 14 } },
  { name: 'Thrill', description: 'Improve critical rate', parent: 2, stats: { crit: 4 } },
] as const;
/** Companion equipment bonuses keyed by Pet.gear. The starter collar contributes no stats. */
export const petGear: { name: string; stats: Stats }[] = [
  { name: 'Plain collar', stats: {} },
  { name: 'Steel collar', stats: { armor: 4, petDamage: 6 } },
  { name: 'Silk harness', stats: { move: 4, petCooldown: 6 } },
  { name: 'Spirit bell', stats: { resource: 8, healing: 6 } },
];
/** Accessories apply to any pet and use an independent index from the species. */
export const AccessoryId = { None: 0, Scarf: 1, Circlet: 2, Goggles: 3 } as const;
/** Cosmetic companion attachments indexed by Pet.accessory. Zero removes the attachment. */
export const petAccessories = ['None', 'Scarf', 'Circlet', 'Goggles'];

/** Restoration descriptions aligned with the facility IDs in rooms and Home.rooms. */
export const roomBenefits = [
  'Decoration space',
  'Upgrade savings',
  'Reforge savings',
  'Rune savings',
  'Weapon savings',
  'Pet gear savings',
  'Additional display space',
  'Armor savings',
  'Travel reward gold',
  'Trade fee reduction',
  'Bag capacity',
  'Defense relic savings',
];
/** Currency keys in the order used to quote prices and apply balance changes. */
export const currencies: (keyof Money)[] = ['gold', 'essence', 'crystals', 'valor', 'shards'];
/** Display labels keyed by the persisted fields in Money. */
export const currencyNames: Record<keyof Money, string> = {
  gold: 'Gold',
  essence: 'Essence',
  crystals: 'Rift Crystals',
  valor: 'Valor Tokens',
  shards: 'Crown Shards',
};
/**
 * Checks balances, materials and extracted effects without spending them. The caller validates any
 * sacrifice item.
 */
export function canPay(p: Profile, cost: Cost): boolean {
  return (
    currencies.every((c) => (p.money[c] ?? 0) >= (cost[c] ?? 0)) &&
    (cost.material === undefined || p.materials[cost.material] >= (cost.quantity ?? 1)) &&
    (cost.effect === undefined || p.effects[cost.effect] > 0)
  );
}
/**
 * Formats currencies, material units and an extracted effect for a quote. Sacrificed gear is described
 * separately.
 */
export function formatCost(cost: Cost): string {
  const bits = currencies
    .filter((c) => cost[c])
    .map((c) => cost[c]!.toLocaleString('en-US') + ' ' + currencyNames[c]);
  if (cost.material !== undefined) bits.push((cost.quantity ?? 1) + ' ' + regions[cost.material]);
  if (cost.effect !== undefined) bits.push(effects[cost.effect].name);
  return bits.join(' · ') || 'Free';
}
/**
 * Bag slots available at the current Vault restoration level. Equipped and overflow gear use no bag
 * slots.
 */
export function capacity(p: Profile): number {
  return economy.storage.bag + p.home.rooms[RoomId.Vault] * economy.storage.vault;
}
/** Maximum placed decorations after Great Hall and Trophy Hall upgrades. */
export function decorationLimit(p: Profile): number {
  return 24 + p.home.rooms[RoomId.GreatHall] * 12 + p.home.rooms[RoomId.TrophyHall] * 4;
}
/** Gold deducted from seller proceeds, rounded up after the seller's Marketplace discount. */
export function marketFee(p: Profile, price: number): number {
  return Math.ceil(
    (price * (economy.trade.baseFee - economy.trade.roomFee * p.home.rooms[RoomId.Marketplace])) / 100,
  );
}
/**
 * Quotes a validated vendor selection using the relevant facility discount or the skin's Valor price.
 */
export function buyCost(p: Profile, kind: 'egg' | 'weapon' | 'cosmetic' | 'armor', id: number): Cost {
  if (kind === 'cosmetic') return { valor: armorPrices[id] };
  if (kind === 'egg') return { gold: economy.mira.egg };
  const tier = economy.mira.commission;
  const price = appraisalPrice(tier, merchantLevel(p), 50, tiers[tier].sockets);
  return { gold: stallPrice(p, price, kind === 'weapon') };
}
/** Merchant offers follow the highest-level hero in the roster. */
export function merchantLevel(p: Profile) {
  return Math.min(economy.gear.cap, Math.max(1, ...p.heroes.map((h) => h.level)));
}
/** Existing Training Grounds and Armory restorations apply to stock and commissions only. */
export function stallPrice(p: Profile, value: number, weapon: boolean) {
  const room = weapon ? RoomId.TrainingGrounds : RoomId.Armory;
  return Math.max(1, Math.round(value * (1 - economy.mira.room * p.home.rooms[room])));
}
/** Quotes the next restoration level. The caller must reject upgrades beyond the room cap. */
export function roomCost(p: Profile, index: number): Cost {
  const level = p.home.rooms[index] + 1;
  return { gold: level * economy.rooms.gold, essence: (level - 1) * economy.rooms.essence };
}
/** Essence spent to craft one rune after the Rune Laboratory discount. */
export function runeCost(p: Profile): Cost {
  return { essence: economy.rooms.rune - p.home.rooms[RoomId.RuneLaboratory] * economy.rooms.laboratory };
}
