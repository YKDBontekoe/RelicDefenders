import { random } from './random';
import { npcs } from './npcs';
import { indoorSiege, indoorSites } from './indoor';
export { indoorSiege } from './indoor';
export { npcs, type Npc, type Topic } from './npcs';

/** Damage element IDs are shared by weapons, gear, abilities and defenses. Index zero is physical. */
export const elements = [
  { name: 'Physical', color: '#f9e6ba' },
  { name: 'Fire', color: '#ff8545' },
  { name: 'Ice', color: '#77dfff' },
  { name: 'Electricity', color: '#b599ff' },
  { name: 'Poison', color: '#9dde63' },
];
/**
 * Unordered element pairs that trigger a combined effect. The simulation dispatches by the matching
 * row index.
 */
export const reactions = [
  { name: 'Gas', elements: [1, 4], description: 'Ignite the lingering cloud with fire.' },
  { name: 'Corrosion', elements: [3, 4], description: 'Strip armor for six seconds.' },
  { name: 'Blast', elements: [1, 2], description: 'Damage enemies around the target.' },
  { name: 'Magnetic', elements: [2, 3], description: 'Disrupt shields and stagger.' },
  { name: 'Plasma', elements: [1, 3], description: 'Chain explosions to nearby targets.' },
  { name: 'Viral', elements: [2, 4], description: 'Increase damage received for six seconds.' },
];
/**
 * Hero archetypes in saved class order. Weapon pairs seed new heroes and affinity lists determine
 * class weapon damage bonuses.
 */
export const classes = [
  {
    name: 'Vanguard',
    resource: 'Rage',
    weapons: [9, 13],
    affinity: [9, 12, 13],
    hp: 240,
    color: '#ef8966',
    passive: 'Taking or dealing damage builds Rage. Resist the last blow below 30% health.',
  },
  {
    name: 'Arcanist',
    resource: 'Arcana',
    weapons: [7, 8],
    affinity: [7, 8],
    hp: 150,
    color: '#ae9bfc',
    passive: 'Regenerate Arcana and recover more from spell chains.',
  },
  {
    name: 'Engineer',
    resource: 'Energy',
    weapons: [0, 1],
    affinity: [0, 1, 2, 3],
    hp: 185,
    color: '#eec26c',
    passive: 'Hits and defense damage restore Energy. Repair for less mana.',
  },
  {
    name: 'Huntress',
    resource: 'Focus',
    weapons: [5, 6],
    affinity: [5, 6],
    hp: 170,
    color: '#8ecb85',
    passive: 'Precision hits and traps generate Focus. Gain increased weak point damage.',
  },
  {
    name: 'Reaper',
    resource: 'Souls',
    weapons: [11, 10],
    affinity: [10, 11],
    hp: 195,
    color: '#d48fd4',
    passive: 'Harvest Souls and health on kills.',
  },
  {
    name: 'Alchemist',
    resource: 'Catalysts',
    weapons: [4, 14],
    affinity: [4, 14],
    hp: 175,
    color: '#73dfd0',
    passive: 'Gain Catalysts on elemental hits and reactions. Carry a larger area of effect.',
  },
];

/** Speeds in ticks between attacks. Reach in metres. Zero magazine means no reload. */
function weapon(
  name: string,
  primary: string,
  alternate: string,
  damage: number,
  interval: number,
  range: number,
  ammo: number,
  reload: number,
  element = 0,
) {
  return { name, primary, alternate, damage, interval, range, ammo, reload, element, melee: range < 6 };
}
/**
 * Weapon IDs are stored on gear and packed into hit events. Intervals and reloads use simulation
 * ticks, ranges use metres and zero ammunition means no magazine.
 */
export const weapons = [
  weapon('Assault rifle', 'Automatic fire', 'Charged burst', 21, 4, 50, 36, 39),
  weapon('Shotgun', 'Pellet spread', 'Explosive slug', 24, 23, 23, 7, 48),
  weapon('Sniper rifle', 'Precision shot', 'Piercing beam', 198, 34, 120, 5, 55),
  weapon('Minigun', 'Sustained fire', 'Overdrive', 14, 3, 44, 90, 66),
  weapon('Rocket launcher', 'Rockets', 'Homing barrage', 158, 31, 58, 5, 58, 1),
  weapon('Bow', 'Charged arrows', 'Arrow rain', 161, 24, 80, 0, 0),
  weapon('Crossbow', 'Rapid bolts', 'Explosive bolt', 47, 8, 56, 15, 34),
  weapon('Staff', 'Elemental orbs', 'Channeled beam', 78, 16, 46, 0, 0, 2),
  weapon('Wand', 'Magic bolts', 'Detonation', 33, 6, 37, 0, 0, 3),
  weapon('Greatsword', 'Heavy chain', 'Ground slam', 130, 22, 4.2, 0, 0),
  weapon('Dual daggers', 'Quick strikes', 'Shadow dash', 42, 6, 2.9, 0, 0),
  weapon('Scythe', 'Wide sweeps', 'Soul extraction', 93, 16, 4.7, 0, 0),
  weapon('Hammer', 'Crushing strikes', 'Shockwave', 168, 26, 3.8, 0, 0),
  weapon('Sword and shield', 'Combo', 'Block and parry', 74, 13, 3.5, 0, 0),
  weapon('Grenade launcher', 'Bouncing grenades', 'Remote detonation', 137, 24, 38, 7, 52, 4),
];

/**
 * Physical plane selected for placement. A defense that supports several planes still has one
 * attachment surface once built.
 */
export type Surface = 'ground' | 'wall' | 'ceiling';
function defense(
  name: string,
  description: string,
  cost: number,
  du: number,
  damage: number,
  interval: number,
  range: number,
  hp: number,
  element = 0,
  radius = 0.8,
  arc = 360,
  surface: Surface | 'any' = 'ground',
  block = false,
) {
  return { name, description, cost, du, damage, interval, range, hp, element, radius, arc, surface, block };
}
/** Horizontal clearance required for a mortar shot, in world metres. */
export const mortarDeadZone = 3.8;
/**
 * Base stats indexed by defense kind. Cost is mana, interval is ticks, range and radius are metres,
 * and the targeting arc is in degrees.
 */
export const defenses = [
  defense(
    'Iron wall',
    'Block attackers and reflect part of each blow.',
    40,
    3,
    16,
    30,
    2.3,
    1120,
    0,
    1.3,
    360,
    'ground',
    true,
  ),
  defense(
    'Spike trench',
    'Strike all ground units passing over the spikes.',
    30,
    2,
    29,
    25,
    2.4,
    260,
    0,
    0.85,
  ),
  defense('Siege cannon', 'Fire heavy shells that stun clusters.', 180, 12, 193, 70, 23, 520, 0, 1.12, 165),
  defense('Rally standard', 'Increase ally damage and grant resistance.', 65, 5, 14, 30, 8, 320),
  defense('Frost aura', 'Chill nearby enemies and freeze repeated contacts.', 75, 6, 15, 27, 5.4, 310, 2),
  defense(
    'Lightning spire',
    'Jump between up to four foes. Wet enemies conduct.',
    120,
    9,
    65,
    41,
    13,
    360,
    3,
    0.82,
    360,
    'any',
  ),
  defense(
    'Prism beam',
    'Cut through targets along a narrow beam.',
    85,
    6,
    20,
    11,
    16,
    370,
    1,
    0.75,
    125,
    'any',
  ),
  defense('Gravity well', 'Pull ground units into a tight group.', 105, 8, 30, 58, 6.8, 300, 3),
  defense(
    'Bolt turret',
    'Track ground and air targets with rapid bolts.',
    60,
    5,
    19,
    10,
    15,
    380,
    0,
    0.73,
    360,
    'any',
  ),
  defense(
    'Drone nest',
    'Launch mobile interceptors that favor flying enemies.',
    85,
    7,
    28,
    21,
    17,
    305,
    3,
    0.84,
    360,
    'any',
  ),
  defense(
    'Mortar',
    'Bombard packs from above. Cannot fire inside the inner ring.',
    115,
    9,
    125,
    58,
    21,
    340,
    1,
    0.98,
  ),
  defense(
    'Repair station',
    'Mend allies and repair nearby structures.',
    75,
    5,
    29,
    40,
    7,
    335,
    0,
    0.77,
    360,
    'any',
  ),
  defense(
    'Ballista',
    'Skewer armored enemies with heavy bolts.',
    60,
    5,
    84,
    38,
    23,
    340,
    0,
    0.92,
    135,
    'any',
  ),
  defense('Snare', 'Root enemies at the trigger point.', 35, 3, 22, 54, 3.1, 250, 0, 0.73),
  defense(
    'Ceiling volley',
    'Rain volleys beneath a bridge or archway.',
    55,
    4,
    60,
    31,
    5.8,
    270,
    0,
    0.75,
    360,
    'ceiling',
  ),
  defense(
    'Decoy',
    'Draw enemies away from the lane and explode on defeat.',
    45,
    4,
    90,
    55,
    7,
    615,
    1,
    0.67,
    360,
    'ground',
    true,
  ),
  defense(
    'Bone guard',
    'Bar passage and steal health from foes in reach.',
    60,
    5,
    44,
    34,
    3.2,
    825,
    0,
    1,
    360,
    'ground',
    true,
  ),
  defense(
    'Soul lantern',
    'Drain foes and transfer vitality to wounded heroes.',
    80,
    6,
    30,
    34,
    7,
    275,
    4,
    0.72,
    360,
    'any',
  ),
  defense('Grave gate', 'Raise a spectral guard behind the front line.', 110, 8, 68, 38, 9, 450, 0, 1.02),
  defense(
    'Spectral blades',
    'Slice nearby enemies in a spinning arc.',
    65,
    5,
    24,
    15,
    3.7,
    365,
    0,
    0.8,
    360,
    'any',
  ),
  defense('Poison vent', 'Release clouds to poison a crowd.', 60, 5, 24, 32, 4.1, 275, 4, 0.75, 360, 'any'),
  defense(
    'Flame jet',
    'Ignite foes in a cone. Detonate gas clouds.',
    90,
    7,
    26,
    13,
    7.5,
    340,
    1,
    0.8,
    90,
    'any',
  ),
  defense('Acid bath', 'Weaken armor and slow enemies passing through.', 70, 5, 32, 34, 4.2, 310, 4, 0.8),
  defense('Volatile mine', 'Trigger an explosive charge, then rearm.', 50, 4, 155, 105, 3.3, 190, 1, 0.63),
];
/** Targeting options in the order accepted by the tower priority command. */
export const priorities = ['First', 'Strongest', 'Weakest', 'Nearest', 'Air', 'Boss'];
/** Tier-three specialization labels for offensive defenses, indexed by the chosen branch. */
export const branches = ['Piercing', 'Multishot'];
/** Tier-five offensive upgrade labels in the order used by damage and firing rules. */
export const evolutions = ['Boss hunter', 'Barrage', 'Lightning', 'Armor break'];
/** Tier-three options for support defenses. Their branch indices control power or range. */
export const supportBranches = ['Amplify', 'Extend'];
/** Tier-five options for support defenses, indexed by the tower’s final evolution. */
export const supportEvolutions = ['Reinforce', 'Rapid pulse', 'Conduct', 'Cripple'];
/** Defense kinds that use the support specialization and evolution choices. */
export const supportDefenses = [0, 3, 11, 15];

function skill(
  name: string,
  description: string,
  cost: number,
  cooldown: number,
  power: number,
  radius: number,
  element = 0,
) {
  return { name, description, cost, cooldown, power, radius, element };
}
/** Cooldowns in seconds. 0..23 normal skills. 24..29 ultimate, paid with 100 charge. */
export const abilities = [
  skill('Shield rush', 'Lunge into foes and throw them back.', 12, 5, 122, 4),
  skill('Iron oath', 'Brace against attacks and taunt nearby foes.', 18, 11, 30, 9),
  skill('War horn', 'Empower nearby allies and restore health.', 26, 14, 72, 11),
  skill('Earthsplitter', 'Stagger a line of enemies with a heavy wave.', 25, 9, 206, 3.4),
  skill('Hoarfrost', 'Snap-freeze a cluster.', 15, 6, 94, 5, 2),
  skill('Forked spark', 'Bounce between up to eight enemies.', 18, 6, 112, 9, 3),
  skill('Sun prism', 'Sweep a burning lance through a lane.', 22, 7, 178, 2.4, 1),
  skill('Singularity', 'Collapse the field and draw foes in.', 30, 13, 104, 8, 3),
  skill('Scatter charge', 'Hurl an explosive charge into the lane.', 14, 5, 148, 4.8, 1),
  skill('Field repair', 'Rebuild damaged defenses and mend allies.', 20, 8, 145, 9),
  skill('Overclock', 'Accelerate nearby defenses and allies.', 25, 13, 50, 12, 3),
  skill('Bombardment', 'Mark a barrage of five delayed impacts.', 32, 12, 106, 5.8, 1),
  skill('Split shot', 'Send a fan of arrows forward.', 12, 5, 119, 4),
  skill('Briar field', 'Bind ground units in thorny vines.', 18, 8, 84, 5.8, 4),
  skill('Quarry', 'Expose weak points and hidden enemies.', 16, 9, 30, 12),
  skill('Vault', 'Leap backward and loose a frost volley.', 22, 7, 160, 6, 2),
  skill('Blood price', 'Drain enemies to recover health.', 10, 5, 112, 5),
  skill('Shade step', 'Slip through foes and strike behind them.', 15, 5, 135, 4),
  skill('Grave chill', 'Slow enemies and leave a soul mark.', 23, 10, 124, 7, 2),
  skill('Harvest', 'Execute weak targets and collect Souls.', 30, 12, 202, 7),
  skill('Venom flask', 'Coat targets in lingering poison.', 12, 5, 104, 5, 4),
  skill('Flash fire', 'Ignite a lane and detonate gas.', 18, 6, 142, 5, 1),
  skill('Storm vial', 'Drench a group and discharge lightning.', 23, 9, 127, 7, 3),
  skill('Elixir', 'Fortify allies and heal their wounds.', 27, 12, 118, 10),
  skill('Citadel', 'Draw every threat, shatter armor and shield allies.', 100, 22, 550, 13),
  skill('Falling star', 'Strike a frozen field with a burning meteor.', 100, 22, 720, 10, 1),
  skill('Sky battery', 'Saturate an area with twelve orbital blasts.', 100, 22, 175, 9, 3),
  skill('Wild hunt', 'Mark all foes and unleash a storm of arrows.', 100, 22, 480, 34),
  skill('Night parade', 'Drain the lane and return fallen allies.', 100, 22, 465, 16),
  skill('Transmutation', 'Chain fire, ice, poison and lightning.', 100, 22, 188, 11, 4),
];
function companion(name: string, ability: string, cooldown: number, element = 0) {
  return { name, ability, cooldown, element };
}
/** Companion species in saved order. Ability cooldowns are seconds before pet bonuses. */
export const pets = [
  companion('Baby Dragon', 'Fire breath', 14, 1),
  companion('Mechanical Owl', 'Mark targets', 12),
  companion('Spirit Fox', 'Restore mana', 24),
  companion('Stone Golem', 'Taunt', 16),
  companion('Phoenix', 'Revive', 70, 1),
  companion('Slime', 'Absorb projectiles', 18),
  companion('Thunder Wolf', 'Chain lightning', 15, 3),
  companion('Mimic', 'Find materials', 30),
  companion('Moss Stag', 'Heal allies', 18),
  companion('Clockwork Beetle', 'Repair', 15),
  companion('Glass Moth', 'Reveal hidden foes', 12),
  companion('Tide Otter', 'Soak a lane', 12),
  companion('Ember Lynx', 'Ignite gas', 13, 1),
  companion('Frost Finch', 'Chill', 12, 2),
  companion('Rift Ray', 'Pull enemies', 17, 3),
];

function mob(
  name: string,
  counter: string,
  hp: number,
  speed: number,
  damage: number,
  reach: number,
  height = 1.72,
  radius = 0.53,
) {
  return { name, counter, hp, speed, damage, reach, height, radius };
}
/**
 * Base enemy stats in spawn order by kind. Speed is metres per second. Reach, height and body radius
 * are metres before encounter adjustments.
 */
export const enemies = [
  mob('Grunt', 'Thin out groups before they converge.', 90, 2.3, 14, 1.6),
  mob('Brute', 'Break the heavy windup before it connects.', 305, 1.5, 47, 2.5, 2.65, 0.88),
  mob('Assassin', 'Regroup and dodge its marked lunge.', 145, 4.1, 30, 2.2, 1.63, 0.48),
  mob('Saboteur', 'Interrupt the disable tether.', 124, 2.9, 10, 6),
  mob('Shaman', 'Stop the healing channel.', 146, 1.95, 15, 6.5),
  mob('Necromancer', 'Clear marked corpses before they rise.', 176, 1.65, 19, 8, 2, 0.56),
  mob('Burrower', 'Watch for ground ripples near the core.', 130, 3.15, 21, 1.7, 1.2, 0.64),
  mob('Wyvern', 'Cover air lanes with turrets or ranged attacks.', 125, 3.15, 18, 6, 1.55, 0.76),
  mob('Shieldbearer', 'Flank the shield or use a magnetic reaction.', 240, 1.8, 19, 1.9, 2.15, 0.7),
  mob('Mimic', 'Look for a flickering false chest.', 160, 3.6, 32, 1.9, 1.3, 0.68),
  mob('Siege beast', 'Rush the artillery before the barrage lands.', 290, 1.45, 39, 15, 2.65, 0.96),
  mob('Rift mage', 'Destroy the temporary portal.', 195, 1.75, 19, 8, 2, 0.52),
  mob('Ash runner', 'Slow its sprint or detonate it early.', 82, 3.2, 16, 1.55, 1.56, 0.45),
  mob('Frost herald', 'Leave the freezing circle.', 203, 1.9, 19, 7, 2, 0.56),
  mob('Sapper', 'Detonate at a safe distance.', 102, 3, 54, 1.8, 1.5, 0.51),
  mob('Banner carrier', 'Remove the speed aura.', 212, 2, 15, 1.75, 2, 0.59),
  mob('Mirror wisp', 'Shoot between shield pulses.', 118, 2.7, 18, 6, 1.35, 0.58),
  mob('Golem', 'Target exposed joints and stagger it.', 366, 1.3, 34, 2.2, 2.65, 0.86),
  mob('Leech', 'Break the tether by leaving its reach.', 149, 2.35, 16, 5.6, 1.4, 0.53),
  mob('Storm drummer', 'Stagger the rhythm to stop the shockwave.', 215, 1.95, 25, 6, 1.92, 0.59),
];

function region(
  name: string,
  size: 'Small' | 'Medium' | 'Large' | 'Massive',
  gates: number,
  objectives: number,
  boss: string,
  mechanic: string,
  counter: string,
  weather: string,
  height: number,
  radius: number,
  roster: number[],
  choices: string[],
) {
  return {
    name,
    size,
    gates,
    objectives,
    boss,
    mechanic,
    counter,
    weather,
    height,
    radius,
    roster,
    choices,
    waves: { Small: 5, Medium: 7, Large: 10, Massive: 15 }[size],
  };
}
/**
 * Outdoor regions in campaign order. Each index also selects a boss, its dimensions in metres and the
 * region’s equipment pool.
 */
export const maps = [
  region(
    'Emberfall Keep',
    'Small',
    3,
    1,
    'Cinder Marshal',
    'Lower the portcullis to redirect the western lane.',
    'Flank the shield or break it with magnetic damage.',
    'Embers',
    3.65,
    1.12,
    [0, 1, 3, 8, 7, 10],
    ['Open gate', 'Lower gate'],
  ),
  region(
    'Verdant Ruins',
    'Small',
    3,
    1,
    'Thorn Regent',
    'Grow the root bridge to merge lanes or seal the shortcut.',
    'Burn the exposed roots before they heal.',
    'Petals',
    3.9,
    1.18,
    [0, 4, 6, 9, 15, 2],
    ['Seal roots', 'Grow roots'],
  ),
  region(
    'Brasswater Mill',
    'Medium',
    4,
    1,
    'Millbreaker',
    'Route water to cool artillery or electrify channels.',
    'Switch to the charged channel during a wheel spin.',
    'Rain',
    3.8,
    1.32,
    [0, 10, 3, 1, 18, 19],
    ['Cool artillery', 'Charge channel'],
  ),
  region(
    'Lantern Quarry',
    'Medium',
    4,
    2,
    'Quartz Maw',
    'Switch the carts between the west and east tracks.',
    'Turn the track lever during the beam tell to reflect it.',
    'Crystal dust',
    3.4,
    1.36,
    [0, 9, 17, 14, 16, 6],
    ['West track', 'East track'],
  ),
  region(
    'Frostveil Pass',
    'Medium',
    5,
    2,
    'Rime Matron',
    'Open the vents to melt temporary ice walls.',
    'Shatter ice anchors before attacking her guard.',
    'Snow',
    4.35,
    1.14,
    [0, 13, 7, 8, 1, 5],
    ['Close vents', 'Open vents'],
  ),
  region(
    'Ashen Foundry',
    'Large',
    5,
    2,
    'Molten Colossus',
    'Flood the furnace on the threatened side.',
    'Flood its side at half health to cool the shell.',
    'Cinders',
    4.7,
    1.53,
    [0, 12, 10, 17, 3, 14, 1],
    ['Flood west', 'Flood east'],
  ),
  region(
    'Galehook Isles',
    'Large',
    6,
    2,
    'Tempest Roc',
    'Rotate the causeways before the air assault.',
    'Fire a harpoon at the control point while it dives.',
    'Gusts',
    3.4,
    1.65,
    [7, 0, 12, 16, 15, 2, 18],
    ['West span', 'East span'],
  ),
  region(
    'Hollow Observatory',
    'Large',
    7,
    3,
    'Pale Astronomer',
    'Focus the lens to reveal concealed enemies.',
    'Activate the lens during alignment to interrupt it.',
    'Stardust',
    4.1,
    1.1,
    [16, 2, 11, 5, 4, 6, 18],
    ['Lens west', 'Lens east'],
  ),
  region(
    'Crown of Chains',
    'Massive',
    8,
    3,
    'Chain Sovereign',
    'Ride either lift to the skyways or swap both at the central winch.',
    'Sever marked tethers at their anchor points.',
    'Storm',
    4.45,
    1.47,
    [0, 8, 19, 17, 14, 18, 10, 2],
    ['Raise west lift', 'Raise east lift'],
  ),
  region(
    'Rift Nexus',
    'Massive',
    10,
    4,
    'Rift Architect',
    'Match portal destinations at both consoles.',
    'Match the portals and close their exposed anchors.',
    'Riftfall',
    4.3,
    1.3,
    [0, 11, 16, 9, 7, 5, 4, 12, 13, 19],
    ['Dawn', 'Dusk'],
  ),
];
/** Interior and outdoor battles in a region share a boss and rewards.
 * The parent map index stays stable in equipment and campaign records. */
export const indoorMaps = indoorSites.map((site, id) => ({
  ...maps[id],
  ...site,
  size: 'Small' as const,
  waves: 4,
}));
/**
 * Resolve the combat catalog for a validated map and mode. Indoor missions reuse regional IDs and
 * have a smaller set of valid maps.
 */
export function battlefield(map: number, mode: number) {
  return mode === indoorSiege ? indoorMaps[map] : maps[map];
}
function activity(name: string, description: string, duration: string, min = 1, max = 4, risk = false) {
  return { name, description, duration, min, max, risk };
}
/**
 * Activity descriptions and party sizes by chosen mode ID. Daily keeps its own ID even when it runs
 * another activity’s rules.
 */
export const modes = [
  activity('Campaign', 'Defend the Heartstones. Secure every pickup and earn a victory chest.', '15–25 min'),
  activity(
    'Survival',
    'Weapons only. Outrun the horde. Bank every five waves or extract.',
    'Endless',
    1,
    4,
    true,
  ),
  activity('Boss hunt', 'Challenge a regional boss and target signature equipment.', '5–15 min'),
  activity(
    'Expedition',
    'Vote on safe or dangerous routes across three regions. Extract between waves.',
    '20–40 min',
    1,
    4,
    true,
  ),
  activity('Raid', 'Strike three strongholds. Bank after each boss.', '30–60 min', 4, 8, true),
  activity('Daily challenge', 'Take on a rotating mission with two active modifiers.', 'Varies'),
  activity(
    'Endless Rift',
    'Endure increasingly dangerous sieges. Bank every five waves or extract.',
    'Endless',
    1,
    4,
    true,
  ),
  activity(
    'Headquarters',
    'Visit your floating fortress or practice in the training yard.',
    'Unlimited',
    1,
    8,
  ),
  activity(
    'Indoor siege',
    'Hold a compact stronghold for four waves and defeat its regional boss.',
    '5–8 min',
  ),
];
/** Difficulty tiers in increasing order. The final entry represents all numbered Rift levels. */
export const difficulties = [
  { name: 'Normal', description: 'Standard siege.' },
  { name: 'Hard', description: 'Elite enemies lead the charge.' },
  { name: 'Nightmare', description: 'Elites resist one element.' },
  { name: 'Inferno', description: 'Bosses unleash additional attacks.' },
  { name: 'Chaos', description: 'Wave conditions change between assaults.' },
  { name: 'Apocalypse', description: 'Face simultaneous bosses.' },
  { name: 'Rift', description: 'Unbounded scaling and higher-level loot.' },
];
/** Format a nonnegative difficulty index. Rift numbering starts at one after the last fixed tier. */
export function difficultyName(d: number) {
  return d >= 6 ? 'Rift ' + (d - 5) : difficulties[d].name;
}
/** Mission modifiers in the order used by saved run choices and the deterministic daily rotation. */
export const modifiers = [
  { name: 'Haste', description: 'Enemies move 25% faster.' },
  { name: 'Drought', description: 'Earn 30% less mana.' },
  { name: 'Volatile', description: 'Enemies explode after death.' },
  { name: 'Vanguard', description: 'More elites join the wave.' },
  { name: 'Hardcore', description: 'No in-wave respawns.' },
  { name: 'Twins', description: 'Two bosses arrive at once.' },
];
/** Headquarters services in the same order as residents, conversation targets and travel destinations. */
export const facilities = [
  { name: 'Great Hall', description: 'Party' },
  { name: 'Blacksmith', description: 'Crafting' },
  { name: 'Arcane Library', description: 'Builds' },
  { name: 'Rune Laboratory', description: 'Fusion' },
  { name: 'Training Grounds', description: 'Damage tests' },
  { name: 'Pet Sanctuary', description: 'Companions' },
  { name: 'Trophy Hall', description: 'Achievements' },
  { name: 'Armory', description: 'Gear displays' },
  { name: 'Portal Chamber', description: 'World map' },
  { name: 'Marketplace', description: 'Auction and shops' },
  { name: 'Vault', description: 'Shared inventory' },
  { name: 'Defense Workshop', description: 'Tower testing' },
];
/**
 * Resolve a UTC day number since the Unix epoch to a map, underlying activity and two distinct
 * modifiers. Pass the original day when replaying a run.
 */
export function daily(day = Math.floor(Date.now() / 86400000)) {
  const rand = random(day ^ 0x136b);
  const map = Math.floor(rand() * 10);
  const mode = [0, 2, 3][Math.floor(rand() * 3)];
  const mod = Math.floor(rand() * 6);
  return { map, mode, modifiers: [mod, (mod + 1 + Math.floor(rand() * 5)) % 6] };
}
/** Select the featured outdoor region deterministically from the UTC day number since the Unix epoch. */
export function featured(day = Math.floor(Date.now() / 86400000)) {
  return Math.floor(random(day ^ 0x7d36)() * 10);
}

/**
 * Check catalog sizes, unique names within each table, loadouts, resident dialogue and combat
 * references. Throws on the first invalid entry during startup.
 */
export function validateContent() {
  const tables = [
    classes,
    weapons,
    defenses,
    abilities,
    pets,
    enemies,
    maps,
    modes,
    facilities,
    npcs,
    elements,
    modifiers,
    indoorMaps,
  ];
  const counts = [6, 15, 24, 30, 15, 20, 10, 9, 12, 12, 5, 6, 4];
  for (const [index, table] of tables.entries()) {
    if (table.length !== counts[index] || new Set(table.map((x) => x.name)).size !== table.length)
      throw Error('Invalid catalog ' + index);
  }
  for (const c of classes) {
    if (c.weapons.length !== 2 || [...c.weapons, ...c.affinity].some((w) => !weapons[w]))
      throw Error('Invalid loadout for ' + c.name);
  }
  for (const npc of npcs) {
    if (
      !classes[npc.classId] ||
      !npc.greeting ||
      !npc.action ||
      npc.topics.some((t) => !t.question || !t.reply)
    )
      throw Error('Incomplete steward ' + npc.name);
  }
  for (const entry of [...weapons, ...defenses, ...abilities, ...pets]) {
    if (!elements[entry.element]) throw Error('Element mismatch for ' + entry.name);
  }
  for (const m of [...maps, ...indoorMaps])
    if (m.roster.some((k) => !enemies[k])) throw Error('Unknown enemy in ' + m.name);
  for (const d of defenses)
    if (d.cost < 1 || d.du < 1 || d.range <= 0 || d.interval <= 0) throw Error('Invalid defense ' + d.name);
}
