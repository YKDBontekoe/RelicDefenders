/**
 * Compare every defense with and without its twists in scripted Apocalypse battles.
 * Run with node --import tsx tests/twists.balance.ts [defense or *] [seeds] [grade] [stat percent].
 * Grade 6 stands for a perfect Nova core with its best drawback, strength and health bonuses.
 * The builder alternates the tested defense with Bolt turrets. The script carries no gear, so the
 * last argument can add tower damage and health to stand in for it.
 */
import { DefenseId, defenses, twists } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { config, driver, play } from './sim.fixture';

await initPhysics();
const [only = '*', seeds = '8', grade = '1', gear = '0'] = process.argv.slice(2);
function fitted(id: number) {
  if (Number(grade) < 6) return { twist: { id, grade: Number(grade) } };
  const stats = { towerDamage: Number(gear), towerHealth: Number(gear) + 25 };
  return { twist: { id, grade: 5, steady: 40, potent: 20, perfect: true as const }, stats };
}
function battle(id: number, seed: number, twist?: number) {
  const pilot = { ...driver(0, 'hybrid', 85), blueprint: [0, 1], guardCore: true };
  const [hero] = pilot.deck;
  hero.stats = { towerDamage: Number(gear), towerHealth: Number(gear) };
  hero.defenses = [
    { id, ...(twist !== undefined && fitted(twist)) },
    { id: id === DefenseId.BoltTurret ? DefenseId.Mortar : DefenseId.BoltTurret },
    // A deck needs four tools. The blueprint never places these.
    { id: DefenseId.IronWall },
    { id: DefenseId.Snare },
  ];
  const { result } = play(config({ difficulty: 5, seed }), [pilot]);
  const report = result.reports['player-0'];
  const row = report.deployments?.find((d) => d.kind === id);
  return {
    won: result.phase === 'victory' ? 1 : 0,
    wave: result.wave,
    damage: row?.damage ?? 0,
    service: (row?.repairs ?? 0) + (row?.healing ?? 0),
    control: row?.control ?? 0,
  };
}
for (const [id, spec] of defenses.entries()) {
  if (only !== '*' && !only.split(',').map(Number).includes(id)) continue;
  for (const twist of [undefined, ...twists.filter((t) => t.defense === id)]) {
    const runs = Array.from({ length: Number(seeds) }, (_, i) => battle(id, i + 1, twist?.id));
    const mean = (read: (r: (typeof runs)[number]) => number) =>
      runs.reduce((sum, r) => sum + read(r), 0) / runs.length;
    console.log(
      [
        spec.name,
        twist?.name ?? '-',
        'won ' + runs.filter((r) => r.won).length + '/' + runs.length,
        'wave ' + mean((r) => r.wave).toFixed(1),
        'damage ' + Math.round(mean((r) => r.damage)),
        'service ' + Math.round(mean((r) => r.service)),
        'control ' + Math.round(mean((r) => r.control)),
      ].join('\t'),
    );
  }
}
