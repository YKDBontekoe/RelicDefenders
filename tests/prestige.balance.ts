/**
 * Compare solo Campaigns with and without permanent prestige attributes.
 * Run with node --import tsx tests/prestige.balance.ts [difficulty:level] [seeds] [attribute ids, such as 000] ...
 * The scripted Engineer has no gear, cores or skills. Without ids it plays the baseline.
 */
import { attributeStats } from '../packages/progression';
import { addStats } from '../packages/progression/catalog';
import { HZ, initPhysics, type Stats } from '../packages/sim';
import { basicHero, config, driver, play } from './sim.fixture';

const [tier = '4:25', count = '16', ...picks] = process.argv.slice(2);
const [difficulty, level] = tier.split(':').map(Number);
await initPhysics();
for (const ids of picks.length ? picks : ['']) {
  const stats: Stats = {};
  addStats(stats, ...attributeStats({ attributes: [...ids].map(Number) }));
  const results = Array.from({ length: Number(count) }, (_, seed) => {
    const hero = { ...basicHero(2, 'hero-0', level), stats };
    const pilot = { ...driver(0, 'hybrid', level), deck: [hero], blueprint: [2, 0], guardCore: true };
    return play(config({ difficulty, seed: 100 + seed }), [pilot], HZ * 2400).result;
  });
  const wins = results.filter((r) => r.phase === 'victory').length;
  const wave = results.reduce((sum, r) => sum + r.wave, 0) / results.length;
  console.log(
    JSON.stringify({ difficulty, level, attributes: ids, wins: wins + '/' + count, wave: +wave.toFixed(1) }),
  );
}
