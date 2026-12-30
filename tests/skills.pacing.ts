/**
 * Estimates how long skill points take to earn from simulated solo Campaign wins on
 * Emberfall Keep. XP and combat time are measured. The pause between runs is an assumption.
 * Run with node --import tsx tests/skills.pacing.ts
 */
import { difficultyName } from '../packages/content';
import {
  masteryRequired,
  pointRules,
  skillCost,
  skillWeb,
  treeCost,
  xpRequired,
} from '../packages/progression';
import { HZ, initPhysics } from '../packages/sim';
import { fixture } from './progress.fixture';
import { config, driver, play } from './sim.fixture';

// The economy model budgets 40 seconds to travel and 20 for preparation.
const pause = 60;
const seeds = [
  [256, 85],
  [42, 50],
  [1789, 55],
];
const { h } = fixture();
const heroPaths = skillWeb(h)
  .rings.flat(2)
  .filter((n) => n.tree === 'class' || (n.tree === 'shared' && n.weapon === undefined))
  .filter((n) => !n.excludes?.length || n.id < n.excludes[0]);
const toMaximum = Array.from({ length: 99 }, (_, i) => xpRequired(i + 1)).reduce((a, b) => a + b, 0);
const perPoint = masteryRequired / pointRules.mastery;
const goals = {
  'level 100': toMaximum,
  'hero paths': toMaximum + (skillCost(heroPaths.map((n) => n.id)) - 125) * perPoint,
  'full tree': toMaximum + (treeCost(h.classId) - 125) * perPoint,
};
console.log(
  JSON.stringify({ heroPaths: skillCost(heroPaths.map((n) => n.id)), full: treeCost(h.classId), xp: goals }),
);

await initPhysics();
for (const difficulty of [0, 1, 2, 3, 4, 5]) {
  let xp = 0,
    seconds = 0,
    wins = 0;
  for (const [seed, level] of seeds) {
    const pilot = driver(0, 'hybrid', level);
    pilot.blueprint = [2, 0];
    pilot.guardCore = true;
    const run = play(config({ difficulty, seed }), [pilot], HZ * 1600);
    if (run.result.phase !== 'victory') continue;
    wins++;
    xp += run.rewards.reduce((sum, r) => sum + r.xp, 0);
    seconds += run.result.tick / HZ + pause;
  }
  if (!wins) continue;
  const rate = (xp / seconds) * 3600;
  const hours = Object.entries(goals).map(([name, need]) => [name, Math.round((need / rate) * 10) / 10]);
  console.log(
    JSON.stringify({
      rank: difficultyName(difficulty),
      wins: wins + '/' + seeds.length,
      xpPerRun: Math.round(xp / wins),
      xpPerHour: Math.round(rate),
      hours: Object.fromEntries(hours),
    }),
  );
}
