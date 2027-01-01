import { WeaponId, ElementId, AbilityId } from '../content/ids';
import { ultimateFor, nativeTools, abilities, classes, defenses, elements, weapons } from '../content';
import type { Mobility, Stat, Stats } from '../sim/types';
import type { Hero, Profile, Skill } from './types';
import { addStats, formatStats, statNames } from './catalog';

/**
 * Stable IDs by partition. New branches must be appended or migrated, never
 * inserted into an existing partition. A branch splits after the root, rejoins,
 * then ends with mutually exclusive keystones. Values are additive percentages
 * except the explicitly counted utility procs. A tree can be respecced for free.
 * A keystone is worth about four ordinary skills and costs as much.
 */
const shared = {
  vigor: [
    'Vigor',
    'health',
    'regen',
    'armor',
    'healing',
    { health: 16, damage: -5 },
    { regen: 10, lifesteal: 2, armor: -3 },
  ],
  rampart: [
    'Rampart',
    'armor',
    'health',
    'repair',
    'towerHealth',
    { armor: 10, move: -5 },
    { towerHealth: 20, health: -6 },
  ],
  bloodOath: [
    'Blood oath',
    'damage',
    'lifesteal',
    'crit',
    'speed',
    { damage: 20, health: -15 },
    { lifesteal: 4, damage: -6 },
    'blood',
  ],
  swiftStep: [
    'Swift step',
    'move',
    'jump',
    'dodge',
    'speed',
    { move: 10, armor: -3 },
    { dodge: 18, jump: 10 },
  ],
  cloudDancer: [
    'Cloud dancer',
    'jump',
    'dodge',
    'move',
    'cooldown',
    { jump: 15, weakpoint: 8 },
    { dodge: 12, crit: 4 },
  ],
  vantage: [
    'Vantage',
    'range',
    'weakpoint',
    'crit',
    'critDamage',
    { weakpoint: 22, speed: -4 },
    { crit: 6, critDamage: 12, range: -6 },
    'vantage',
  ],
  siegecraft: [
    'Siegecraft',
    'towerDamage',
    'towerRange',
    'towerSpeed',
    'towerHealth',
    { towerDamage: 22, damage: -15 },
    { towerSpeed: 16, towerRange: -6 },
  ],
  supplyLine: [
    'Supply line',
    'mana',
    'towerCost',
    'repair',
    'towerHealth',
    { towerCost: 8, repair: 10 },
    { mana: 18, towerHealth: -6 },
  ],
  fieldMedicine: [
    'Field medicine',
    'healing',
    'regen',
    'petCooldown',
    'repair',
    { healing: 25, damage: -8 },
    { repair: 25, towerSpeed: 6 },
    'medicine',
  ],
  runesmith: [
    'Runesmith',
    'elemental',
    'duration',
    'splash',
    'crit',
    { echoes: 1, damage: -4 },
    { elemental: 18, splash: 8 },
  ],
  arcanum: [
    'Arcanum',
    'abilityDamage',
    'resource',
    'cooldown',
    'ultimate',
    { abilityDamage: 20, health: -8 },
    { cooldown: 12, resource: 12 },
  ],
  bondkeeper: [
    'Bondkeeper',
    'petDamage',
    'petCooldown',
    'healing',
    'duration',
    { petDamage: 25, cooldown: -4 },
    { petCooldown: 16, healing: 10 },
  ],
  sharpshooter: [
    'Sharpshooter',
    'crit',
    'critDamage',
    'weakpoint',
    'range',
    { critBlast: 1, crit: 2 },
    { pierce: 1, critDamage: 12 },
    'sharpshooter',
  ],
  bountyHunter: [
    'Bounty hunter',
    'eliteDamage',
    'bossDamage',
    'execute',
    'damage',
    { bossDamage: 25, eliteDamage: -6 },
    { eliteDamage: 20, execute: 6 },
  ],
  ordnance: [
    'Ordnance',
    'splash',
    'knockback',
    'elemental',
    'damage',
    { split: 1, damage: -5 },
    { splash: 22, range: -4 },
  ],
  quartermaster: [
    'Quartermaster',
    'reload',
    'magazine',
    'speed',
    'mana',
    { reload: 22, magazine: -8 },
    { magazine: 24, speed: 5 },
  ],
} satisfies Record<string, Branch>;
type Branch = [string, Stat, Stat, Stat, Stat, Stats, Stats, Skill['icon']?];
const schools: Branch[][] = [
  [
    ['Steel oath', 'armor', 'health', 'regen', 'repair', { armor: 12, move: -6 }, { health: 20, dodge: -6 }],
    [
      'Warband',
      'healing',
      'ultimate',
      'mana',
      'towerHealth',
      { healing: 20, ultimate: 8 },
      { towerHealth: 25, damage: -4 },
    ],
    [
      'Dreadnought',
      'knockback',
      'splash',
      'abilityDamage',
      'resource',
      { knockback: 20, splash: 10 },
      { abilityDamage: 20, speed: -5 },
    ],
    [
      'Bastion',
      'towerHealth',
      'towerDamage',
      'towerCost',
      'repair',
      { towerDamage: 16, towerRange: -4 },
      { towerCost: 8, repair: 12 },
    ],
    [
      'Fury',
      'damage',
      'speed',
      'crit',
      'lifesteal',
      { critBlast: 1, armor: -4 },
      { lifesteal: 5, health: -10 },
    ],
  ],
  [
    [
      'Aether',
      'resource',
      'abilityDamage',
      'ultimate',
      'cooldown',
      { abilityDamage: 18, resource: -6 },
      { ultimate: 25, damage: -4 },
    ],
    [
      'Polar star',
      'duration',
      'towerRange',
      'elemental',
      'splash',
      { duration: 18, towerRange: 8 },
      { elemental: 16, splash: 12 },
    ],
    [
      'Conduit',
      'crit',
      'elemental',
      'critDamage',
      'speed',
      { chainOnCrit: 1, crit: 2 },
      { critDamage: 22, speed: 6 },
    ],
    ['Mirage', 'dodge', 'move', 'jump', 'armor', { move: 12, health: -5 }, { dodge: 16, armor: 5 }],
    [
      'Ley lines',
      'towerSpeed',
      'towerDamage',
      'mana',
      'towerCost',
      { towerSpeed: 20, towerDamage: -8 },
      { towerCost: 8, towerDamage: 8 },
    ],
  ],
  [
    [
      'Foundry',
      'towerDamage',
      'towerSpeed',
      'towerHealth',
      'towerCost',
      { towerDamage: 20, towerCost: -5 },
      { towerHealth: 18, towerSpeed: 8 },
    ],
    ['Gunner', 'damage', 'magazine', 'reload', 'crit', { multishot: 1, damage: -8 }, { crit: 6, reload: 16 }],
    ['Field kit', 'repair', 'healing', 'regen', 'armor', { repair: 24, healing: 8 }, { armor: 8, regen: 8 }],
    [
      'Automation',
      'mana',
      'resource',
      'petDamage',
      'petCooldown',
      { petDamage: 20, petCooldown: 10 },
      { mana: 16, resource: 12 },
    ],
    [
      'Salvo',
      'splash',
      'abilityDamage',
      'towerRange',
      'ultimate',
      { splash: 16, abilityDamage: 10 },
      { towerRange: 12, ultimate: 14 },
    ],
  ],
  [
    [
      'Hawk eye',
      'weakpoint',
      'crit',
      'critDamage',
      'range',
      { pierce: 2, damage: -5 },
      { critDamage: 18, weakpoint: 12 },
    ],
    ['Pathfinder', 'move', 'jump', 'dodge', 'regen', { move: 12, dodge: 8 }, { jump: 22, regen: 8 }],
    [
      'Wild call',
      'petDamage',
      'petCooldown',
      'healing',
      'resource',
      { petDamage: 24, health: -4 },
      { petCooldown: 12, healing: 14 },
    ],
    [
      'Trapper',
      'towerCost',
      'towerRange',
      'duration',
      'towerSpeed',
      { towerRange: 14, duration: 12 },
      { towerCost: 8, towerSpeed: 6 },
    ],
    [
      'Quiver',
      'speed',
      'range',
      'damage',
      'elemental',
      { ricochet: 1, range: 10 },
      { elemental: 14, speed: 8 },
    ],
  ],
  [
    [
      'Harvest moon',
      'lifesteal',
      'execute',
      'health',
      'crit',
      { lifesteal: 5, health: -12 },
      { execute: 10, crit: 4 },
    ],
    ['Veil', 'move', 'dodge', 'speed', 'cooldown', { dodge: 18, move: 6 }, { speed: 14, armor: -5 }],
    [
      'Grave guard',
      'towerHealth',
      'towerDamage',
      'regen',
      'healing',
      { towerHealth: 26, move: -4 },
      { towerDamage: 15, healing: 10 },
    ],
    [
      'Pact',
      'resource',
      'ultimate',
      'petDamage',
      'abilityDamage',
      { ultimate: 22, health: -5 },
      { petDamage: 18, abilityDamage: 10 },
    ],
    [
      'Reckoning',
      'bossDamage',
      'critDamage',
      'eliteDamage',
      'damage',
      { bossDamage: 28, damage: -4 },
      { eliteDamage: 24, critDamage: 12 },
    ],
  ],
  [
    [
      'Distiller',
      'elemental',
      'duration',
      'splash',
      'resource',
      { echoes: 1, duration: 8 },
      { splash: 18, elemental: 12 },
    ],
    [
      'Field medic',
      'healing',
      'health',
      'regen',
      'petCooldown',
      { healing: 24, regen: 8 },
      { health: 18, petCooldown: 8 },
    ],
    [
      'Chain reaction',
      'crit',
      'critDamage',
      'knockback',
      'abilityDamage',
      { critBlast: 1, splash: 4 },
      { abilityDamage: 18, crit: 4 },
    ],
    [
      'Firebreak',
      'towerDamage',
      'towerRange',
      'mana',
      'repair',
      { towerRange: 14, towerDamage: 8 },
      { repair: 20, mana: 12 },
    ],
    [
      'Catalysis',
      'cooldown',
      'ultimate',
      'resource',
      'speed',
      { ultimate: 18, cooldown: 6 },
      { resource: 16, speed: 8 },
    ],
  ],
];
const traversal: [Mobility, string][] = [
  ['airDash', 'Air dash'],
  ['wallRun', 'Wall run'],
  ['glide', 'Glide'],
  ['grapple', 'Grapple'],
  ['slam', 'Heavy slam'],
  ['teleport', 'Teleport'],
];
const points: Partial<Record<Stat, number>> = {
  crit: 2,
  lifesteal: 1,
  armor: 2,
  move: 2,
  regen: 2,
  towerCost: 2,
  cooldown: 3,
  execute: 2,
  dodge: 4,
  healing: 5,
  knockback: 6,
  critDamage: 6,
  weakpoint: 6,
  towerHealth: 6,
  eliteDamage: 6,
  bossDamage: 6,
};
function amount(stat: Stat, scale = 1): Stats {
  return { [stat]: Math.max(1, Math.round((points[stat] ?? 4) * scale)) };
}
const keystoneCost = 4;
const branchParents = [[], [0], [0], [1], [2], [3, 4], [5], [5], [6], [7]];
const studyParents = [[], [0], [0], [1], [2], [3, 4], [5], [5], [6], [7], [8], [9]];
/**
 * Skills indexed by the numeric IDs stored on heroes and loadouts. Preserve existing positions when
 * adding branches.
 */
export const skillTree: Skill[] = [];
/** Released root IDs for the shared disciplines. Use the keys for layout and icon selection. */
export const sharedRoots = {
  vigor: 0,
  rampart: 10,
  bloodOath: 20,
  swiftStep: 30,
  cloudDancer: 40,
  vantage: 50,
  siegecraft: 60,
  supplyLine: 70,
  fieldMedicine: 80,
  runesmith: 90,
  arcanum: 100,
  bondkeeper: 110,
  sharpshooter: 120,
  bountyHunter: 130,
  ordnance: 140,
  quartermaster: 150,
} as const satisfies Record<keyof typeof shared, number>;
const sharedKeys = Object.keys(shared) as (keyof typeof shared)[];
// Save coordinates, independent of catalog lengths and of the order in which
// factories run. Pin every released branch by appending its starting ID here.
// New drafts occupy only the unallocated tail. Never insert into a released range.
const branchStarts: Record<'shared' | 'weapon' | 'class' | 'ability' | 'defense', number[]> = {
  shared: sharedKeys.map((key) => sharedRoots[key]),
  weapon: [160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280, 290, 300],
  class: [
    310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480, 490, 500, 510,
    520, 530, 540, 550, 560, 570, 580, 590, 600,
  ],
  ability: [
    610, 622, 634, 646, 658, 670, 682, 694, 706, 718, 730, 742, 754, 766, 778, 790, 802, 814, 826, 838, 850,
    862, 874, 886, 898, 910, 922, 934, 946, 958,
  ],
  defense: [
    970, 982, 994, 1006, 1018, 1030, 1042, 1054, 1066, 1078, 1090, 1102, 1114, 1126, 1138, 1150, 1162, 1174,
    1186, 1198, 1210, 1222, 1234, 1246,
  ],
};
/** The first unallocated skill ID. Release tests reject any branch that still uses a draft ID. */
export const firstDraftSkill = Math.max(
  ...Object.entries(branchStarts).map(
    ([kind, starts]) => Math.max(...starts) + (kind === 'defense' || kind === 'ability' ? 12 : 10),
  ),
);
let nextDraft = firstDraftSkill;
function branchOffset(kind: keyof typeof branchStarts, index: number, size: number) {
  const pinned = branchStarts[kind][index];
  if (pinned !== undefined) return pinned;
  const start = nextDraft;
  nextDraft += size;
  return start;
}
function addBranch(
  tree: Skill['tree'],
  subject: number,
  branch: string,
  nodes: Partial<Skill>[],
  index: number,
  weapon?: number,
) {
  const offset = branchOffset(weapon === undefined ? tree : 'weapon', index, nodes.length),
    n = nodes.length,
    parents = n === 12 ? studyParents : branchParents;
  nodes.forEach((node, i) => {
    const stats = node.stats ?? {};
    const terminal = i >= n - 2;
    const base = Object.keys(stats)[0] as Stat;
    const detail = [
      node.unlock ? 'Learn ' + branch : undefined,
      node.mobility ? 'Unlock ' + node.name : undefined,
      formatStats(stats, tree),
      node.element ? 'Convert to ' + elements[node.element].name : undefined,
    ]
      .filter(Boolean)
      .join(' · ');
    if (skillTree[offset + i]) throw Error('Duplicate skill ID');
    skillTree[offset + i] = {
      id: offset + i,
      tree,
      subject,
      branchId: offset,
      branch,
      weapon,
      name: node.name ?? statNames[base] + (terminal ? ' mastery' : ''),
      cost: terminal ? keystoneCost : 1,
      description: detail,
      parents: parents[i].map((p) => offset + p),
      excludes: terminal ? [offset + (i === n - 1 ? n - 2 : n - 1)] : [],
      ...node,
      stats,
    };
  });
}
function discipline([title, a, b, c, d, first, last, icon]: Branch, index: number, subject = -1) {
  const talent: Partial<Skill>[] = [
    { name: title, icon, stats: amount(a) },
    { stats: amount(b) },
    { stats: amount(c) },
    { name: statNames[b] + ' II', stats: amount(b, 1.5) },
    { name: statNames[c] + ' II', stats: amount(c, 1.5) },
    { stats: amount(d) },
    { name: 'Focus', icon: 'focus', stats: addStats({}, amount(a), amount(b, 0.6)) },
    { name: 'Balance', icon: 'balance', stats: addStats({}, amount(c), amount(d, 0.6)) },
    { name: title + ' · Sun', icon: 'sun', stats: first },
    { name: title + ' · Moon', icon: 'moon', stats: last },
  ];
  if (subject === -1) {
    const key = sharedKeys[index];
    const m = key === 'swiftStep' ? 0 : key === 'cloudDancer' ? 2 : key === 'runesmith' ? 4 : -1;
    if (m >= 0)
      for (let i = 0; i < 2; i++) {
        const [mobility, name] = traversal[m + i];
        Object.assign(talent[1 + i], { name, mobility, cost: 2 });
      }
  }
  addBranch(subject === -1 ? 'shared' : 'class', subject, title, talent, index);
}
sharedKeys.forEach((key, i) => discipline(shared[key], i));
weapons.forEach((weapon, id) => {
  const ranged = !weapon.melee;
  addBranch(
    'shared',
    -1,
    weapon.name,
    [
      { name: 'Familiar grip', stats: { damage: 5 } },
      { name: 'Tempo', stats: { speed: 6 } },
      { name: 'Reach', stats: { range: 8 } },
      { name: 'Follow through', stats: weapon.ammo ? { reload: 10 } : { knockback: 10 } },
      { name: 'Steady hand', stats: ranged ? { weakpoint: 12 } : { lifesteal: 2 } },
      { name: 'Honed edge', stats: { crit: 4 } },
      { name: 'Long fight', stats: weapon.ammo ? { magazine: 16 } : { damage: 6, speed: 4 } },
      { name: 'Exposed flank', stats: { critDamage: 12 } },
      { name: 'Flood', stats: ranged ? { multishot: 1, damage: -8 } : { splash: 16, speed: 12 } },
      { name: 'Pinpoint', stats: ranged ? { pierce: 2, weakpoint: 10 } : { lifesteal: 4, execute: 6 } },
    ],
    id,
    id,
  );
});
schools.forEach((school, i) => school.forEach((b, j) => discipline(b, i * 5 + j, i)));
const supportAbilities: number[] = [
  AbilityId.IronOath,
  AbilityId.WarHorn,
  AbilityId.FieldRepair,
  AbilityId.Overclock,
  AbilityId.Quarry,
  AbilityId.Elixir,
  AbilityId.NightParade,
];
abilities.forEach((ability, subject) => {
  const support = supportAbilities.includes(subject);
  const element =
    ability.element === ElementId.Fire
      ? 2
      : ability.element === ElementId.Ice
        ? 3
        : ability.element === ElementId.Electricity
          ? 4
          : 1;
  const ult = ability.ultimate;
  addBranch(
    'ability',
    subject,
    ability.name,
    [
      { name: 'Attunement', stats: { abilityDamage: 7 }, unlock: true, cost: 2 },
      { name: 'Momentum', stats: ult ? { ultimate: 7 } : { resource: 9 } },
      { name: 'Projection', stats: { range: 10 } },
      { name: 'Cadence', stats: { cooldown: 8 } },
      { name: 'Well spring', stats: support ? { duration: 14 } : { crit: 5 } },
      { name: 'Amplify', stats: { abilityDamage: 10 } },
      { name: 'Tide', stats: { ultimate: 12 } },
      { name: 'Echo', stats: { elemental: 12 } },
      { name: 'Overflow', stats: { abilityDamage: 8, range: 6 } },
      { name: 'Resonance', stats: { cooldown: 6, duration: 8 } },
      {
        name: 'Burst',
        stats: support ? { abilityDamage: 24, cooldown: -6 } : { abilityDamage: 20, crit: 6, range: -8 },
      },
      { name: elements[element].name + ' casting', stats: { elemental: 16, cooldown: 6 }, element },
    ],
    subject,
  );
});
defenses.forEach((defense, subject) => {
  const element = defense.element === ElementId.Poison ? 1 : defense.element + 1;
  const barrier = defense.block;
  addBranch(
    'defense',
    subject,
    defense.name,
    [
      { name: 'Blueprint', stats: { towerDamage: 8 }, unlock: true, cost: 2 },
      { name: 'Bracing', stats: { towerHealth: 12 } },
      { name: 'Sight line', stats: { towerRange: 9 } },
      { name: 'Salvaged parts', stats: { towerCost: 6 } },
      { name: 'Gearing', stats: { towerSpeed: 9 } },
      { name: 'Overdrive', stats: { towerDamage: 10 } },
      { name: 'Standard fittings', stats: { repair: 16 } },
      { name: 'Calibration', stats: { crit: 6 } },
      { name: 'Temper', stats: { towerHealth: 12, towerSpeed: 5 } },
      { name: 'Extended reach', stats: { towerRange: 10, elemental: 8 } },
      {
        name: 'Reinforced',
        stats: barrier ? { towerHealth: 35, towerCost: -5 } : { towerDamage: 24, towerSpeed: -6 },
      },
      { name: elements[element].name + ' core', stats: { elemental: 16, towerSpeed: 7 }, element },
    ],
    subject,
  );
});

// The catalog keeps its stable save IDs. Each hero sees the same six sectors,
// with their own five class specializations interleaved among the shared skills.
const clusters: Skill[][] = [];
for (const node of skillTree) {
  if (!node.parents.length) clusters.push([]);
  clusters.at(-1)!.push(node);
}

function createWeb(classId: number) {
  const disciplineRoot = (id: number) => clusters.find(([n]) => n.id === id)!;
  const school = clusters.filter(([n]) => n.tree === 'class' && n.subject === classId);
  const weapon = (id: number) => clusters.find(([n]) => n.weapon === id)!;
  const tool = (tree: 'ability' | 'defense', id: number) =>
    clusters.find(([n]) => n.tree === tree && n.subject === id)!;
  const rings = [
    [
      sharedRoots.vigor,
      sharedRoots.arcanum,
      sharedRoots.siegecraft,
      sharedRoots.swiftStep,
      sharedRoots.bloodOath,
      sharedRoots.runesmith,
    ].map(disciplineRoot),
    [
      disciplineRoot(sharedRoots.rampart),
      disciplineRoot(sharedRoots.fieldMedicine),
      disciplineRoot(sharedRoots.bondkeeper),
      school[0],
      disciplineRoot(sharedRoots.supplyLine),
      school[1],
      disciplineRoot(sharedRoots.vantage),
      disciplineRoot(sharedRoots.cloudDancer),
      disciplineRoot(sharedRoots.sharpshooter),
      disciplineRoot(sharedRoots.bountyHunter),
      disciplineRoot(sharedRoots.ordnance),
      disciplineRoot(sharedRoots.quartermaster),
    ],
    [
      [weapon(WeaponId.SwordAndShield), weapon(WeaponId.Greatsword), weapon(WeaponId.Hammer)],
      [weapon(WeaponId.Staff), school[2], weapon(WeaponId.Wand)],
      [weapon(WeaponId.AssaultRifle), weapon(WeaponId.Shotgun), weapon(WeaponId.Minigun)],
      [weapon(WeaponId.SniperRifle), weapon(WeaponId.Bow), weapon(WeaponId.Crossbow)],
      [weapon(WeaponId.DualDaggers), school[3], weapon(WeaponId.Scythe)],
      [weapon(WeaponId.RocketLauncher), school[4], weapon(WeaponId.GrenadeLauncher)],
    ].flatMap((group, i) => [...group, tool('ability', ultimateFor(i))]),
    classes.flatMap((_, i) => [
      ...nativeTools('ability', i).map((id) => tool('ability', id)),
      ...nativeTools('defense', i).map((id) => tool('defense', id)),
    ]),
  ];
  // Keep the original spokes and bridge parents. Append new disciplines
  // in saved order beyond the last spoke, regardless of catalog.
  const placed = new Set(rings.flat());
  for (const group of clusters) {
    const [root] = group;
    if (!placed.has(group) && (root.tree !== 'class' || root.subject === classId)) rings.at(-1)!.push(group);
  }
  // Two neighboring forks feed each junction. Either approach opens both
  // outward routes. Edges only point outwards, so no loop can fund itself.
  const bridges = new Map<number, number[]>();
  for (let r = 1; r < rings.length; r++) {
    const inner = rings[r - 1];
    rings[r].forEach(([root], i) => {
      const left = Math.floor((i + inner.length * 2 - 1) / 2) % inner.length;
      const right = (left + 1) % inner.length;
      bridges.set(root.id, [inner[left][2].id, inner[right][1].id]);
    });
  }
  return { rings, bridges };
}
const webs = classes.map((_, i) => createWeb(i));
/**
 * Resolves class-specific parent links. Preserves already disconnected roots in legacy saves while
 * enforcing bridges for new selections.
 */
export function skillWeb(hero: Pick<Hero, 'classId' | 'skills'>) {
  const { rings, bridges } = webs[hero.classId];
  const saved = new Set(hero.skills);
  // Only an already disconnected entry in the persisted build gets to stay
  // independent. A draft can never create a new exception by removing a link.
  const parents = (n: Skill) => {
    const approach = bridges.get(n.id);
    if (!approach || (saved.has(n.id) && !approach.some((id) => saved.has(id)))) return n.parents;
    return approach;
  };
  return { rings, parents };
}

/**
 * Extends a draft along the lowest additional point cost to a target, dropping its exclusive sibling.
 * Validate the result with skillPreview.
 */
export function skillRoute(hero: Hero, from: number[], target: Skill) {
  const { parents } = skillWeb(hero);
  const owned = new Set(from);
  function visit(n: Skill): number[] {
    if (owned.has(n.id)) return [];
    const choices = parents(n).map((id) => visit(skillTree[id]));
    const path = choices.sort((a, b) => skillCost(a) - skillCost(b))[0] ?? [];
    return [...path, n.id];
  }
  return [...from.filter((id) => !target.excludes?.includes(id)), ...visit(target)];
}

/**
 * Removes the target and any descendants that lose their last selected parent. The original draft
 * remains unchanged.
 */
export function refundSkill(hero: Hero, from: number[], target: Skill) {
  const { parents, rings } = skillWeb(hero);
  const keep = new Set(from);
  keep.delete(target.id);
  // Ring order, then catalog order within each cluster, is topological.
  for (const ring of rings)
    for (const group of ring)
      for (const n of group) {
        if (!keep.has(n.id)) continue;
        const before = parents(n);
        if (before.length && !before.some((id) => keep.has(id))) keep.delete(n.id);
      }
  return [...keep];
}

const treeCosts = webs.map(({ rings }) =>
  rings.flat(2).reduce((sum, n) => sum + (n.excludes?.length ? n.cost / 2 : n.cost), 0),
);
/** Points for a full tree, which holds every skill except one keystone of each pair. */
export const treeCost = (classId: number) => treeCosts[classId];
/** Skill point awards. Every source is derived from saved progress, so no balance is stored. */
export const pointRules = { start: 6, milestoneLevels: 10, milestone: 2, prestige: 10, mastery: 2 } as const;
/** Milestones passed between two levels. Each one gives extra points. */
export const milestonesBetween = (from: number, to: number) =>
  Math.floor(to / pointRules.milestoneLevels) - Math.floor(from / pointRules.milestoneLevels);
type Account = Pick<Profile, 'mastery'>;
/**
 * Splits a hero's points by source. Mastery points belong to heroes that have reached level 100.
 * Prestige keeps them, so starting over never costs the long-term progress.
 */
export function pointSources(account: Account, hero: Hero) {
  const level = Math.min(hero.level, 100);
  const veteran = level === 100 || hero.prestige > 0;
  return {
    level: pointRules.start + level - 1,
    milestones: Math.floor(level / pointRules.milestoneLevels) * pointRules.milestone,
    prestige: hero.prestige * pointRules.prestige,
    mastery: veteran ? account.mastery * pointRules.mastery : 0,
    veteran,
  };
}
/** Total skill points earned before subtracting selected nodes, up to the cost of a full tree. */
export function skillPoints(account: Account, hero: Hero) {
  const { level, milestones, prestige, mastery } = pointSources(account, hero);
  return Math.min(treeCost(hero.classId), level + milestones + prestige + mastery);
}
/**
 * Limit for editing the active build. A build learned under older prices stays whole and can be
 * rearranged up to its present cost, but never grows until the hero has earned enough points.
 */
export const skillBudget = (account: Account, hero: Hero) =>
  Math.max(skillPoints(account, hero), skillCost(hero.skills));
/** Sums point costs, counting each supplied ID. An unknown node makes the cost infinite. */
export const skillCost = (ids: number[]) =>
  ids.reduce((sum, id) => sum + (skillTree[id]?.cost ?? Infinity), 0);
/**
 * Checks duplicates, class access, connectivity, exclusions and the supplied point budget. Returns
 * the first rejection or an empty string.
 */
export function skillPreview(hero: Hero, ids: number[], points: number): string {
  const { parents } = skillWeb(hero);
  const selected = new Set(ids);
  if (selected.size !== ids.length) return 'A skill may only be selected once.';
  for (const id of ids) {
    const node = skillTree[id];
    if (!node) return 'Unknown skill.';
    if (node.tree === 'class' && node.subject !== hero.classId)
      return 'Only ' + classes[node.subject].name + ' can study this path.';
    const before = parents(node);
    if (before.length && !before.some((p) => selected.has(p)))
      return 'Connect ' + node.name + ' to an earlier node.';
    if (node.excludes?.some((p) => selected.has(p)))
      return 'Choose only one keystone in ' + node.branch + '.';
  }
  if (skillCost(ids) > points) return 'Insufficient skill points.';
  return '';
}
/**
 * Checks whether the hero owns a tool natively or has learned its cross-class unlock in the matching
 * tree.
 */
export function unlocked(hero: Hero, kind: 'ability' | 'ultimate' | 'defense', id: number): boolean {
  const entry = kind === 'defense' ? defenses[id] : abilities[id];
  if (!entry || (kind !== 'defense' && abilities[id].ultimate !== (kind === 'ultimate'))) return false;
  if (entry.classId === hero.classId) return true;
  return hero.skills.some((x) => {
    const n = skillTree[x];
    return n.unlock && n.subject === id && n.tree === (kind === 'defense' ? 'defense' : 'ability');
  });
}
/** Retain accessible cross-class choices. Backfill gaps with unused native tools. */
export function resetUnavailable(hero: Hero) {
  for (const kind of ['ability', 'defense'] as const) {
    const list = kind === 'ability' ? hero.abilities : hero.defenses;
    const native = nativeTools(kind, hero.classId);
    list.forEach((id, i) => {
      if (!unlocked(hero, kind, id)) list[i] = native.find((n) => !list.includes(n))!;
    });
  }
  if (!unlocked(hero, 'ultimate', hero.ultimate)) hero.ultimate = ultimateFor(hero.classId);
}
/**
 * Projects added and removed IDs onto catalog entries in the order of the new and old selections
 * respectively.
 */
export function skillDelta(previous: number[], next: number[]) {
  const before = new Set(previous),
    after = new Set(next);
  return {
    gain: next.filter((id) => !before.has(id)).map((id) => skillTree[id]),
    loss: previous.filter((id) => !after.has(id)).map((id) => skillTree[id]),
  };
}
/** Confirmation text enumerating what resets, what survives and what prestige awards. */
export const prestigePreview =
  'Reset this level 100 hero to level 1 and zero XP, refund all skills and restore native tools. Saved loadouts remain, but require enough points to apply. Keep equipped items, names, appearance, pets, attributes, mastery and its skill points, proficiencies and all other progress. Gain one prestige rank, one permanent attribute, 10 permanent skill points for this hero and the Sunfire skin.';
