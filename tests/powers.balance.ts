/**
 * Compare solo Campaigns with and without the powers of boss equipment.
 * Run with node --import tsx tests/powers.balance.ts [difficulty:level] [seeds] [boss IDs, such as 1,6] ...
 * Each list joined by + plays one hero who carries those powers and none of the usual stats. Without IDs it
 * plays every power alone, and `none` plays only the plain hero. A relic goes on the defense the script builds first. The script never
 * blocks, dodges or jumps twice, so `brave` in the fourth place adds those to both sides.
 */
import { BossId, powers, WeaponId } from '../packages/content';
import { HZ, initPhysics } from '../packages/sim';
import { basicHero, config, driver, play } from './sim.fixture';

const [tier = '4:25', count = '16', picks = '*', script = ''] = process.argv.slice(2);
const [difficulty, level] = tier.split(':').map(Number);
await initPhysics();
type PowerId = keyof typeof powers;
const arms: Record<number, number> = {
  [BossId.CinderMarshal]: WeaponId.SwordAndShield,
  [BossId.QuartzMaw]: WeaponId.SniperRifle,
  [BossId.MoltenColossus]: WeaponId.Hammer,
  [BossId.ChainSovereign]: WeaponId.Scythe,
};
function battle(seed: number, ids: number[], weapon?: number) {
  const hero = basicHero(2, 'hero-0', level);
  const of = (source: string) => ids.filter((id) => powers[id as PowerId].source === source);
  const [held] = of('weapon');
  const [relic] = of('defense');
  if (weapon !== undefined) hero.weapons = [{ id: weapon, power: held }, hero.weapons[1]];
  hero.defenses = hero.defenses.map((t, slot) => (slot === 2 ? { ...t, power: relic } : t));
  const worn = of('worn');
  if (worn.length) hero.powers = worn;
  const pilot = {
    ...driver(0, 'hybrid', level),
    deck: [hero],
    blueprint: [2, 0],
    guardCore: true,
    brave: script === 'brave',
  };
  const seen = new Set<number>();
  const trial = play(config({ difficulty, seed: 100 + seed }), [pilot], HZ * 2400, (s) => {
    for (const f of s.effects) if (f.power !== undefined) seen.add(f.id);
  });
  return { ...trial, shown: seen.size };
}
function report(label: string, ids: number[], weapon?: number) {
  const runs = Array.from({ length: Number(count) }, (_, seed) => battle(seed, ids, weapon));
  const mean = (read: (r: (typeof runs)[number]) => number) =>
    runs.reduce((sum, r) => sum + read(r), 0) / runs.length;
  const wins = runs.filter((r) => r.result.phase === 'victory').length;
  const perTick = mean((r) => r.ms / r.result.tick);
  console.log(
    [
      label,
      `won ${wins}/${count}`,
      'wave ' + mean((r) => r.result.wave).toFixed(1),
      'effects per minute ' + mean((r) => r.shown / (r.result.tick / HZ / 60)).toFixed(1),
      'ms per step ' + perTick.toFixed(2),
    ].join('\t'),
  );
}
const sets =
  picks === 'none'
    ? []
    : picks === '*'
      ? Object.values(BossId).map((id) => [id])
      : picks.split('+').map((s) => s.split(',').map(Number));
if (picks === '*' || picks === 'none') report('none', []);
for (const ids of sets) {
  const weapon = arms[ids.find((id) => arms[id] !== undefined) ?? -1];
  const label = ids.map((id) => powers[id as PowerId].name).join(', ');
  if (weapon !== undefined) report('same weapon, no power', [], weapon);
  report(label, ids, weapon);
}
