/**
 * Play scripted missions with a builder who charges defense cores, and compare them with a builder
 * who ignores them. Run with
 * node --import tsx tests/cores.balance.ts [difficulty] [seeds] [mode] [level] [greed list].
 */
import { DefenseId, coreGrades } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { config, driver, play } from './sim.fixture';

await initPhysics();
const [difficulty = '0', seeds = '8', mode = '0', level = '1', list = '0,1,3,5'] = process.argv.slice(2);
for (const greed of list.split(',').map(Number)) {
  const sealed = [0, 0, 0, 0, 0];
  const charges: number[][] = [];
  const lowest: number[] = [];
  let won = 0,
    waves = 0,
    broken = 0;
  for (let seed = 1; seed <= Number(seeds); seed++) {
    const pilot = { ...driver(0, 'hybrid', Number(level)), blueprint: [0, 1], guardCore: true, greed };
    pilot.deck[0].defenses = [
      { id: DefenseId.Mortar },
      { id: DefenseId.BoltTurret },
      { id: DefenseId.IronWall },
      { id: DefenseId.Snare },
    ];
    const setup = config({ difficulty: Number(difficulty), seed, mode: Number(mode), runId: 'core-' + seed });
    const trail: number[] = [];
    const { result, rewards } = play(setup, [pilot], 30 * 2200, (s) => {
      const tower = s.towers.find((t) => t.core !== undefined);
      if (!tower) return;
      trail[s.wave] = tower.core!;
      lowest[seed] = Math.min(lowest[seed] ?? 1, tower.hp / tower.maxHp);
    });
    charges.push(trail);
    won += Number(result.phase === 'victory');
    waves += result.wave;
    for (const r of rewards) {
      for (const core of r.cores ?? []) sealed[core.grade - 1]++;
      broken += r.shattered?.length ?? 0;
    }
  }
  console.log(
    ['difficulty ' + difficulty, greed ? 'seals at ' + coreGrades[greed - 1] : 'ignores cores'].join('\t'),
    '\twon ' + won + '/' + seeds,
    '\twave ' + (waves / Number(seeds)).toFixed(1),
    '\tsealed ' + sealed.join('/'),
    '\tshattered ' + broken,
    '\tlowest health ' + lowest.map((n) => Math.round(100 * n) + '%').join(' '),
  );
  if (greed === 5) console.log(charges.map((c) => Array.from(c, (n) => n ?? '-').join(' ')).join(' | '));
}
