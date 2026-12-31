import test from 'node:test';
import assert from 'node:assert/strict';
import {
  masterySteps,
  techniqueRank,
  type TechniqueRank,
  techniques,
  weapons,
  WeaponId,
} from '../packages/content';
import { practiceWeapons } from '../packages/sim/rewards';
import { point, type Point } from '../packages/content/layout';
import { proficiencyXP, toLoadout } from '../packages/progression';
import { initPhysics, type Input } from '../packages/sim';
import { active, Arena, at, centerOf, type EnemyState, type Member } from '../packages/sim/arena';
import { enqueue, readInput } from '../packages/sim/input';
import { addPlayer, hurt } from '../packages/sim/party';
import { submitAction } from '../packages/sim/actions';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { fixture } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

await initPhysics();

/** A quiet courtyard where foes stand still and every press goes through the real input path. */
class Yard {
  readonly a: Arena;
  readonly m: Member;
  private seq = 0;
  constructor(
    readonly weapon: number,
    rank: TechniqueRank = 1,
    mode = 0,
  ) {
    this.a = new Arena(config({ mode }));
    const hero = basicHero();
    hero.weapons = [{ id: weapon, ...(rank && { technique: rank }) }, { id: WeaponId.Wand }];
    this.m = addPlayer(this.a, 'hero', 'Hero', [hero]);
    if (!this.a.training) this.a.world.phase = 'combat';
    Object.assign(this.m.view, point(0, -14));
    this.m.view.pitch = -0.04;
  }
  foe(x: number, z: number, hp = 20000, elite = false): EnemyState {
    const e = spawn(this.a, 0, 0, -1, elite, point(x, z));
    e.view.hp = e.view.maxHp = hp;
    e.view.elite = elite;
    return e;
  }
  /** Hold the same buttons for a number of ticks. */
  hold(ticks: number, input: Partial<Input> = {}) {
    const { a, m } = this;
    for (let i = 0; i < ticks; i++) {
      a.world.tick++;
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      const { yaw, pitch } = m.view;
      enqueue(a, 'hero', { seq: ++this.seq, x: 0, z: 0, yaw, pitch, ...input });
      readInput(a, m);
      projectiles(a);
      a.sweep();
    }
  }
  press(after = 0) {
    this.hold(1, { technique: true });
    if (after) this.hold(after);
  }
  get rest() {
    return active(this.m).rest?.[0];
  }
}
function yard(weapon: number, rank: TechniqueRank, run: (y: Yard) => void) {
  const y = new Yard(weapon, rank);
  try {
    run(y);
  } finally {
    y.a.dispose();
  }
}
const lost = (e: EnemyState) => e.view.maxHp - e.view.hp;
const gap = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.z - q.z);

void test('practice unlocks each step of a move', () => {
  assert.deepEqual(
    [0, 399, 400, 1199, 1200, 3000, 6000, 9999, 10000].map(techniqueRank),
    [0, 0, 1, 1, 2, 3, 4, 4, 5],
  );
  const { p } = fixture();
  const [weapon] = toLoadout(p)[0].weapons;
  p.weapons[weapon.id] = proficiencyXP(50);
  assert.equal(toLoadout(p)[0].weapons[0].technique, undefined, 'damage alone teaches nothing');
  p.practice = weapons.map(() => 0);
  for (const { rank, practice } of masterySteps) {
    p.practice[weapon.id] = practice;
    assert.equal(toLoadout(p)[0].weapons[0].technique, rank);
  }
});

void test('a full mission is worth about 100 practice whatever the damage, split by weapon', () => {
  for (const [waves, difficulty] of [
    [5, 0],
    [7, 0],
    [15, 0],
    [7, 4],
  ]) {
    const y = new Yard(WeaponId.Scythe, 0);
    y.a.world.waves = waves;
    y.a.config.difficulty = difficulty;
    for (let n = 0; n < waves; n++) {
      y.m.struck = { 11: 3e6, 8: 1e6 };
      y.a.waveDamage = 1e7;
      practiceWeapons(y.a);
    }
    const { practice } = y.m.earn;
    const full = 100 * (1 + difficulty / 10);
    assert.ok(Math.abs(practice![11] - full * 0.75) < 1e-6 && Math.abs(practice![8] - full * 0.25) < 1e-6);
    // One stray shot in a battle that others fought.
    y.m.struck = { 11: 100 };
    y.a.waveDamage = 1e7;
    practiceWeapons(y.a);
    assert.ok(practice![11] < full * 0.75 + 0.1);
    practiceWeapons(y.a);
    assert.deepEqual([y.m.struck, y.a.waveDamage], [{}, 0]);
    y.a.dispose();
  }
});

void test('kills, the holster and a second use each shorten the wait at their own step', () => {
  const rested = (rank: TechniqueRank) => {
    let rest = 0;
    yard(WeaponId.Scythe, rank, (y) => {
      const e = y.foe(0, -11);
      e.view.hp = 1;
      active(y.m).rest![0] = 300;
      y.hold(20, { fire: true });
      assert.equal(e.view.hp <= 0, true);
      rest = y.rest!;
    });
    return rest;
  };
  assert.equal(rested(1), 280);
  assert.equal(rested(2), 265);
  for (const rank of [3, 4] as const)
    yard(WeaponId.Scythe, rank, (y) => {
      y.press(1);
      const rest = y.rest!;
      submitAction(y.a, 'hero', { type: 'weapon', requestId: 'swap', slot: 1 });
      y.hold(30);
      assert.equal(rest - y.rest!, rank === 4 ? 60 : 30);
    });
  yard(WeaponId.Scythe, 5, (y) => {
    const { cooldown } = techniques[WeaponId.Scythe];
    y.press(20);
    y.press(20);
    const rest = y.rest!;
    assert.ok(rest > cooldown * 30 && rest < cooldown * 60, 'two uses are resting');
    y.press(5);
    assert.ok(y.rest! < rest, 'there is no third');
  });
});

void test('a locked weapon ignores the button and sends nothing extra to the client', () => {
  for (const id of weapons.keys())
    yard(id, 0, (y) => {
      const e = y.foe(0, -10);
      y.hold(20, { technique: true });
      y.hold(20);
      assert.equal(lost(e), 0, weapons[id].name);
      assert.equal('techniques' in active(y.m) || 'rest' in active(y.m), false);
    });
});

void test('every move acts, rests and cannot be used again until it is ready', () => {
  for (const id of weapons.keys())
    for (const rank of [1, 3] as const)
      yard(id, rank, (y) => {
        const label = weapons[id].name + ' rank ' + rank;
        y.foe(0, -9);
        const { charge, cooldown } = techniques[id];
        y.hold(charge ?? 1, { technique: true });
        y.hold(1);
        const rest = y.rest!;
        assert.ok(rest > cooldown * 30 - 40 && rest <= cooldown * 30, label + ' rests ' + rest);
        y.hold(cooldown * 30);
        assert.equal(y.rest, 0, label);
        assert.ok(Object.values(y.m.earn.weapons).every(Number.isFinite), label);
        for (const v of [y.m.view.x, y.m.view.y, y.m.view.z]) assert.ok(Number.isFinite(v), label);
      });
});

void test('moves work in Survival, stay idle while down and stop when the weapon is swapped', () => {
  const survival = new Yard(WeaponId.Scythe, 1, 1);
  const e = survival.foe(0, -9);
  survival.press(8);
  assert.ok(lost(e) > 0);
  survival.a.dispose();
  yard(WeaponId.Scythe, 1, (y) => {
    const e = y.foe(0, -9);
    y.m.view.state = 'down';
    y.press(8);
    assert.equal(lost(e), 0);
  });
  yard(WeaponId.Minigun, 1, (y) => {
    const e = y.foe(0, -9);
    y.press(10);
    submitAction(y.a, 'hero', { type: 'weapon', requestId: 'swap', slot: 1 });
    y.hold(1);
    const before = lost(e);
    y.hold(30);
    assert.equal(lost(e), before);
    assert.equal(y.m.technique.curtain, undefined);
  });
});

void test('Tracer round bends bullets to the tagged foe and moves on once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.AssaultRifle, rank, (y) => {
      const e = y.foe(0, -4),
        other = y.foe(3, -4);
      y.press(8);
      const tagged = lost(e);
      assert.ok(tagged > 0);
      y.m.view.yaw = 2;
      y.hold(30, { fire: true });
      assert.ok(lost(e) > tagged, 'hit while looking away');
      assert.equal(lost(other), 0);
      e.view.hp = 0;
      y.hold(30, { fire: true });
      assert.equal(lost(other) > 0, rank === 3);
    });
});

void test('Blast jump throws the hero away from the shot and grants a second one once mastered', () => {
  yard(WeaponId.Shotgun, 1, (y) => {
    const e = y.foe(0, -11);
    const from = at(e.view);
    y.press(8);
    assert.ok(y.m.view.z < -15.5, 'pushed back');
    assert.ok(e.view.z > from.z + 1 && lost(e) > 0);
    y.press(1);
    assert.equal(y.m.technique.again, undefined);
  });
  yard(WeaponId.Shotgun, 3, (y) => {
    y.m.view.pitch = -1.5;
    y.press(8);
    const first = y.m.view.y;
    assert.ok(first > 2, 'a downward blast is a jump');
    assert.ok(active(y.m).again! > 0);
    y.press(8);
    assert.ok(y.m.view.y > first + 1);
    assert.equal(active(y.m).again, undefined);
  });
});

void test('Wallbreaker needs a charge, reaches everyone in line and rewards a weak point', () => {
  yard(WeaponId.SniperRifle, 1, (y) => {
    const near = y.foe(0, -8),
      far = y.foe(0, -2);
    y.press(2);
    assert.equal(lost(near), 0);
    assert.equal(y.rest, 0, 'a tap costs nothing');
    y.hold(30, { technique: true });
    y.hold(1);
    assert.ok(lost(near) > 0 && lost(far) > 0);
  });
  yard(WeaponId.SniperRifle, 3, (y) => {
    const e = y.foe(0, -8);
    const head = centerOf(e.view).y - e.view.y;
    y.m.view.pitch = Math.atan2(head * 1.75 - 1.35, 6);
    y.hold(30, { technique: true });
    y.hold(1);
    assert.ok(y.rest! <= 60, 'ready again soon');
  });
});

void test('Lead curtain destroys incoming projectiles in front, and on every side once mastered', () => {
  const shot = (y: Yard, z: number) => {
    const view = { id: y.a.uid(), kind: 'shell' as const, ...point(0, z), y: 1.3 };
    const velocity = { vx: 0, vy: 0, vz: -0.1 };
    const shell = { damage: 20, radius: 2, age: 0, duration: 200, bounces: 0, remote: false };
    y.a.addShot({ ...shell, view: { ...view, ...velocity, element: 0, hostile: true } });
    return y.a.shells.at(-1)!;
  };
  for (const rank of [1, 3] as const)
    yard(WeaponId.Minigun, rank, (y) => {
      const front = shot(y, -8),
        behind = shot(y, -19);
      const e = y.foe(0, -9);
      y.press(8);
      assert.equal(front.age, front.duration);
      assert.equal(behind.age === behind.duration, rank === 3);
      assert.ok(e.slow > 0 && lost(e) > 0);
    });
});

void test('Guided rocket follows the aim, bursts on release and splits once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.RocketLauncher, rank, (y) => {
      y.m.view.pitch = 0.3;
      y.hold(10, { technique: true });
      const [rocket] = y.a.shells;
      const straight = rocket.view.x;
      y.m.view.yaw = 1;
      y.hold(12, { technique: true });
      assert.ok(rocket.view.x > straight + 1);
      const e = y.foe(rocket.view.x + 2.5, rocket.view.z);
      e.view.y = rocket.view.y;
      y.hold(1);
      assert.ok(rocket.age >= rocket.duration);
      assert.ok(lost(e) > 0);
      assert.equal(y.a.shells.length, rank === 3 ? 4 : 0);
    });
});

void test('Skewer drags foes along and pins them, and the mastered pin shares damage', () => {
  yard(WeaponId.Bow, 3, (y) => {
    const [a, b] = [y.foe(0, -10), y.foe(0.2, -8)];
    const elite = y.foe(0, -7, 20000, true);
    y.press(1);
    assert.ok(a.view.z > -6 && a.rooted > 40);
    assert.ok(b.rooted > 40 && elite.rooted > 0 && elite.rooted < b.rooted);
    const before = lost(b);
    y.hold(25);
    y.m.view.yaw = Math.atan2(a.view.x, a.view.z + 14);
    y.hold(24, { fire: true });
    y.hold(2);
    assert.ok(lost(b) > before);
  });
});

void test('Harpoon brings a small foe in, carries the hero to a large one and stuns once mastered', () => {
  yard(WeaponId.Crossbow, 1, (y) => {
    const e = y.foe(0, 0);
    y.press(2);
    assert.ok(gap(e.view, y.m.view) < 3.2);
    assert.ok(gap(y.m.view, point(0, -14)) < 0.5);
  });
  yard(WeaponId.Crossbow, 3, (y) => {
    const e = y.foe(0, 0, 20000, true),
      beside = y.foe(2.5, -1);
    y.press(30);
    assert.ok(gap(e.view, y.m.view) < 4, 'reeled in');
    assert.ok(y.m.view.grounded);
    assert.ok(lost(beside) > 0);
  });
  yard(WeaponId.Crossbow, 1, (y) => {
    y.m.view.pitch = 1.2;
    y.press(1);
    assert.ok(y.rest! <= 30, 'a miss is cheap');
  });
});

void test('Mirror focus repeats staff orbs and trades places once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.Staff, rank, (y) => {
      y.press(2);
      const { focus } = y.m.technique;
      const spot = at(focus!.at);
      y.hold(1, { fire: true });
      assert.equal(y.a.shells.length, 2);
      assert.ok(gap(y.a.shells[1].view, spot) < 2);
      y.press(1);
      assert.equal(gap(y.m.view, spot) < 0.5, rank === 3);
      if (rank === 3) assert.ok(gap(focus!.at, point(0, -14)) < 0.5);
      y.hold(250);
      assert.equal(y.m.technique.focus, undefined);
    });
});

void test('Arc leash burns foes on the line and finds a new end once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.Wand, rank, (y) => {
      const e = y.foe(0, -3),
        between = y.foe(0, -8),
        aside = y.foe(5, -3);
      y.press(20);
      assert.ok(lost(e) > 0 && lost(between) > 0);
      assert.equal(lost(aside) > 0, rank === 3 && y.m.technique.leash!.foes.includes(aside));
      for (const f of y.m.technique.leash!.foes) f.view.hp = 0;
      y.hold(10);
      assert.equal(!!y.m.technique.leash, rank === 3);
    });
});

void test('Falling cleave lands on the aimed spot and cracks the ground once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.Greatsword, rank, (y) => {
      const e = y.foe(0, -4),
        ahead = y.foe(0, 5);
      y.press(4);
      assert.ok(!y.m.view.grounded && lost(e) === 0);
      const { hp } = active(y.m);
      hurt(y.a, y.m, 50, point(0, 0));
      assert.equal(active(y.m).hp, hp, 'nothing hits a hero in flight');
      y.hold(40);
      assert.ok(gap(y.m.view, e.view) < 5 && lost(e) > 0);
      assert.equal(lost(ahead) > 0, rank === 3);
    });
});

void test('Knife step appears behind the struck foe and returns once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.DualDaggers, rank, (y) => {
      const e = y.foe(0, -4);
      y.press(12);
      const thrown = lost(e);
      assert.ok(thrown > 0);
      y.press(2);
      assert.ok(y.m.view.z > e.view.z, 'on the far side');
      assert.ok(lost(e) > thrown);
      assert.equal(y.a.shells.length, 0);
      y.press(2);
      assert.equal(gap(y.m.view, point(0, -14)) < 1, rank === 3);
    });
});

void test('Reap gathers foes at the hero and finishes weak ones once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.Scythe, rank, (y) => {
      const e = y.foe(3, -8),
        weak = y.foe(-3, -8),
        behind = y.foe(0, -18);
      weak.view.hp = 5000;
      y.press(8);
      assert.ok(gap(e.view, y.m.view) < 3.6 && lost(e) > 0);
      assert.equal(weak.view.hp <= 0, rank === 3);
      assert.equal(lost(behind), 0);
    });
});

void test('Hammer throw hits out and back, leaves empty hands and shakes the ground when caught', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.Hammer, rank, (y) => {
      const e = y.foe(0, -5),
        beside = y.foe(4, -14);
      y.hold(24, { technique: true });
      y.hold(12, { fire: true });
      const once = lost(e);
      assert.ok(once > 0);
      assert.equal(y.m.view.lastShot!.interval, 14, 'no swing while it is away');
      y.hold(60);
      assert.ok(lost(e) > once);
      assert.equal(y.m.technique.away, undefined);
      assert.equal(lost(beside) > 0, rank === 3);
    });
  yard(WeaponId.Hammer, 1, (y) => {
    y.hold(24, { technique: true });
    y.hold(6);
    y.press(16);
    assert.equal(y.m.technique.away, undefined, 'called back early');
  });
});

void test('Shield throw bounces between foes, stops the block and draws attention once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.SwordAndShield, rank, (y) => {
      const foes = [0, 1, 2, 3, 4, 5].map((i) => y.foe(i % 2 ? 2.5 : -2.5, -9 + i * 2));
      y.press();
      y.hold(5, { alt: true });
      assert.equal(active(y.m).block, false);
      y.hold(90);
      assert.equal(foes.filter((e) => lost(e) > 0).length, rank === 3 ? 6 : 4);
      assert.equal(
        foes.some((e) => e.lure === y.m),
        rank === 3,
      );
      y.hold(2, { alt: true });
      assert.equal(active(y.m).block, true);
    });
});

void test('Gas canister poisons, waits for a grenade and chains once mastered', () => {
  for (const rank of [1, 3] as const)
    yard(WeaponId.GrenadeLauncher, rank, (y) => {
      y.m.view.pitch = -0.5;
      y.press(88);
      const clouds = y.a.zones.filter((z) => z.burst);
      assert.equal(clouds.length > 1, rank === 3);
      const e = y.foe(clouds[0].effect.x, clouds[0].effect.z);
      y.hold(16);
      const poisoned = lost(e);
      assert.ok(poisoned > 0 && e.poison > 0);
      clouds[0].burst!();
      assert.ok(lost(e) > poisoned * 3);
      y.hold(8);
      assert.equal(y.a.zones.filter((z) => z.burst).length, 0);
    });
});
