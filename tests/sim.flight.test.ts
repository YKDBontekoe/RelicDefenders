import test from 'node:test';
import assert from 'node:assert/strict';
import { mortarFlight, shellLoft } from '../packages/content';
import { DefenseId } from '../packages/content/ids';
import { point } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { Arena, centerOf, type Member } from '../packages/sim/arena';
import { build, runDefenses } from '../packages/sim/defenses';
import { flightTicks, intercept, shotSpeed } from '../packages/sim/flight';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();

function range(kind: number, run: (a: Arena, m: Member) => void) {
  const a = new Arena(config());
  try {
    const hero = basicHero();
    hero.defenses[0] = { id: kind };
    const m = addPlayer(a, 'builder', 'Builder', [hero]);
    Object.assign(m.view, point(1, -7));
    const site = { ...point(0, -7), yaw: Math.PI };
    assert.equal(build(a, m, { type: 'place', requestId: 'place', slot: 0, ...site }), null);
    a.world.phase = 'combat';
    a.world.tick = 10;
    run(a, m);
  } finally {
    a.dispose();
  }
}
function foe(a: Arena, z: number) {
  const e = spawn(a, 0, 0, -1, false, point(0, z));
  e.view.hp = e.view.maxHp = 20000;
  const lane = a.scene.lanes[0];
  while (e.waypoint < lane.length - 1 && lane[e.waypoint].z < z) e.waypoint++;
  return e;
}
function step(a: Arena, walk = false) {
  a.world.tick++;
  for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
  a.delayed = a.delayed.filter((d) => d.at > a.tick);
  projectiles(a);
  if (walk) runEnemies(a);
  a.sweep();
}

void test('A cannonball flies level at a speed the eye can follow and bursts on the first foe in its way', () => {
  range(DefenseId.SiegeCannon, (a) => {
    const near = foe(a, -16);
    const far = foe(a, -24);
    a.structures[0].view.priority = 2;
    far.view.hp = far.view.maxHp = 30000;
    runDefenses(a);
    assert.equal(a.shells.length, 1);
    const { view } = a.shells[0];
    const level = view.y;
    const start = a.tick;
    while (a.shells.length) {
      assert.ok(Math.abs(view.y - level) < 0.2, 'no arc');
      assert.equal(near.view.hp, near.view.maxHp, 'no damage before the ball arrives');
      step(a);
    }
    assert.ok(a.tick - start >= 10, 'visible flight');
    assert.ok(near.view.hp < near.view.maxHp);
    assert.equal(far.view.hp, far.view.maxHp);
    assert.ok(a.world.effects.some((f) => f.kind === 'explosion' && f.tower === a.structures[0].view.id));
  });
});

void test('Ballista and turret bolts deal damage as the visible bolt lands', () => {
  for (const kind of [DefenseId.Ballista, DefenseId.BoltTurret])
    range(kind, (a) => {
      const e = foe(a, -19);
      runDefenses(a);
      const shot = a.world.effects.find((f) => f.kind === 'shot')!;
      assert.equal(shot.end - shot.start, flightTicks(kind, 12), String(kind));
      while (a.tick < shot.end - 1) step(a);
      assert.equal(e.view.hp, e.view.maxHp);
      step(a);
      assert.ok(e.view.hp < e.view.maxHp);
    });
});

void test('A bolt whose target fell strikes a neighbor and otherwise deals nothing', () => {
  for (const crowded of [true, false])
    range(DefenseId.Ballista, (a) => {
      const e = foe(a, -19);
      const other = foe(a, crowded ? -19.4 : -23);
      runDefenses(a);
      e.view.hp = 0;
      for (let i = 0; i < 12; i++) step(a);
      assert.equal(other.view.hp < other.view.maxHp, crowded);
    });
});

void test('Shots lead a walking foe to where it will be, and aim directly at one that stands still', () => {
  for (const kind of [DefenseId.SiegeCannon, DefenseId.Ballista])
    range(kind, (a) => {
      const e = foe(a, -26);
      const origin = point(0, -7, 1);
      assert.deepEqual(intercept(a, kind, origin, e).to.z, e.view.z);
      step(a, true);
      const { to, ticks } = intercept(a, kind, origin, e);
      assert.ok(to.z > e.view.z);
      for (let i = 0; i < ticks; i++) step(a, true);
      assert.ok(Math.hypot(centerOf(e.view).x - to.x, e.view.z - to.z) < 0.5, 'arrives with the foe');
    });
});

void test('A mortar shell lands behind the leader of a pack and still catches it', () => {
  range(DefenseId.Mortar, (a) => {
    const leader = foe(a, -24);
    const last = foe(a, -29);
    step(a, true);
    runDefenses(a);
    const mark = a.world.effects.find((f) => f.kind === 'mark')!;
    for (let i = mark.start; i < mark.end; i++) step(a, true);
    assert.ok(mark.z < leader.view.z);
    assert.ok(leader.view.hp < leader.view.maxHp && last.view.hp < last.view.maxHp);
  });
});

void test('Mortar shells hang longer and climb higher over distance while the cannon stays the slowest', () => {
  assert.ok(mortarFlight(21) > mortarFlight(4));
  assert.ok(Math.abs(shellLoft(mortarFlight(10)) - 2.7) < 1e-9);
  assert.ok(shotSpeed[DefenseId.SiegeCannon]! < shotSpeed[DefenseId.BoltTurret]!);
});
