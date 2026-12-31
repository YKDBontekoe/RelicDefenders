/**
 * Stand three copies of a defense and two Bolt turrets on one lane and send the same Apocalypse troops
 * at them, with and without each twist. Use it for defenses that the scripted battles never win with.
 * Run with node --import tsx tests/twists.field.ts [defense or *] [seeds] [grade] [health multiplier].
 */
import { DefenseId, defenses, twists, uniques } from '../packages/content';
import { rank } from '../packages/content/assault';
import { initPhysics } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { Arena, at } from '../packages/sim/arena';
import { build, runDefenses } from '../packages/sim/defenses';
import { ageEnemy } from '../packages/sim/damage';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const [only = '*', seeds = '4', grade = '5', toughness = '10'] = process.argv.slice(2);
const troops = 120;
const mounted: ReadonlySet<number> = new Set([DefenseId.CeilingVolley]);

function field(kind: number, seed: number, id?: number) {
  const a = new Arena(config({ runId: 'field-' + seed, seed, difficulty: 5 }));
  try {
    const twist = id === undefined ? undefined : { id, grade: Number(grade) };
    const hero = basicHero(2);
    hero.defenses = [
      { id: kind, ...(twist && { twist }) },
      { id: DefenseId.BoltTurret },
      ...hero.defenses.slice(2),
    ];
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    // The first lane of Emberfall runs level along x here.
    const on = (far: number, side: number) => ({ x: -33 + far, y: 0, z: 14 + side });
    let placed = 0;
    for (const [slot, far] of [
      [0, 3],
      [0, 7],
      [0, 11],
      [1, 5],
      [1, 9],
    ])
      for (const side of slot ? [3, -3, 4, -4] : [0, 1, -1, 2, -2, 3, -3]) {
        const site = on(far, side);
        Object.assign(m.view, at(on(far, side + 1.4)), { mana: 9999, du: 999 });
        const yaw = -Math.PI / 2;
        if (build(a, m, { type: 'place', requestId: 'f' + far, slot, ...site, yaw })) continue;
        placed++;
        break;
      }
    for (const t of a.structures) {
      t.view.tier = 3;
      t.view.hp = t.view.maxHp *= 2;
    }
    Object.assign(m.view, at(a.scene.objectives[0]));
    a.world.phase = 'combat';
    const base = rank(5);
    const strength = { ...base, health: base.health * Number(toughness) };
    const foes = [];
    let t = 0;
    let leaks = 0;
    for (; t < 30 * 90; t++) {
      a.world.tick++;
      if (t % 9 === 0 && foes.length < troops)
        foes.push(spawn(a, 0, 0, -1, foes.length % 8 === 7, undefined, false, false, strength));
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      runDefenses(a);
      projectiles(a);
      runEnemies(a);
      for (const e of a.foes) ageEnemy(a, e);
      for (const e of foes)
        if (e.view.hp > 0 && a.scene.objectives.some((o) => Math.hypot(o.x - e.view.x, o.z - e.view.z) < 6)) {
          e.view.hp = 0;
          leaks++;
        }
      a.sweep();
      if (foes.length >= troops && !a.foes.length) break;
    }
    const total = a.structures.reduce((sum, s) => sum + s.view.damage, 0);
    return { placed, leaks, total, standing: a.structures.filter((s) => s.view.hp > 0).length, time: t / 30 };
  } finally {
    a.dispose();
  }
}
for (const [id, spec] of defenses.entries()) {
  if (mounted.has(id)) continue;
  if (only === '*' ? !uniques.some((t) => t.defense === id) : !only.split(',').map(Number).includes(id))
    continue;
  for (const twist of [undefined, ...twists.filter((t) => t.defense === id)]) {
    const runs = Array.from({ length: Number(seeds) }, (_, i) => field(id, i + 1, twist?.id));
    const mean = (read: (r: (typeof runs)[number]) => number) =>
      (runs.reduce((sum, r) => sum + read(r), 0) / runs.length).toFixed(1);
    console.log(
      [
        spec.name,
        twist?.name ?? '-',
        'placed ' + mean((r) => r.placed),
        'leaked ' + mean((r) => r.leaks),
        'damage ' + mean((r) => r.total),
        'standing ' + mean((r) => r.standing),
        'seconds ' + mean((r) => r.time),
      ].join('\t'),
    );
  }
}
