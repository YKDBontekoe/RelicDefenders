/**
 * Compare every defense with and without its twists on a firing range: 24 foes walk one lane past a
 * single defense for 40 seconds. Run with node --import tsx tests/twists.range.ts [defense or *] [grade].
 * Damage and hold are relative to the ordinary defense. Hold is the time foes needed to pass.
 */
import { DefenseId, defenses, twistScale, twists } from '../packages/content';
import { point } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { Arena } from '../packages/sim/arena';
import { build, runDefenses } from '../packages/sim/defenses';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const [only = '*', grade = '1'] = process.argv.slice(2);
const seconds = 40;
/** Foes stay alive, so a stronger defense never runs out of targets. */
const sturdy = 1e7;
function walk(id: number, seed: number, twist?: number) {
  const fitted = twist === undefined ? undefined : { id: twist, grade: Number(grade) };
  const a = new Arena(config({ seed }));
  try {
    const hero = basicHero();
    hero.defenses[0] = { id, twist: fitted };
    const m = addPlayer(a, 'builder', 'Builder', [hero]);
    m.view.mana = 1e5;
    // The straight part of Emberfall's first road. Traps lie on it and everything else beside it.
    const { trap, block, range: reach } = defenses[id];
    const side = trap || block || reach < 6 ? 14 : 11.6;
    Object.assign(m.view, point(-25, 11));
    const spots = [point(-26, side), ...(id === DefenseId.VolatileMine ? [point(-22, side)] : [])];
    for (const [i, at] of spots.entries()) {
      const place = { type: 'place', requestId: 'p' + i, ...at, yaw: -Math.PI / 2 } as const;
      const error = build(a, m, { ...place, slot: 0 });
      if (!error) continue;
      // This road has no ceiling, so mount those defenses on the ground.
      const stand = build(a, m, { ...place, slot: 1 });
      if (stand) throw Error(error + ' ' + stand);
      const t = a.structures.at(-1)!;
      Object.assign(t.view, {
        kind: id,
        range: reach * twistScale(fitted, 'reach'),
        element: defenses[id].element,
        arc: 360,
      });
      t.twist = fitted;
    }
    Object.assign(m.view, point(3, -9));
    a.world.phase = 'combat';
    a.world.tick = 10;
    for (const t of a.structures) t.view.hp = t.view.maxHp = sturdy;
    let held = 0;
    for (let tick = 0; tick < seconds * 30; tick++) {
      a.world.tick++;
      if (tick % 15 === 0 && tick < 360) {
        const e = spawn(a, 0, 0, -1, false, point(-35 + (tick % 45) / 60, 2));
        e.view.hp = e.view.maxHp = sturdy;
      }
      runDefenses(a);
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      projectiles(a);
      runEnemies(a);
      for (const e of a.foes)
        if (e.view.x > -15) e.view.hp = 0;
        else held++;
      a.sweep();
    }
    return { damage: a.structures.reduce((sum, t) => sum + t.view.damage, 0), held };
  } finally {
    a.dispose();
  }
}
function average(id: number, twist?: number) {
  const runs = [3, 11, 42, 77].map((seed) => walk(id, seed, twist));
  return {
    damage: runs.reduce((sum, r) => sum + r.damage, 0) / runs.length,
    held: runs.reduce((sum, r) => sum + r.held, 0) / runs.length,
  };
}
for (const [id, spec] of defenses.entries()) {
  if (only !== '*' && !only.split(',').map(Number).includes(id)) continue;
  const base = average(id);
  console.log(spec.name + '\tdamage ' + Math.round(base.damage) + '\thold ' + Math.round(base.held));
  for (const twist of twists.filter((t) => t.defense === id)) {
    const run = average(id, twist.id);
    console.log(
      '  ' +
        twist.name.padEnd(18) +
        '\tdamage ×' +
        (run.damage / Math.max(1, base.damage)).toFixed(2) +
        '\thold ×' +
        (run.held / Math.max(1, base.held)).toFixed(2),
    );
  }
}
