import test from 'node:test';
import assert from 'node:assert/strict';
import { TwistId, defenses, twistRules, twistScale, twists } from '../packages/content';
import { DefenseId, EnemyId } from '../packages/content/ids';
import { point } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { Arena, active, type EnemyState, type Member } from '../packages/sim/arena';
import { hurtTower, shoveBack } from '../packages/sim/damage';
import { build, runDefenses, upgradePreview } from '../packages/sim/defenses';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
/** A straight piece of Emberfall's first road. Foes walk toward positive x. */
const road = { x: -26, z: 14 };

function site(kind: number, twist: number | undefined, run: (a: Arena, m: Member) => void, count = 1) {
  const a = new Arena(config());
  try {
    const hero = basicHero();
    hero.defenses[0] = { id: kind, ...(twist !== undefined && { twist: { id: twist, grade: 5 } }) };
    const m = addPlayer(a, 'builder', 'Builder', [hero]);
    m.view.mana = 9000;
    Object.assign(m.view, point(road.x, 11));
    for (let i = 0; i < count; i++) {
      const at = point(road.x + i * 3, road.z);
      const error = build(a, m, { type: 'place', requestId: 'p' + i, slot: 0, ...at, yaw: -Math.PI / 2 });
      if (!error) continue;
      // Ceiling mounts have no place on this road. Stand one up directly to test its behavior.
      assert.equal(build(a, m, { type: 'place', requestId: 'q', slot: 1, ...at, yaw: -Math.PI / 2 }), null);
      const t = a.structures.at(-1)!;
      Object.assign(t.view, { kind, range: defenses[kind].range, element: 0, arc: 7 });
      if (twist !== undefined) t.twist = { id: twist, grade: 5 };
    }
    a.world.phase = 'combat';
    a.world.tick = 10;
    a.delayed = [];
    run(a, m);
  } finally {
    a.dispose();
  }
}
function foe(a: Arena, dx: number, kind: number = EnemyId.Grunt, elite = false, dz = 0) {
  const e = spawn(a, kind, 0, -1, elite, point(road.x + dx, road.z + dz));
  e.view.hp = e.view.maxHp = 1e6;
  return e;
}
function step(a: Arena, ticks = 1, walk = false) {
  for (let i = 0; i < ticks; i++) {
    a.world.tick++;
    runDefenses(a);
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    projectiles(a);
    if (walk) runEnemies(a);
    a.sweep();
  }
}
/** Fire once, now, and let the shot land. */
function fire(a: Arena, settle = 0) {
  for (const t of a.structures) t.due = a.tick;
  step(a);
  for (const t of a.structures) t.due = Infinity;
  if (settle) step(a, settle);
}

void test('every twist runs in a fight, and its drawback shrinks with the grade after gear', () => {
  for (const twist of twists) {
    site(twist.defense, twist.id, (a) => {
      for (const dx of [-3, -2, -1.5, -7, -12, 2]) foe(a, dx);
      const [t] = a.structures;
      t.view.maxHp = 1e6;
      t.view.hp = 5e5;
      step(a, 400, true);
      assert.ok(t.view.activated, twist.name + ' activated');
      if (!defenses[twist.defense].support) assert.ok(t.view.damage > 0, twist.name + ' dealt damage');
    });
    for (const trait of ['power', 'rate', 'reach', 'health'] as const) {
      const scales = [1, 3, 5].map((grade) => twistScale({ id: twist.id, grade }, trait));
      if (twist.drawback[trait]) assert.ok(scales[0] < scales[1] && scales[1] < scales[2], twist.name);
    }
  }
});
void test('a drawback applies to the placed defense, its range preview and its upgrade quote', () => {
  const quote = (twist?: number) => {
    let result = { power: 0, ticks: 0, range: 0, maxHp: 0 };
    let preview = 0;
    let shown: number | undefined;
    site(DefenseId.IronWall, twist, (a, m) => {
      const [t] = a.structures;
      result = { ...upgradePreview(t)!.current };
      preview = m.data.placement?.[0]?.range ?? t.view.range;
      shown = t.view.twist;
    });
    return { ...result, preview, shown };
  };
  const plain = quote();
  assert.equal(plain.shown, undefined);
  const sturdy = quote(TwistId.LastStand);
  assert.equal(sturdy.shown, TwistId.LastStand);
  assert.equal(
    sturdy.maxHp,
    Math.round(plain.maxHp * twistScale({ id: TwistId.LastStand, grade: 5 }, 'health')),
  );
  assert.ok(quote(TwistId.BatteringWall).power < plain.power * 0.8);
});
void test('Last stand holds one fatal blow per wave', () => {
  site(DefenseId.IronWall, TwistId.LastStand, (a) => {
    const [t] = a.structures;
    hurtTower(a, t, 1e5);
    assert.equal(t.view.hp, Math.ceil(t.view.maxHp * twistRules.standHealth));
    a.world.wave++;
    hurtTower(a, t, 1e5);
    assert.ok(t.view.hp > 0);
    hurtTower(a, t, 1e5);
    assert.equal(t.view.hp, 0);
  });
});
void test('a shove walks a foe back up its road, skips bosses and flyers, and cannot repeat at once', () => {
  site(DefenseId.IronWall, undefined, (a) => {
    const e = foe(a, 8);
    const x = e.view.x;
    assert.ok(shoveBack(a, e, 3));
    assert.ok(Math.abs(x - e.view.x - 3) < 0.4, 'moved ' + (x - e.view.x));
    assert.equal(shoveBack(a, e, 3), false);
    const elite = foe(a, 8, EnemyId.Grunt, true);
    shoveBack(a, elite, 3);
    assert.ok(Math.abs(x - elite.view.x - 1.5) < 0.4);
    const boss = spawn(a, 0, 0, 0, false, point(road.x + 8, road.z));
    assert.equal(shoveBack(a, boss, 3), false);
    // A long shove follows the corner instead of cutting across the field.
    const far = foe(a, -7);
    assert.ok(shoveBack(a, far, 8));
    assert.ok(far.view.z < 12.5, 'around the bend, z ' + far.view.z);
    assert.ok(a.nav.height(far.view.x, far.view.z) >= 0);
  });
});
void test('stacked stuns from twists leave a foe free to walk', () => {
  site(
    DefenseId.CeilingVolley,
    TwistId.FallingStones,
    (a) => {
      const e = foe(a, 0);
      let stunned = 0;
      for (let i = 0; i < 300; i++) {
        e.view.x = road.x;
        step(a, 1, true);
        if (e.stunned) stunned++;
      }
      assert.ok(stunned > 0 && stunned < 300 * 0.3, stunned + ' of 300 ticks stunned');
    },
    3,
  );
});
void test('cannon twists: bomblets blast after the shell, and a rolling ball strikes a whole line', () => {
  site(DefenseId.SiegeCannon, TwistId.ClusterShell, (a) => {
    foe(a, -6);
    const blasts = new Set<number>();
    fire(a);
    for (let i = 0; i < 40; i++) {
      step(a);
      for (const f of a.world.effects) if (f.kind === 'explosion') blasts.add(f.id);
    }
    assert.equal(blasts.size, 1 + twistRules.bomblets);
  });
  const hits = (twist?: number) => {
    let struck = 0;
    site(DefenseId.SiegeCannon, twist, (a) => {
      const line = [-5, -7.5].map((dx) => foe(a, dx));
      const last = a.foes.length;
      fire(a, 40);
      assert.equal(a.foes.length, last);
      struck = line.filter((e) => e.view.hp < e.view.maxHp).length;
      if (twist !== undefined) {
        const [loss] = line.map((e) => e.view.maxHp - e.view.hp);
        assert.ok(loss > 0);
        assert.equal(a.shells.length, 0);
      }
    });
    return struck;
  };
  assert.equal(hits(TwistId.RollingBall), 2);
});
void test('Capacitor charges while idle and spends its charges in a burst', () => {
  const shots = (twist?: number) => {
    let count = 0;
    site(DefenseId.LightningSpire, twist, (a) => {
      step(a, 400);
      foe(a, -3);
      let last = 0;
      for (let i = 0; i < 60; i++) {
        step(a);
        const now = a.structures[0].view.activated ?? 0;
        if (now !== last) count++;
        last = now;
      }
    });
    return count;
  };
  assert.ok(shots(TwistId.Capacitor) >= shots() + 3);
});
void test('Spotter marks for heroes only', () => {
  site(DefenseId.BoltTurret, TwistId.Spotter, (a) => {
    const e = foe(a, -5);
    for (let i = 0; i < twistRules.spotEvery - 1; i++) fire(a, 12);
    assert.equal(e.spotted, 0);
    fire(a, 12);
    assert.ok(e.spotted > 0);
    assert.equal(e.marked, 0);
  });
});
void test('aimed twists pick their own targets', () => {
  site(DefenseId.Snare, TwistId.BearTrap, (a) => {
    const small = foe(a, 1);
    const big = foe(a, -1);
    big.view.maxHp *= 2;
    fire(a);
    assert.ok(big.rooted > twistRules.bearRoot * 30 - 5);
    assert.equal(small.view.hp, small.view.maxHp);
  });
  site(DefenseId.Snare, TwistId.SkyNet, (a) => {
    const flyer = foe(a, 1, EnemyId.Wyvern);
    assert.ok(flyer.view.flying);
    fire(a);
    assert.ok(flyer.view.hp < flyer.view.maxHp && flyer.slow > 0);
  });
  site(DefenseId.GraveGate, TwistId.BacklineAmbush, (a) => {
    const front = foe(a, 5);
    const rear = foe(a, -7);
    fire(a);
    assert.equal(front.view.hp, front.view.maxHp);
    assert.ok(rear.view.hp < rear.view.maxHp);
  });
  site(DefenseId.PrismBeam, TwistId.SplitPrism, (a) => {
    const pack = [-4, -5, -6, -7].map((dx) => foe(a, dx));
    fire(a);
    assert.equal(pack.filter((e) => e.view.hp < e.view.maxHp).length, twistRules.splitTargets);
  });
});
void test('Grudge turns the damage it took into a bigger final blast', () => {
  const blast = (healed: number) => {
    let loss = 0;
    site(DefenseId.Decoy, TwistId.Grudge, (a) => {
      const e = foe(a, 2);
      const [t] = a.structures;
      for (let i = 0; i < healed; i++) {
        hurtTower(a, t, t.view.hp - 1);
        t.view.hp = t.view.maxHp;
      }
      hurtTower(a, t, t.view.hp);
      loss = e.view.maxHp - e.view.hp;
    });
    return loss;
  };
  const once = blast(0);
  assert.ok(once > 0);
  assert.ok(blast(1) > once * 1.5);
  assert.ok(blast(9) <= once * (twistRules.grudgeMax / twistRules.grudgeShare) * 1.7);
});
void test('support twists help the right friend', () => {
  site(
    DefenseId.RepairStation,
    TwistId.EmergencyCrew,
    (a, m) => {
      const [, hurt] = a.structures;
      hurt.view.hp = Math.round(hurt.view.maxHp * 0.3);
      const h = active(m);
      h.hp = Math.round(h.maxHp * 0.8);
      const before = hurt.view.hp;
      a.structures[1].due = Infinity;
      a.structures[0].due = a.tick;
      step(a);
      assert.ok(hurt.view.hp > before);
      assert.equal(h.hp, Math.round(h.maxHp * 0.8));
    },
    2,
  );
  site(DefenseId.SoulLantern, TwistId.SoulJar, (a, m) => {
    foe(a, -3);
    const h = active(m);
    for (let i = 0; i < 6; i++) fire(a, 2);
    const stored = a.structures[0].tally!;
    assert.ok(stored > 20 && stored <= twistRules.jarMax);
    h.hp = 5;
    a.foes[0].view.hp = 0;
    a.sweep();
    fire(a);
    assert.ok(h.hp > 20);
  });
  site(DefenseId.BoneGuard, TwistId.GraveFeast, (a) => {
    const [t] = a.structures;
    t.view.hp = 100;
    const e: EnemyState = foe(a, -2);
    e.view.hp = 1;
    fire(a);
    assert.equal(a.foes.length, 0);
    assert.ok(t.view.hp > 100 + t.view.maxHp * 0.07);
  });
});
void test('gas twists: contagion infects the neighbours of the dead, miasma leaves an ignitable cloud', () => {
  site(DefenseId.PoisonVent, TwistId.Contagion, (a) => {
    const dying = foe(a, -2);
    fire(a);
    assert.ok(dying.poison > 0);
    const near = foe(a, -5);
    assert.equal(near.poison, 0);
    dying.view.hp = 1;
    fire(a);
    assert.ok(near.poison > 0);
  });
  site(DefenseId.PoisonVent, TwistId.CreepingMiasma, (a) => {
    foe(a, -2);
    for (let i = 0; i < twistRules.miasmaEvery; i++) fire(a);
    assert.equal(a.zones.filter((z) => z.kind === 'gas').length, 1);
  });
});
void test('Daisy chain sets each nearby mine off early once, then lets it rest', () => {
  site(
    DefenseId.VolatileMine,
    TwistId.DaisyChain,
    (a) => {
      foe(a, 0);
      foe(a, 3);
      const [one, two] = a.structures;
      one.due = a.tick;
      two.due = a.tick + 500;
      let blasts = 0;
      let last = two.view.activated;
      for (let i = 0; i < 60; i++) {
        step(a);
        if (two.view.activated !== last) blasts++;
        last = two.view.activated;
      }
      assert.equal(blasts, 1);
    },
    2,
  );
});
void test('a loadout cannot carry a twist of another defense', () => {
  const a = new Arena(config());
  const hero = basicHero();
  hero.defenses[0] = { id: DefenseId.Mortar, twist: { id: TwistId.Harpoon, grade: 5 } };
  assert.throws(() => addPlayer(a, 'x', 'X', [hero]), /Invalid loadout/);
  a.dispose();
});
