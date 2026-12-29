/**
 * Deterministic solo Engineer comparison on Emberfall Keep. Run this same
 * file against both revisions. The default uses unmodified level-scaled
 * builds. --geared equips seeded rolls and also tries unattended defenses.
 */
import assert from 'node:assert/strict';
import { classes, ClassId, difficultyName } from '../packages/content';
import { receive, rollItem, setEquipment, slots, toLoadout } from '../packages/progression';
import { HZ, initPhysics } from '../packages/sim';
import { revision } from '../scripts/revision';
import { fixture, source } from './progress.fixture';
import { config, driver, play, type Driver } from './sim.fixture';

const fixtures = [
  { seed: 256, level: 85, tier: 4 },
  { seed: 42, level: 50, tier: 3 },
  { seed: 1789, level: 55, tier: 4 },
];
type Profile = (typeof fixtures)[number];
type Style = 'build' | 'hybrid' | 'unattended' | 'idle';

function equipped({ seed, level, tier }: Profile) {
  const { p, h, ctx } = fixture(ClassId.Engineer);
  h.level = level;
  const { rand } = source(seed);
  for (const [slot] of slots.entries()) {
    const item = rollItem(ctx.uuid(), rand, slot, classes[h.classId].weapons[slot] ?? 0, tier, level, 0);
    receive(p, item);
    setEquipment(p, h, slot, item.id);
  }
  return toLoadout(p);
}

function trial(profile: Profile, style: Style, difficulty: number, gear: boolean) {
  const { seed, level, tier } = profile;
  const pilot: Driver = driver(0, style === 'unattended' ? 'build' : style, level);
  pilot.blueprint = [2, 0];
  pilot.guardCore = true;
  if (gear) pilot.deck = equipped(profile);
  const counts: number[] = [];
  let first = 0;
  const run = play(config({ difficulty, seed }), [pilot], HZ * 1600, (s) => {
    if (style === 'unattended') pilot.style = 'idle';
    const heart = s.objectives[0];
    if (!first && heart.hp < heart.maxHp) first = s.tick;
    counts[s.wave - 1] ??= s.forecast.reduce((a, b) => a + b, 0);
  });
  const s = run.result;
  assert.ok(s.phase === 'victory' || s.phase === 'defeat', run.trace.join(' / '));
  const sum = (field: 'xp' | 'gold' | 'essence') => run.rewards.reduce((total, r) => total + r[field], 0);
  return {
    seed,
    level,
    tier: gear ? tier : undefined,
    style,
    difficulty,
    rank: difficultyName(difficulty),
    hp: s.objectives[0].maxHp,
    hpLeft: s.objectives[0].hp,
    phase: s.phase,
    wave: s.wave,
    first,
    ticks: s.tick,
    peak: run.peak,
    counts,
    kills: s.reports[pilot.id].kills,
    xp: sum('xp'),
    gold: sum('gold'),
    essence: sum('essence'),
  };
}

await initPhysics();
const gear = process.argv.includes('--geared');
const ranks = [0, 1, 2, 3, 4, 5, 6];
console.log(JSON.stringify({ revision: revision(), node: process.version, gear }));
for (const profile of fixtures) {
  for (const style of ['build', 'hybrid'] as const) {
    for (const d of gear ? [4, 5, 6, 8] : ranks) console.log(JSON.stringify(trial(profile, style, d, gear)));
  }
  if (gear) for (const d of ranks) console.log(JSON.stringify(trial(profile, 'unattended', d, true)));
}
if (!gear)
  for (const d of ranks)
    console.log(JSON.stringify(trial({ seed: 256, level: 1, tier: 0 }, 'idle', d, false)));
