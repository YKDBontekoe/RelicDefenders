/** Damage of each weapon over one minute with and without its mastery move. Run with node --import tsx. */
import { techniques, weapons } from '../packages/content';
import { point } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { enqueue, readInput } from '../packages/sim/input';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const seconds = 60;

/** Foes and hero return to their places between ticks, so only the damage of the move is compared. */
function minute(weapon: number, rank: 0 | 1 | 2, foes: number) {
  const a = new Arena(config({ seed: 7 }));
  const hero = basicHero();
  hero.weapons[0] = { id: weapon, ...(rank && { technique: rank }) };
  const m = addPlayer(a, 'p', 'P', [hero]);
  a.world.phase = 'combat';
  const w = weapons[weapon];
  const start = point(2, -8.6);
  const near = w.melee ? 2.2 : 8;
  const spots = [0, 1, -1, 2, -2]
    .slice(0, foes)
    .map((x) => point(2 + x * 1.1, start.z + near + Math.abs(x) * 0.5));
  const targets = spots.map((p) => spawn(a, 1, 0, -1, false, p));
  for (const e of targets) e.view.hp = e.view.maxHp = 1e7;
  Object.assign(m.view, start, { yaw: 0, pitch: 0 });
  const { charge = 0 } = techniques[weapon];
  let held = 0;
  for (let seq = 1; seq <= seconds * 30; seq++) {
    a.world.tick++;
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    const h = m.view.deck[0];
    // Use the move whenever it is ready, and its second press a moment later.
    const want = !!rank && ((!h.rest![0] && held <= charge) || (!!h.again && seq % 20 === 0));
    held = want ? held + 1 : 0;
    enqueue(a, 'p', { seq, x: 0, z: 0, yaw: 0, pitch: 0, fire: true, technique: want });
    readInput(a, m);
    projectiles(a);
    a.sweep();
    h.resource = 100;
    if (!h.rest?.[0] || h.rest[0] % 60 === 0) Object.assign(m.view, start, { vx: 0, vy: 0, vz: 0 });
    for (const [i, e] of targets.entries()) if (!e.rooted) Object.assign(e.view, spots[i]);
  }
  const total = targets.reduce((sum, e) => sum + e.view.maxHp - e.view.hp, 0);
  a.dispose();
  return total;
}
const gain = (weapon: number, rank: 1 | 2, foes: number) =>
  Math.round((minute(weapon, rank, foes) / minute(weapon, 0, foes) - 1) * 100) + '%';
console.log(
  '| Weapon | One target, learned | One target, mastered | Five targets, learned | Five targets, mastered |',
);
console.log('| --- | --- | --- | --- | --- |');
for (const [id, w] of weapons.entries())
  console.log(`| ${[w.name, gain(id, 1, 1), gain(id, 2, 1), gain(id, 1, 5), gain(id, 2, 5)].join(' | ')} |`);
