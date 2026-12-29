/**
 * Activity descriptions and party sizes by chosen mode ID. Daily keeps its own ID even when it runs
 * another activity’s rules.
 */
export const modes = [
  {
    name: 'Campaign',
    description: 'Defend the Heartstones. Secure every pickup and earn a victory chest.',
    duration: '15–25 min',
    min: 1,
    max: 4,
    risk: false,
  },
  {
    name: 'Survival',
    description: 'Weapons only. Outrun the horde. Bank every five waves or extract.',
    duration: 'Endless',
    min: 1,
    max: 4,
    risk: true,
  },
  {
    name: 'Boss hunt',
    description: 'Challenge a regional boss and target signature equipment.',
    duration: '5–15 min',
    min: 1,
    max: 4,
    risk: false,
  },
  {
    name: 'Expedition',
    description: 'Vote on safe or dangerous routes across three regions. Extract between waves.',
    duration: '20–40 min',
    min: 1,
    max: 4,
    risk: true,
  },
  {
    name: 'Raid',
    description: 'Strike three strongholds. Bank after each boss.',
    duration: '30–60 min',
    min: 4,
    max: 8,
    risk: true,
  },
  {
    name: 'Daily challenge',
    description: 'Take on a rotating mission with two active modifiers.',
    duration: 'Varies',
    min: 1,
    max: 4,
    risk: false,
  },
  {
    name: 'Endless Rift',
    description: 'Endure increasingly dangerous sieges. Bank every five waves or extract.',
    duration: 'Endless',
    min: 1,
    max: 4,
    risk: true,
  },
  {
    name: 'Headquarters',
    description: 'Visit your floating fortress or practice in the training yard.',
    duration: 'Unlimited',
    min: 1,
    max: 8,
    risk: false,
  },
  {
    name: 'Indoor siege',
    description: 'Hold a compact stronghold for four waves and defeat its regional boss.',
    duration: '5–8 min',
    min: 1,
    max: 4,
    risk: false,
  },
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

/** Seat limit for the chosen mode. Admission and travel check the same catalog row. */
export const roomLimit = (mode: number) => modes[mode]?.max ?? 4;
