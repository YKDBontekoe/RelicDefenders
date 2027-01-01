import test from 'node:test';
import assert from 'node:assert/strict';
import { BossId, DefenseId, powerRules, powers, WeaponId } from '../packages/content';
import { point } from '../packages/content/layout';
import { rollItem, setEquipment, toLoadout, uniques } from '../packages/progression';
import { random } from '../packages/content/random';
import { initPhysics, type HeroBuild, type Input } from '../packages/sim';
import { Arena, type EnemyState, type Member } from '../packages/sim/arena';
import { cast } from '../packages/sim/abilities';
import { hit, originAttack } from '../packages/sim/damage';
import { build, runDefenses } from '../packages/sim/defenses';
import { enqueue, readInput } from '../packages/sim/input';
import { addPlayer, hurt } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { fixture } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

await initPhysics();

/** A quiet courtyard where foes stand still and every button goes through the real input path. */
class Yard {
  readonly a = new Arena(config());
  readonly m: Member;
  private seq = 0;
  constructor(gear: Partial<HeroBuild>) {
    this.m = addPlayer(this.a, 'hero', 'Hero', [{ ...basicHero(), ...gear }]);
    this.a.world.phase = 'combat';
    Object.assign(this.m.view, point(0, -14), { yaw: 0, pitch: -0.04 });
  }
  foe(x: number, z: number, hp = 20000, boss = -1): EnemyState {
    const e = spawn(this.a, 0, 0, boss, false, point(x, z));
    e.view.hp = e.view.maxHp = hp;
    this.a.world.bossIntro = 0;
    return e;
  }
  hold(ticks: number, input: Partial<Input> = {}) {
    const { a, m } = this;
    for (let i = 0; i < ticks; i++) {
      a.world.tick++;
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      const { yaw, pitch } = m.view;
      enqueue(a, 'hero', { seq: ++this.seq, x: 0, z: 0, yaw, pitch, ...input });
      readInput(a, m);
      runDefenses(a);
      projectiles(a);
      a.sweep();
    }
  }
  state(id: number) {
    return this.m.data.powers!.find((p) => p.id === id)!;
  }
}
function yard(gear: Partial<HeroBuild>, run: (y: Yard) => void) {
  const y = new Yard(gear);
  try {
    run(y);
  } finally {
    y.a.dispose();
  }
}
const held = (id: number, boss: number): Partial<HeroBuild> => ({
  weapons: [{ id, power: boss }, { id: WeaponId.Wand }],
});
const worn = (boss: number): Partial<HeroBuild> => ({ powers: [boss] });
const lost = (e: EnemyState) => e.view.maxHp - e.view.hp;
/** Fight on a road with one defense carrying a relic. */
function road(boss: number, run: (y: Yard, near: (dx: number, hp?: number) => EnemyState) => void) {
  const gear = { defenses: [{ id: DefenseId.RallyStandard, power: boss }, { id: 0 }, { id: 1 }, { id: 2 }] };
  yard(gear, (y) => {
    Object.assign(y.m.view, point(-26, 11));
    y.m.view.mana = 9000;
    y.a.world.phase = 'prep';
    const place = { type: 'place' as const, requestId: 'r', slot: 0, ...point(-26, 14), yaw: 0 };
    assert.equal(build(y.a, y.m, place), null);
    y.a.world.phase = 'combat';
    run(y, (dx, hp) => y.foe(-26 + dx, 14, hp));
  });
}

void test('every boss item carries the power of its boss from the slot it fits', () => {
  const { p, h: hero } = fixture();
  const expected: Record<number, string> = { 0: 'weapon', 12: 'defense' };
  for (const [boss, spec] of uniques.entries()) {
    assert.equal(powers[boss].source, expected[spec.slot] ?? 'worn', spec.name);
    const item = rollItem('boss-' + boss, random(boss), 0, 0, 4, 20, boss, boss);
    p.items.push(item);
    setEquipment(p, hero, spec.slot, item.id);
    const [deck] = toLoadout(p);
    const carried = [
      ...(deck.powers ?? []),
      ...deck.weapons.map((t) => t.power),
      ...deck.defenses.map((t) => t.power),
    ];
    assert.ok(carried.includes(boss), spec.name);
    setEquipment(p, hero, spec.slot, null);
  }
  assert.equal(toLoadout(p)[0].powers, undefined);
});
void test('a build cannot carry a power in the wrong place', () => {
  for (const gear of [worn(BossId.QuartzMaw), held(0, BossId.ThornRegent), worn(99)])
    assert.throws(() => yard(gear, () => {}), /Invalid loadout/);
});
void test('Oathfire turns blocked blows into one wave and spends them', () => {
  yard(held(WeaponId.SwordAndShield, BossId.CinderMarshal), (y) => {
    const far = y.foe(0, -7);
    const behind = y.foe(0, -18);
    y.hold(3, { fire: true });
    assert.equal(lost(far), 0);
    y.hold(20);
    for (let i = 0; i < 12; i++) {
      y.hold(8, { alt: true });
      hurt(y.a, y.m, 5, far.view);
    }
    assert.equal(y.state(BossId.CinderMarshal).stacks, powerRules.oath.embers);
    y.hold(4);
    y.hold(20, { fire: true });
    assert.equal(y.state(BossId.CinderMarshal).stacks, 0);
    assert.ok(lost(far) > 0);
    assert.equal(lost(behind), 0);
    const spent = lost(far);
    y.hold(40, { fire: true });
    assert.equal(lost(far) - spent < spent / 2, true);
  });
});
void test('Thornburst answers a wound, roots the near and rests', () => {
  yard(worn(BossId.ThornRegent), (y) => {
    const near = y.foe(3, -14);
    const far = y.foe(12, -14);
    hurt(y.a, y.m, 10, near.view);
    y.hold(2);
    const first = lost(near);
    assert.ok(first > 0 && near.rooted > 30);
    assert.equal(lost(far), 0);
    hurt(y.a, y.m, 10, near.view);
    y.hold(2);
    assert.equal(lost(near), first);
  });
});
void test('Whiteout freezes those who stay and rests between dodges', () => {
  yard(worn(BossId.RimeMatron), (y) => {
    const e = y.foe(1, -14);
    let frozen = false;
    y.hold(1, { x: 1, dodge: true });
    for (let i = 0; i < 125; i++) {
      y.hold(1);
      frozen ||= e.view.frozen;
    }
    assert.ok(frozen && lost(e) > 0);
    const clouds = y.a.world.effects.filter((f) => f.power === BossId.RimeMatron);
    assert.ok(clouds.length <= 1);
  });
});
void test('Skydive needs a second jump and hits harder from higher up', () => {
  const fall = (drop: number, doubled = true) => {
    let damage = 0;
    yard(worn(BossId.TempestRoc), (y) => {
      const e = y.foe(1.5, -8);
      Object.assign(y.m.view, point(0, -8));
      y.m.view.y += drop;
      y.m.view.grounded = false;
      y.m.view.jumps = doubled ? 2 : 1;
      y.hold(70);
      damage = lost(e);
    });
    return damage;
  };
  assert.equal(fall(4, false), 0);
  assert.ok(fall(4) > 0);
  assert.ok(fall(11) > fall(4) * 1.5);
  yard(worn(BossId.TempestRoc), (y) => {
    Object.assign(y.m.view, point(0, -8));
    const e = y.foe(1.5, -8);
    y.hold(3, { jump: true });
    y.hold(4);
    y.hold(3, { jump: true });
    y.hold(45);
    assert.ok(lost(e) > 0);
  });
});
void test('Alignment calls a moon, then a sun that shatters the frozen', () => {
  yard(worn(BossId.PaleAstronomer), (y) => {
    const e = y.foe(0, -8);
    const star = () => {
      const before = lost(e);
      y.m.view.deck[0].resource = 100;
      y.m.view.deck[0].cooldowns.fill(0);
      assert.equal(cast(y.a, y.m, 1), null);
      y.hold(23);
      return lost(e) - before;
    };
    const moon = star();
    assert.ok(moon > 0 && e.view.frozen);
    assert.equal(y.state(BossId.PaleAstronomer).stacks, 1);
    y.a.world.tick += 80;
    e.stunned = 100;
    e.view.frozen = true;
    assert.ok(star() > moon * 2);
    assert.equal(y.state(BossId.PaleAstronomer).stacks, 0);
    assert.equal(e.view.frozen, false);
  });
});
void test('Refraction needs a weak point and a killing shard splits again', () => {
  yard(held(WeaponId.SniperRifle, BossId.QuartzMaw), (y) => {
    const first = y.foe(0, 0);
    const weak = [-2, 0, 2].map((x) => y.foe(x, 3, 20));
    const outer = [-9, 9].map((x) => y.foe(x, 9));
    const attack = originAttack(y.m, 'weapon', y.m.build[0].weapons[0], 0, point(0, -14));
    hit(y.a, attack, first, 100);
    y.hold(15);
    assert.equal(lost(weak[0]), 0);
    hit(y.a, attack, first, 100, 0, true);
    y.hold(15);
    assert.ok(weak.every((e) => e.view.hp <= 0));
    assert.ok(outer.some((e) => lost(e) > 0));
  });
});
void test('Fissure follows every third swing and stays on its line', () => {
  yard(held(WeaponId.Hammer, BossId.MoltenColossus), (y) => {
    const ahead = y.foe(0, -5);
    const aside = y.foe(5, -5);
    const swings = () => y.m.combo;
    while (swings() < 2) y.hold(1, { fire: true });
    y.hold(8);
    assert.equal(lost(ahead), 0);
    while (swings() < 3) y.hold(1, { fire: true });
    y.hold(12);
    assert.ok(lost(ahead) > 0);
    assert.equal(lost(aside), 0);
  });
});
void test('Severed chains drag neighbours to the fallen, once per rest, and do not chain on', () => {
  yard(held(WeaponId.Scythe, BossId.ChainSovereign), (y) => {
    const attack = () => originAttack(y.m, 'weapon', y.m.build[0].weapons[0], 0, y.m.view);
    const doomed = y.foe(0, -12, 90);
    const caught = y.foe(6, -12, 20);
    const beyond = y.foe(13, -12);
    hit(y.a, attack(), doomed, 500);
    y.hold(8);
    assert.equal(caught.view.hp, 0);
    assert.ok(caught.view.x < 3);
    assert.equal(lost(beyond), 0);
  });
});
void test('Floodgate fills from anyone’s kills nearby and washes the living back', () => {
  road(BossId.Millbreaker, (y, near) => {
    const attack = originAttack(y.m, 'weapon', y.m.build[0].weapons[0], 0, y.m.view);
    const fell = (dx: number) => hit(y.a, { ...attack, budget: { left: 9 } }, near(dx, 1), 50);
    const walker = near(2);
    const lane = y.a.scene.lanes[0];
    walker.waypoint = lane.findIndex((p) => p.z === 14 && p.x > walker.view.x);
    for (let i = 1; i < powerRules.flood.falls; i++) fell(1);
    y.hold(6);
    const { x } = walker.view;
    assert.equal(lost(walker), 0);
    fell(1);
    y.hold(6);
    assert.ok(lost(walker) > 0 && walker.wet > 0);
    assert.ok(x - walker.view.x > 4, String(x - walker.view.x));
    assert.equal(y.a.structures[0].fallen, 0);
  });
});
void test('Collapse waits for a crowd, gathers it and bursts once per rest', () => {
  road(BossId.RiftArchitect, (y, near) => {
    const crowd = [near(-3), near(0), near(3)];
    y.hold(20);
    assert.ok(crowd.every((e) => !lost(e)));
    crowd.push(near(1));
    y.hold(45);
    assert.ok(crowd.every((e) => lost(e) > 0));
    const [l, , r] = crowd;
    assert.ok(Math.abs(l.view.x - r.view.x) < 4);
    const after = crowd.map(lost);
    y.hold(60);
    assert.deepEqual(crowd.map(lost), after);
  });
});
