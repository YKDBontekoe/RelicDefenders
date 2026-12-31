/**
 * Play scripted Expeditions and report how often they succeed. Run with
 * node --import tsx tests/expedition.balance.ts [difficulty] [seeds] [level] [party size] [plan].
 * The plan is safe, bold or none. None never picks a stop, a boon, a ware or an event option.
 */
import { DefenseId, ModeId } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { config, driver, play } from './sim.fixture';

await initPhysics();
const [difficulty = '0', seeds = '8', level = '30', size = '1', plan = 'safe'] = process.argv.slice(2);
const waves: number[] = [];
let won = 0,
  minutes = 0,
  heart = 0,
  xp = 0,
  gold = 0,
  items = 0,
  boons = 0;
for (let seed = 1; seed <= Number(seeds); seed++) {
  const party = Array.from({ length: Number(size) }, (_, i) => {
    const pilot = {
      ...driver(i, 'hybrid', Number(level)),
      blueprint: [0, 1],
      guardCore: true,
      risk: plan === 'bold',
      noBoons: plan === 'none',
      noStops: plan === 'none',
    };
    pilot.deck[0].defenses = [
      { id: DefenseId.Mortar },
      { id: DefenseId.BoltTurret },
      { id: DefenseId.IronWall },
      { id: DefenseId.Snare },
    ];
    return pilot;
  });
  const setup = config({
    mode: ModeId.Expedition,
    difficulty: Number(difficulty),
    seed,
    runId: 'trip-' + seed,
  });
  const { result, rewards, pockets } = play(setup, party, 30 * 3600);
  won += Number(result.phase === 'victory');
  waves.push(result.wave);
  minutes += result.tick / 1800;
  heart += Math.min(...result.objectives.map((o) => o.hp / o.maxHp));
  const mine = rewards.filter((r) => r.playerId === 'player-0');
  xp += mine.reduce((sum, r) => sum + r.xp, 0);
  gold += mine.reduce((sum, r) => sum + r.gold, 0);
  items += mine.reduce((sum, r) => sum + r.loot.length, 0);
  boons += pockets[0].boons?.length ?? 0;
}
const mean = (total: number) => Math.round(total / Number(seeds));
console.log(
  ['difficulty ' + difficulty, 'level ' + level, 'party ' + size, plan].join(', '),
  '\twon ' + won + '/' + seeds,
  '\tlast wave ' + waves.join(' '),
  '\tstone ' + mean(100 * heart) + '%',
  '\tminutes ' + (minutes / Number(seeds)).toFixed(1),
  '\txp ' + mean(xp),
  '\tgold ' + mean(gold),
  '\titems ' + mean(items),
  '\tboons ' + (boons / Number(seeds)).toFixed(1),
);
