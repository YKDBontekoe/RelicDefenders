/**
 * Play the Emberfall Campaign with a scripted Engineer to measure horde waves.
 * Run with node --import tsx tests/hordes.balance.ts [difficulty:level,...] [seeds] [mode] [map] [class].
 * Heroes have scaled levels, no gear and no cores. Peaks list the most enemies alive in each wave.
 */
import { initPhysics, HZ } from '../packages/sim';
import { basicHero, config, driver, play } from './sim.fixture';

const [tiers = '0:1,1:20,2:40,3:55,4:70,5:85', count = '8', mode = '0', map = '0', hero = '2'] =
  process.argv.slice(2);
await initPhysics();
for (const tier of tiers.split(',')) {
  const [difficulty, level] = tier.split(':').map(Number);
  const runs = Array.from({ length: Number(count) }, (_, seed) => {
    const peaks: number[] = [];
    const health: number[] = [];
    const starts: number[] = [];
    const endless = [1, 6].includes(Number(mode));
    const run = play(
      config({ difficulty, seed: 100 + seed, mode: Number(mode), map: Number(map) }),
      [
        {
          ...driver(0, mode === '1' ? 'gun' : 'hybrid', level),
          deck: [basicHero(Number(hero), 'hero-0', level)],
          blueprint: [2, 0],
          guardCore: true,
          extractAt: endless ? 7 : mode === '3' ? 9 : undefined,
        },
      ],
      HZ * 2400,
      (s) => {
        const i = s.wave - 1;
        starts[i] ??= s.tick;
        peaks[i] = Math.max(peaks[i] ?? 0, s.enemies.length);
        if (s.objectives.length)
          health[i] = Math.round(100 * Math.min(...s.objectives.map((o) => o.hp / o.maxHp)));
      },
    );
    const { result, rewards, ms } = run;
    const xp = rewards.reduce((sum, r) => sum + r.xp, 0);
    const loot = rewards.reduce((sum, r) => sum + r.loot.length, 0);
    const seconds = starts.map((t, i) => Math.round(((starts[i + 1] ?? result.tick) - t) / HZ));
    return { won: result.phase === 'victory', wave: result.wave, peaks, health, seconds, xp, loot, ms };
  });
  const mean = (read: (run: (typeof runs)[number]) => number) =>
    Math.round(runs.reduce((sum, run) => sum + read(run), 0) / runs.length);
  const waves = Math.max(...runs.map((r) => r.wave));
  const perWave = (key: 'peaks' | 'health' | 'seconds') =>
    Array.from({ length: waves }, (_, i) => {
      const values = runs.map((r) => r[key][i]).filter((n) => n !== undefined);
      return Math.round(values.reduce((sum, n) => sum + n, 0) / Math.max(1, values.length));
    });
  console.log(
    JSON.stringify({
      difficulty,
      level,
      wins: runs.filter((r) => r.won).length + '/' + runs.length,
      lost: runs
        .filter((r) => !r.won)
        .map((r) => r.wave)
        .join(','),
      peaks: perWave('peaks'),
      heartstone: perWave('health'),
      seconds: perWave('seconds'),
      xp: mean((r) => r.xp),
      loot: mean((r) => r.loot),
      ms: mean((r) => r.ms),
    }),
  );
}
