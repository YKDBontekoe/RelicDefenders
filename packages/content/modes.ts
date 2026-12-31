import { ModeId, type CatalogTable } from './ids';

interface Activity {
  name: string;
  description: string;
  duration: string;
  min: number;
  max: number;
  risk: boolean;
  rules: typeof standard;
}

// Duration and dispatch lead are seconds. Pace is enemies per second before party scaling.
// A null wave limit inherits the map. Zero has no final wave.
const standard = {
  waves: null as number | null,
  bossEvery: 0,
  /** Let every third wave come as one great crowd. */
  hordes: true,
  /** A journey picks every stop on a branching map. Automatic only changes region after a boss. */
  route: 'none' as 'none' | 'journey' | 'automatic',
  anchors: (players: number): number => (players > 1 ? 2 : 1),
  checkpointEvery: 5,
  /** Offer each defender a boon after every nth wave. Zero disables the draft. */
  boonEvery: 0,
  /** Bring a different region's boss each time instead of repeating the local one. */
  rotateBosses: false,
  endless: false,
  weaponsOnly: false,
  coreHp: 1200,
  bossHp: 4050,
  secretHp: 2350,
  du: (map: number) => 42 + 7 * map,
  duration(wave: number, waves: number) {
    const [base, extra] = waves === 5 ? [98, 10] : waves === 7 ? [78, 3] : waves === 10 ? [57, 2] : [35, 1.6];
    return base + wave * extra;
  },
  pace: (wave: number, map: number) => 0.41 + Math.min(wave, 23) * 0.047 + map * 0.013,
  dispatchLead: 0,
  bossArrival: 0.74,
};
const endless = {
  ...standard,
  endless: true,
  waves: 0,
  bossEvery: 5,
  duration: (wave: number) => Math.min(96, 44 + wave * 3),
  pace: (wave: number) => 0.5 + Math.min(wave, 23) * 0.052,
};

const activities: CatalogTable<typeof ModeId, Activity> = {
  [ModeId.Campaign]: {
    name: 'Campaign',
    description: 'Defend the Heartstones. Secure every pickup and earn a victory chest.',
    duration: '15–25 min',
    min: 1,
    max: 4,
    risk: false,
    rules: { ...standard },
  },
  [ModeId.Survival]: {
    name: 'Survival',
    description: 'Weapons only. Outrun the horde. Bank every five waves or extract.',
    duration: 'Endless',
    min: 1,
    max: 4,
    risk: true,
    rules: { ...endless, du: () => 0, coreHp: 0, weaponsOnly: true },
  },
  [ModeId.BossHunt]: {
    name: 'Boss hunt',
    description: 'Challenge a regional boss and target signature equipment.',
    duration: '5–15 min',
    min: 1,
    max: 4,
    risk: false,
    rules: {
      ...standard,
      waves: 3,
      hordes: false,
      coreHp: 1750,
      bossHp: 9300,
      secretHp: 9300,
      duration: (wave) => [72, 86, 139][wave - 1],
      pace: () => 0.43,
      bossArrival: 0.43,
    },
  },
  [ModeId.Expedition]: {
    name: 'Expedition',
    description: 'Choose every stop on a branching route across three regions. Extract between waves.',
    duration: '20–40 min',
    min: 1,
    max: 4,
    risk: true,
    rules: {
      ...standard,
      waves: 9,
      bossEvery: 3,
      boonEvery: 3,
      route: 'journey',
      duration: (wave) => 109 + wave * 3,
    },
  },
  [ModeId.Raid]: {
    name: 'Raid',
    description: 'Strike three strongholds. Bank after each boss.',
    duration: '30–60 min',
    min: 4,
    max: 8,
    risk: true,
    rules: {
      ...standard,
      waves: 15,
      bossEvery: 5,
      route: 'automatic',
      anchors: () => 3,
      coreHp: 2900,
      bossHp: 11500,
      secretHp: 11500,
      du: (map) => standard.du(map) + 54,
      duration: (wave) => 112 + wave * 2,
      pace: () => 0.74,
      dispatchLead: 13,
    },
  },
  [ModeId.DailyChallenge]: {
    name: 'Daily challenge',
    description: 'Take on a rotating mission with two active modifiers.',
    duration: 'Varies',
    min: 1,
    max: 4,
    risk: false,
    rules: { ...standard },
  },
  [ModeId.EndlessRift]: {
    name: 'Endless Rift',
    description:
      'Endure increasingly dangerous sieges. Draft a boon after every boss. Bank every five waves or extract.',
    duration: 'Endless',
    min: 1,
    max: 4,
    risk: true,
    rules: { ...endless, boonEvery: 5, rotateBosses: true },
  },
  [ModeId.Headquarters]: {
    name: 'Headquarters',
    description: 'Visit your floating fortress or practice in the training yard.',
    duration: 'Unlimited',
    min: 1,
    max: 8,
    risk: false,
    rules: { ...standard, hordes: false, waves: 0, du: () => 480 },
  },
  [ModeId.Frontier]: {
    name: 'Open World',
    description: 'Explore the frontier, establish your own castle and choose when to risk it in a siege.',
    duration: 'Persistent',
    min: 1,
    max: 8,
    risk: true,
    rules: { ...endless, hordes: false, rotateBosses: true, du: () => 0 },
  },
  [ModeId.IndoorSiege]: {
    name: 'Indoor siege',
    description: 'Hold a compact stronghold for four waves and defeat its regional boss.',
    duration: '5–8 min',
    min: 1,
    max: 4,
    risk: false,
    rules: {
      ...standard,
      hordes: false,
      duration: (wave) => 48 + wave * 9,
      pace: (wave) => 0.53 + wave * 0.084,
    },
  },
};
/**
 * Activity descriptions and party sizes by chosen mode ID. Daily keeps its own ID even when it runs
 * another activity’s rules.
 */
export const modes = Object.values(activities);
/** Difficulty tiers in increasing order. The final entry represents all numbered Rift levels. */
export const difficulties = [
  { name: 'Normal', heartstonePercent: 100, description: 'Standard siege.' },
  { name: 'Hard', heartstonePercent: 90, description: 'Elite enemies lead the charge.' },
  { name: 'Nightmare', heartstonePercent: 80, description: 'Elites resist one element.' },
  { name: 'Inferno', heartstonePercent: 70, description: 'Bosses unleash additional attacks.' },
  { name: 'Chaos', heartstonePercent: 60, description: 'Wave conditions change between assaults.' },
  { name: 'Apocalypse', heartstonePercent: 50, description: 'Face simultaneous bosses.' },
  { name: 'Rift', heartstonePercent: 45, description: 'Unbounded scaling and higher-level loot.' },
];
/** Starting health per Heartstone for the resolved activity and current region.
 * The last tier is a floor. Numbered Rifts already scale enemy attacks.
 * Survival has no objectives and headquarters keeps its training balance. */
export function heartstoneHp(mode: number, map: number, difficulty: number) {
  const { rules } = modes[mode];
  if (rules.weaponsOnly) return 0;
  const tier = mode === ModeId.Headquarters ? 0 : Math.min(difficulty, difficulties.length - 1);
  return Math.round(((rules.coreHp + map * 70) * difficulties[tier].heartstonePercent) / 100);
}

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

/** Seat limit for the chosen mode. Admission and travel check the same catalog row. */
export const roomLimit = (mode: number) => modes[mode]?.max ?? 4;
