import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BossId,
  DefenseId,
  EnemyId,
  TwistId,
  coreRules,
  defenses,
  isUnique,
  twistRules,
  twists,
  twistsOf,
  uniqueDrop,
  uniques,
} from '../packages/content';
import { point } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { Arena, type EnemyState, type Member } from '../packages/sim/arena';
import { creditKill } from '../packages/sim/rewards';
import { hit, hurtTower, originAttack } from '../packages/sim/damage';
import { build, runDefenses } from '../packages/sim/defenses';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const road = { x: -26, z: 14 };
/** One unique at full strength on a straight road, with a plain defense of another kind beside it. */
function site(twist: number, run: (a: Arena, m: Member) => void, neighbour?: number) {
  const a = new Arena(config());
  try {
    const hero = basicHero();
    const kind = twists[twist].defense;
    hero.defenses[0] = { id: kind, twist: { id: twist, grade: 5 } };
    if (neighbour !== undefined) hero.defenses[1] = { id: neighbour };
    const m = addPlayer(a, 'builder', 'Builder', [hero]);
    m.view.mana = 9000;
    Object.assign(m.view, point(road.x, 11));
    const place = (slot: number, dx: number) =>
      build(a, m, {
        type: 'place',
        requestId: 's' + slot,
        slot,
        ...point(road.x + dx, road.z),
        yaw: -Math.PI / 2,
      });
    assert.equal(place(0, 0), null);
    if (neighbour !== undefined) assert.equal(place(1, 4), null);
    a.world.phase = 'combat';
    a.world.tick = 10;
    a.delayed = [];
    run(a, m);
  } finally {
    a.dispose();
  }
}
function foe(a: Arena, dx: number, hp = 1e6, dz = 0, kind: number = EnemyId.Grunt) {
  const e = spawn(a, kind, 0, -1, false, point(road.x + dx, road.z + dz));
  e.view.hp = e.view.maxHp = hp;
  return e;
}
function step(a: Arena, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    a.world.tick++;
    runDefenses(a);
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    projectiles(a);
    a.sweep();
  }
}
/** Fire `count` times in a row without waiting for the interval. */
function fire(a: Arena, count = 1) {
  const [t] = a.structures;
  for (let i = 0; i < count; i++) {
    t.due = a.tick;
    step(a, 1);
  }
  t.due = Infinity;
}

void test('every boss has one named core of its own defense, and no ordinary core can hold it', () => {
  assert.equal(uniques.length, Object.keys(BossId).length);
  assert.equal(new Set(uniques.map((t) => t.defense)).size, uniques.length);
  for (const [boss, t] of uniques.entries()) {
    assert.deepEqual([t.boss, twists[t.id], t.id], [boss, t, 48 + boss]);
    assert.equal(twistsOf(t.defense).length, 2);
  }
  assert.ok(defenses.every((_, id) => twistsOf(id).every((t) => !isUnique(t.id))));
});
void test('only a boss on Chaos or harder leaves its named core, which banks at once for everyone who rolled it', () => {
  const kill = (difficulty: number, boss: number, roll: number, players = 1) => {
    const a = new Arena(config({ difficulty }));
    try {
      const party = Array.from({ length: players }, (_, i) =>
        addPlayer(a, 'p' + i, 'Player ' + i, [basicHero()]),
      );
      a.world.phase = 'combat';
      a.world.wave = a.world.waves = 5;
      a.streams.core = (purpose: string) => (purpose === 'unique' ? roll * 2 ** 32 : 2 ** 32 - 1);
      const e = spawn(a, 0, 0, boss, false);
      creditKill(a, e, originAttack(party[0], 'weapon', party[0].build[0].weapons[0], 0, point(0, 0)));
      return { relic: a.world.relic, banked: a.rewards.flatMap((r) => r.cores ?? []) };
    } finally {
      a.dispose();
    }
  };
  for (const [difficulty, chance] of uniqueDrop.entries()) {
    assert.equal(kill(difficulty, BossId.QuartzMaw, chance).relic, undefined);
    if (chance)
      assert.deepEqual(kill(difficulty, BossId.QuartzMaw, chance - 0.01).banked, [
        { twist: TwistId.MawsTeeth, grade: 5 },
      ]);
  }
  assert.equal(kill(5, -1, 0).relic, undefined);
  const { relic, banked } = kill(5, BossId.TempestRoc, 0, 2);
  assert.deepEqual(
    [relic!.twist, relic!.finders.map((f) => f.name)],
    [TwistId.RocsBrood, ['Player 0', 'Player 1']],
  );
  assert.equal(relic!.end - relic!.start, coreRules.reveal);
  assert.equal(banked.length, 2);
});
void test("Marshal's Oath takes half of a neighbour's blow while the wall stands", () => {
  site(
    TwistId.MarshalsOath,
    (a) => {
      const [wall, turret] = a.structures;
      turret.view.hp = turret.view.maxHp = wall.view.hp = wall.view.maxHp = 1000;
      hurtTower(a, turret, 100);
      assert.deepEqual([wall.view.hp, turret.view.hp], [950, 950]);
      hurtTower(a, wall, 100);
      assert.equal(wall.view.hp, 850);
      wall.view.disabled = 30;
      hurtTower(a, turret, 100);
      assert.deepEqual([wall.view.hp, turret.view.hp], [850, 850]);
    },
    DefenseId.BoltTurret,
  );
});
void test("Regent's Garden roots the foes around a death on the trench, and not twice in a row", () => {
  site(TwistId.RegentsGarden, (a) => {
    foe(a, 0, 1);
    const near = foe(a, 1.5);
    const far = foe(a, 7);
    fire(a);
    assert.ok(near.rooted > 50 && near.resist > near.rooted);
    assert.equal(far.rooted, 0);
    const left = near.rooted;
    foe(a, 0, 1);
    near.rooted = 5;
    fire(a);
    assert.equal(near.rooted, 5, String(left));
  });
});
void test('Breaker Wheel fires faster and faster, then cools down', () => {
  site(TwistId.BreakerWheel, (a) => {
    foe(a, -6);
    const [t] = a.structures;
    const gaps: number[] = [];
    let last = a.tick;
    t.due = a.tick + 1;
    for (let i = 0; i < 600 && gaps.length <= twistRules.wheelShots; i++) {
      const before = t.tally;
      step(a, 1);
      if (t.tally === before) continue;
      gaps.push(a.tick - last);
      last = a.tick;
    }
    assert.ok(gaps[24] <= gaps[2] / 1.7, gaps.join());
    assert.equal(gaps[twistRules.wheelShots], twistRules.wheelRest * 30);
  });
});
void test("Maw's Teeth cut the foes beside a kill once, without setting off a second burst", () => {
  site(TwistId.MawsTeeth, (a) => {
    const [t] = a.structures;
    foe(a, 0, 1);
    const weak = foe(a, -t.view.range - 0.4, 1);
    const behind = foe(a, -t.view.range - 2.6);
    a.foes[0].view.x -= t.view.range - 0.8;
    fire(a);
    assert.equal(weak.view.hp, 0);
    assert.equal(behind.view.hp, behind.view.maxHp);
  });
});
void test("Matron's Winter freezes its whole reach on every eighth pulse", () => {
  site(TwistId.MatronsWinter, (a) => {
    const e = foe(a, 1);
    fire(a, twistRules.winterEvery - 1);
    assert.equal(e.resist, 0);
    fire(a);
    assert.ok(e.view.frozen && e.stunned >= twistRules.winter * 30);
    assert.ok(e.resist > e.stunned);
  });
});
void test('Heart of the Colossus erupts again, wider and weaker', () => {
  site(TwistId.ColossusHeart, (a) => {
    const [t] = a.structures;
    const near = foe(a, 0.5);
    const edge = foe(a, t.view.range * 1.2);
    fire(a);
    const first = near.view.maxHp - near.view.hp;
    assert.equal(edge.view.hp, edge.view.maxHp);
    step(a, twistRules.heartDelay * 30 + 1);
    const second = near.view.maxHp - near.view.hp - first;
    assert.ok(first > 0 && second > 0 && second < first * 0.6, first + ' ' + second);
    assert.ok(edge.view.hp < edge.view.maxHp);
  });
});
void test("Roc's Brood jolts its targets on every sixth launch", () => {
  site(TwistId.RocsBrood, (a) => {
    const foes = [-4, -5, -6].map((dx) => foe(a, dx));
    fire(a, twistRules.broodEvery - 1);
    assert.ok(foes.every((e) => !e.stunned));
    fire(a);
    assert.ok(foes.every((e) => e.stunned > 0));
  });
});
void test('The Last Star falls on the strongest foe, even one the bolts cannot reach', () => {
  site(TwistId.LastStar, (a) => {
    foe(a, -6, 1e5);
    const giant = foe(a, 8);
    fire(a, twistRules.starEvery);
    assert.equal(giant.view.hp, giant.view.maxHp);
    step(a, 40);
    assert.ok(giant.view.hp < giant.view.maxHp);
  });
});
void test("Sovereign's Chain passes a tenth of a blow along, once, until it fades", () => {
  site(TwistId.SovereignsChain, (a, m) => {
    const [x, y] = [foe(a, -2), foe(a, -4)];
    const free = foe(a, -4, 1e6, 12);
    fire(a);
    assert.ok(x.chained && y.chained && !free.chained);
    const strike = () => {
      const before: [number, number] = [x.view.hp, y.view.hp];
      hit(
        a,
        { ...originAttack(m, 'weapon', m.build[0].weapons[0], 0, point(road.x, road.z)), stats: {} },
        x,
        1000,
        1,
      );
      return [before[0] - x.view.hp, before[1] - y.view.hp];
    };
    const [direct, shared] = strike();
    assert.ok(Math.abs(shared - direct * twistRules.chainShare) <= direct * 0.03, direct + ' ' + shared);
    a.world.tick += twistRules.chainHold * 30 + 1;
    assert.equal(strike()[1], 0);
  });
});
void test("The Architect's Door sends the leader back up the lane and leaves bosses alone", () => {
  site(TwistId.ArchitectsDoor, (a) => {
    const place = (e: EnemyState) => {
      const lane = a.scene.lanes[0];
      e.waypoint = lane.findIndex((p) => p.z === 14 && p.x > e.view.x);
      return e;
    };
    const lead = place(foe(a, 3));
    const rear = place(foe(a, -3));
    fire(a, twistRules.doorEvery - 1);
    const from = lead.view.x;
    const other = rear.view.x;
    fire(a);
    assert.ok(from - lead.view.x > 6, from + ' ' + lead.view.x);
    assert.ok(Math.abs(rear.view.x - other) < 2);
  });
});
