import test from 'node:test';
import assert from 'node:assert/strict';
import { enemies, maps } from '../packages/content';
import { impactOf, packImpact } from '../packages/content/impact';
import { point, floorAt } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { reveal } from '../packages/sim/abilities';
import { active, Arena, at, centerOf, type Member } from '../packages/sim/arena';
import { mountPoint, validatePlacement } from '../packages/sim/build';
import { control, damageZone, expose, hit, originAttack } from '../packages/sim/damage';
import { build, runDefenses } from '../packages/sim/defenses';
import {
  bossImpact,
  bossTell,
  hazard,
  phases,
  setState,
  tickMap,
  tickZones,
  useControl,
} from '../packages/sim/encounters';
import { advanceLifts } from '../packages/sim/lifts';
import { liftTicks } from '../packages/content/lifts';
import { dist2, distance2 } from '../packages/sim/move';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { projectiles } from '../packages/sim/weapons';
import { basicHero, config } from './sim.fixture';

await initPhysics();
function arena(map: number, run: (a: Arena, m: Member) => void) {
  const a = new Arena(config({ map }));
  try {
    const m = addPlayer(a, 'player', 'Player', [basicHero()]);
    a.world.phase = 'combat';
    Object.assign(m.view, point(0, -8));
    run(a, m);
  } finally {
    a.dispose();
  }
}
function strike(m: Member, element = 0) {
  return originAttack(m, 'weapon', { id: 0, stats: { crit: -100 } }, element, m.view);
}
function tick(a: Arena, n = 1, foes = true) {
  for (let i = 0; i < n; i++) {
    a.world.tick++;
    for (const action of a.delayed) if (action.at <= a.tick) action.run();
    a.delayed = a.delayed.filter((d) => d.at > a.tick);
    tickZones(a);
    projectiles(a);
    if (foes) runEnemies(a);
    a.sweep();
  }
}

void test('impact packing covers every enemy, boss, weapon and indirect source with bounded angular error', () => {
  for (let family = 0; family <= 30; family++)
    for (let source = 0; source < 19; source++) {
      const yaw = (family * Math.PI) / 15 - Math.PI;
      const pitch = (source * Math.PI) / 18 - Math.PI / 2;
      const value = {
        kind: family < 21 ? family : -1,
        boss: family < 21 ? -1 : family - 21,
        source:
          source < 15
            ? ('weapon' as const)
            : (['defense', 'spell', 'pet', 'environment'] as const)[source - 15],
        weapon: source < 15 ? source : -1,
        yaw,
        pitch,
        guard: !!(family & 1),
        weak: !!(family & 2),
        broken: !!(family & 4),
        interrupt: !!(family & 8),
        lethal: !!(family & 16),
      };
      const impact = packImpact(value);
      assert.ok(impact >= 0 && impact < 2 ** 30);
      const result = impactOf({ impact })!;
      const { surface, ...fields } = result;
      assert.deepEqual({ ...fields, yaw, pitch }, value);
      assert.ok(Math.abs(Math.cos(result.yaw - yaw) - 1) < 0.0001);
      assert.ok(Math.abs(result.pitch - pitch) < 0.013);
      if (value.guard) assert.equal(surface, 'shield');
    }
});

void test('windup interruption and a killing blow retire only their own red telegraphs', () => {
  arena(0, (a, m) => {
    const first = spawn(a, 1, 0, -1, false, point(0, -6.8));
    const second = spawn(a, 1, 0, -1, false, point(1, -6.8));
    tick(a);
    const slam = first.warning,
      other = second.warning;
    assert.ok(slam && other && slam.kind === 'wedge' && other.kind === 'wedge');
    hit(a, strike(m), first, 24, 0, true);
    const impact = a.world.effects.find((x) => x.victim === first.view.id)!;
    assert.ok(impactOf(impact)?.interrupt);
    tick(a);
    assert.ok(!a.world.effects.includes(slam) && a.world.effects.includes(other));
    hit(a, originAttack(m, 'pet', { id: 4 }, 4, m.view), second, 5000);
    const death = a.world.effects.find((x) => x.kind === 'death')!;
    assert.equal(impactOf(death)?.source, 'pet');
    assert.equal(impactOf(death)?.weapon, -1);
    tick(a);
    assert.ok(!a.world.effects.includes(other));
    assert.ok(a.world.effects.includes(death));
  });
});

void test('shield effects match physical facing and part loss, not an unrelated critical or flank', () => {
  arena(0, (a, m) => {
    const e = spawn(a, 8, 0, -1, false, point(0, -5));
    e.view.yaw = Math.PI;
    hit(a, strike(m), e, 25);
    const front = impactOf(a.world.effects.at(-1)!)!;
    assert.ok(front.guard && !front.broken);
    assert.equal(front.surface, 'shield');
    hit(a, { ...strike(m), origin: point(0, -3) }, e, 12);
    const flank = impactOf(a.world.effects.at(-1)!)!;
    assert.ok(!flank.guard && !flank.broken);
    assert.equal(flank.surface, 'armor');
    e.view.part = 1;
    hit(a, { ...strike(m), source: 'defense' }, e, 25);
    const broken = impactOf(a.world.effects.at(-1)!)!;
    assert.ok(broken.guard && broken.broken);
    assert.equal(broken.source, 'defense');
    assert.equal(broken.weapon, -1);
  });
});

for (const map of [0, 6]) {
  void test(maps[map].boss + ' approaches from the gate and lands clear of the Heartstone', () => {
    arena(map, (a, m) => {
      const lane = maps[map].waves % a.scene.lanes.length;
      const core = a.world.objectives[a.scene.routes[lane]];
      const boss = spawn(a, -1, lane, map);
      const v = boss.view;
      assert.equal(distance2(v, a.scene.lanes[lane][0]), 0);
      a.world.bossIntro = 0;
      // Exercise both the fallback objective and a defender standing beside it.
      if (map === 0) m.view.state = 'down';
      else Object.assign(m.view, at(core), { x: core.x + 1 });
      for (let i = 0; i < 2400 && !v.tell; i++) tick(a);
      assert.ok(v.tell && boss.casts === 1);
      assert.ok(distance2(v, boss.target) <= 14 ** 2, 'no cross-map charge or dive');
      assert.equal(core.hp, core.maxHp);
      tick(a, v.tell);
      assert.ok(core.hp < core.maxHp, 'the marked area still takes damage');
      assert.ok(distance2(v, core) >= (1.7 + maps[map].radius) ** 2);
      assert.ok(distance2(v, core) <= (boss.reach + 1) ** 2);
      assert.ok(!a.nav.blocked(v.x, v.z));
    });
  });

  void test(maps[map].boss + ' can still strike a marked hero at 14 metres', () => {
    arena(map, (a, m) => {
      const boss = spawn(a, -1, 0, map, false, point(-8, -6));
      a.world.bossIntro = 0;
      bossTell(a, boss, point(6.01, -6));
      assert.equal(boss.view.tell, 0);
      assert.equal(boss.casts, 0);
      Object.assign(m.view, point(6, -6));
      bossTell(a, boss, m.view);
      assert.ok(boss.view.tell > 0);
      const mark = at(m.view);
      m.view.x += 8;
      tick(a, boss.view.tell);
      assert.equal(dist2(boss.view, mark), 0);
      assert.equal(active(m).hp, active(m).maxHp, 'moving out of the warning avoids the hit');
    });
  });
}

void test('boss warning follows a stagger, exposure and a phase transition', () => {
  arena(7, (a, m) => {
    const b = spawn(a, -1, 0, 7, false, point(0, -5));
    a.world.bossIntro = 0;
    bossTell(a, b, m.view);
    const first = b.warning!;
    assert.equal(first.text, 'Alignment');
    const delay = b.view.tell;
    control(a, strike(m), b, 30);
    tick(a, 3);
    assert.equal(b.view.tell, delay);
    assert.equal(first.end, a.tick + delay);
    expose(a, b, 180);
    tick(a);
    assert.ok(!a.world.effects.includes(first));
    bossTell(a, b, m.view);
    const second = b.warning!;
    b.view.hp = Math.floor(b.view.maxHp * 0.75);
    tick(a);
    assert.equal(b.view.phase, 1);
    assert.ok(!a.world.effects.includes(second) && !b.view.tell);
  });
});

void test('all twenty enemy roles express their attack, tell, counterplay or aura in simulation', () => {
  for (const { kind: id, name } of enemies)
    arena(0, (a, m) => {
      const site = id === 12 ? undefined : id === 10 ? point(0, -3) : point(0, -6.8);
      const enemy = spawn(a, id, 0, -1, false, site);
      const v = enemy.view;
      enemy.ability = 0;
      const h = active(m);
      const hp = h.hp;
      const ally = () => {
        const e = spawn(a, 0, 0, -1, false, point(1, -5));
        e.cd = 180;
        return e;
      };
      switch (id) {
        case 0:
          tick(a);
          assert.ok(v.tell > 0);
          tick(a, v.tell);
          assert.equal(hp - h.hp, enemy.attack);
          break;
        case 1:
          tick(a);
          assert.equal(enemy.purpose, 'Slam');
          hit(a, strike(m), enemy, 25, 0, true);
          assert.ok(enemy.stunned && !v.tell);
          tick(a, 36);
          assert.equal(h.hp, hp);
          break;
        case 2: {
          tick(a);
          assert.equal(enemy.purpose, 'Ambush');
          const mark = at(enemy.target);
          m.view.x = 6;
          tick(a, v.tell);
          assert.equal(h.hp, hp, 'marked lunges can be dodged');
          assert.equal(dist2(v, mark), 0);
          break;
        }
        case 3:
          assert.equal(
            build(a, m, { type: 'place', requestId: 'place', slot: 0, ...point(2, -6), yaw: 0 }),
            null,
          );
          tick(a);
          assert.equal(enemy.purpose, 'Disable');
          tick(a, v.tell);
          assert.ok(a.structures[0].view.disabled > 0);
          break;
        case 4: {
          const wounded = ally();
          wounded.view.hp = 35;
          tick(a);
          assert.equal(enemy.purpose, 'Heal');
          tick(a, v.tell);
          assert.ok(wounded.view.hp > 35);
          break;
        }
        case 5: {
          hit(a, strike(m), ally(), 400);
          assert.equal(a.zones[0].kind, 'corpse');
          tick(a);
          assert.equal(enemy.purpose, 'Raise');
          tick(a, v.tell + 1);
          assert.ok(a.foes.some((e) => e.bonusSpawn));
          break;
        }
        case 6:
          assert.ok(v.hidden);
          a.world.tick = 23;
          tick(a);
          assert.ok(a.world.effects.some((f) => f.text === 'Burrow'));
          reveal(enemy, 90);
          tick(a);
          assert.equal(v.hidden, false);
          break;
        case 7:
          tick(a);
          assert.ok(v.flying && v.y > 2 && v.tell);
          tick(a, v.tell);
          assert.ok(a.shells[0]?.view.hostile);
          tick(a, 15);
          assert.ok(h.hp < hp);
          break;
        case 8: {
          v.yaw = Math.PI;
          const front = hit(a, strike(m), enemy, 36);
          const flank = hit(a, { ...strike(m), origin: point(0, -3) }, enemy, 36);
          assert.ok(front * 4 < flank);
          break;
        }
        case 9:
          a.world.tick = 49;
          tick(a);
          assert.ok(v.hidden && a.world.effects.some((f) => f.kind === 'loot' && f.hostile));
          reveal(enemy, 36);
          tick(a);
          assert.equal(v.hidden, false);
          break;
        case 10:
          tick(a);
          assert.equal(enemy.purpose, 'Mortar');
          tick(a, v.tell);
          assert.ok(a.world.objectives[0].hp < a.world.objectives[0].maxHp);
          break;
        case 11:
          tick(a);
          assert.equal(enemy.purpose, 'Gate');
          tick(a, v.tell);
          assert.equal(a.zones[0].kind, 'portal');
          damageZone(a, strike(m), a.zones[0], 110);
          tick(a, 65);
          assert.equal(a.foes.length, 1);
          break;
        case 12: {
          const start = at(v);
          tick(a);
          const burst = dist2(start, v);
          a.world.tick = 49;
          const middle = at(v);
          tick(a);
          assert.ok(burst > 2 * dist2(middle, v));
          break;
        }
        case 13:
          tick(a);
          assert.equal(enemy.purpose, 'Frost');
          tick(a, v.tell);
          assert.ok(m.slow > 0 && h.hp < hp);
          break;
        case 14:
          tick(a);
          assert.equal(enemy.purpose, 'Burst');
          tick(a, v.tell);
          assert.ok(!a.foes.length && h.hp < hp);
          break;
        case 15: {
          const friend = ally();
          a.world.tick = 17;
          tick(a);
          assert.ok(friend.aid > 0);
          break;
        }
        case 16: {
          tick(a);
          const shield = hit(a, strike(m), enemy, 31);
          a.world.tick = 70;
          tick(a);
          assert.ok(hit(a, strike(m), enemy, 31) > shield * 3);
          break;
        }
        case 17: {
          const body = hit(a, strike(m), enemy, 35);
          const joint = hit(a, strike(m), enemy, 35, 0, true);
          assert.ok(body * 2 < joint && v.part < v.maxPart);
          break;
        }
        case 18:
          v.hp -= 60;
          tick(a);
          assert.equal(enemy.purpose, 'Drain');
          tick(a, v.tell);
          assert.ok(v.hp > v.maxHp - 60 && h.hp < hp);
          break;
        case 19: {
          const friend = ally();
          tick(a);
          assert.equal(enemy.purpose, 'Thunder');
          tick(a, v.tell);
          assert.ok(friend.aid > 0 && h.hp < hp);
          break;
        }
        default:
          assert.fail('Unexercised enemy role ' + name);
      }
    });
});

void test('all ten boss encounters survive burst damage until each phase and accept their regional counter', () => {
  for (const [id, map] of maps.entries())
    arena(id, (a, m) => {
      const boss = spawn(a, -1, 0, id, false, point(-2, -4));
      const v = boss.view;
      const power = v.maxHp * 100;
      const strength = boss.attack;
      assert.equal(hit(a, strike(m), boss, power), 0, map.boss + ' protected entrance');
      a.world.bossIntro = 0;
      if (id === 0) {
        v.yaw = Math.PI;
        const front = hit(a, { ...strike(m), origin: point(-2, -8) }, boss, 100);
        const rear = hit(a, { ...strike(m), origin: point(-2, -2) }, boss, 100);
        assert.ok(rear > front * 4);
      }
      for (let i = 1; i <= 3; i++) {
        const hp = v.hp;
        hit(a, strike(m), boss, power);
        assert.equal(v.hp, Math.floor(v.maxHp * (1 - 0.25 * i)), map.boss + ' phase lock');
        assert.ok(v.hp < hp);
        phases(a, boss);
        assert.equal(v.phase, i);
        if (i === 1)
          assert.ok(a.foes.filter((x) => x.bonusSpawn).length >= 3, map.boss + ' reinforcement phase');
        if (i === 2) {
          bossTell(a, boss, m.view);
          assert.ok(v.tell >= 48 && a.world.effects.some((f) => f.hostile && f.text === boss.purpose));
          if ([1, 4, 8].includes(id)) {
            const wards = a.zones.filter((z) => z.owner === boss && z.hp > 0);
            assert.ok(v.shield && wards.length > 0);
            for (const ward of wards) {
              if (id === 1) damageZone(a, strike(m, 1), ward, Math.ceil(ward.hp * 0.25));
              else damageZone(a, strike(m), ward, ward.hp);
            }
            assert.ok(wards.every((z) => z.hp <= 0));
          } else if (id !== 0) {
            useControl(a, m, 0);
            if (id === 6) assert.equal(v.flying, false);
            if (id === 9) assert.ok(a.zones.every((z) => z.effect.end <= a.tick));
          }
          if (id !== 0) assert.ok(boss.exposed > 0 && !v.shield && !v.tell, map.boss + ' counter');
        }
      }
      assert.ok(boss.attack > strength && v.part === 0);
      hit(a, strike(m), boss, power);
      assert.equal(v.hp, 0);
      assert.deepEqual(m.earn.bosses, [id]);
      assert.ok(m.data.drops.some((d) => d.loot.boss === id));
    });
});

void test('a single beam damages each stacked ally once, with a separate impact radius', () => {
  for (const map of [3, 5])
    arena(map, (a, m) => {
      const crew = [m, ...[1, 2, 3].map((i) => addPlayer(a, 'ally-' + i, 'Ally', [basicHero()]))];
      for (const ally of crew) {
        Object.assign(ally.view, point(0, -4));
        ally.invuln = 0;
      }
      Object.assign(crew[3].view, point(8, -4));
      const boss = spawn(a, -1, 0, map, false, point(-8, -4));
      boss.target = point(8, -4);
      bossImpact(a, boss);
      for (const [i, ally] of crew.entries()) {
        const h = active(ally);
        assert.equal(h.maxHp - h.hp, Math.round(boss.attack * (i === 3 ? 1.2 : 0.7)));
      }
    });
});

void test('destroying a marked anchor cancels its pending eruption', () => {
  arena(4, (a, m) => {
    const boss = spawn(a, -1, 0, 4, false, point(0, 0));
    hazard(a, boss, 'anchor', m.view, 180, 120);
    const z = a.zones[0];
    a.world.tick = z.due;
    tickZones(a);
    assert.ok(a.delayed.length);
    damageZone(a, strike(m), z, 160);
    tick(a, 30, false);
    assert.equal(active(m).hp, active(m).maxHp);
    assert.equal(m.slow, 0);
  });
});

void test('a portal on a roof and a raised corpse over water project to accessible ground', () => {
  arena(0, (a, m) => {
    const necro = spawn(a, 5, 0, -1, false, point(0, -2));
    const wyvern = spawn(a, 7, 0, -1, false, point(0, 1.35));
    hit(a, strike(m), wyvern, 500);
    hazard(a, necro, 'portal', point(0, 13, 3.8), 180, 120);
    assert.equal(a.zones.length, 2);
    for (const z of a.zones) assert.ok(!a.nav.blocked(z.effect.x, z.effect.z));
    tick(a, 93, false);
    const extra = a.foes.filter((e) => e.bonusSpawn);
    assert.equal(extra.length, 2);
    for (const e of extra) assert.ok(!a.nav.blocked(e.view.x, e.view.z));
  });
});

void test('grid snapping follows inclined floors and wall-mounted turrets fire out of the support plane', () => {
  arena(0, (a, m) => {
    a.world.phase = 'prep';
    const input = { surface: 'wall' as const, ...point(0.24, 11.5, 1.6) };
    const raw = { ...input, slot: 0, yaw: 0 };
    assert.match(validatePlacement(a.scene, a.world, m.view, raw)!, /away from the wall/);
    const face = mountPoint(a.scene, input, 0, true);
    assert.equal(face.x, 0);
    assert.equal(face.z, input.z);
    assert.ok(Math.cos(face.yaw) < -0.99);
    assert.equal(build(a, m, { type: 'place', requestId: 'place', slot: 0, ...face, surface: 'wall' }), null);
    const e = spawn(a, 0, 0, -1, false, point(0, 9));
    a.world.phase = 'combat';
    a.world.tick = 10;
    runDefenses(a);
    assert.equal(e.view.hp, e.view.maxHp, 'the bolt is still in the air');
    tick(a, 4, false);
    assert.ok(e.view.hp < e.view.maxHp);
    const ramp = a.scene.solids.find((s) => s.approach === 'steps')!;
    const z = Math.floor(ramp.z) + 0.23;
    const surface = mountPoint(
      a.scene,
      { surface: 'ground', ...point(ramp.x, z, floorAt(ramp, ramp.x, z)) },
      0.45,
      true,
    );
    assert.equal(surface.y, floorAt(ramp, surface.x, surface.z));
    a.world.phase = 'prep';
    assert.equal(validatePlacement(a.scene, a.world, m.view, { slot: 0, ...surface }), null);
  });
});

void test('switches may neither strand ceiling mounts nor grow temporary ice through placed defenses', () => {
  arena(1, (a) => {
    setState(a, 1);
    a.world.phase = 'prep';
    const hunter = addPlayer(a, 'hunter', 'Hunter', [basicHero(3)]);
    const x = { slot: 2, surface: 'ceiling' as const, yaw: 0, ...point(-14, 6, 3.95) };
    assert.match(validatePlacement(a.scene, a.world, hunter.view, x)!, /permanent/);
    assert.equal(a.world.du, 49);
  });
  arena(4, (a, m) => {
    setState(a, 1);
    a.world.phase = 'prep';
    const x = { slot: 0, yaw: 0, ...point(10, 6) };
    assert.match(validatePlacement(a.scene, a.world, m.view, x)!, /permanent/);
  });
});

void test('environment timing includes wet chains, cart impact warnings, lens reveal and lift transport', () => {
  arena(2, (a, m) => {
    const e = spawn(a, 0, 0, -1, false, point(7, 1));
    const f = spawn(a, 0, 0, -1, false, point(4, 1));
    tickMap(a);
    assert.ok(e.wet);
    useControl(a, m, 0);
    a.waveTime = 65;
    tickMap(a);
    assert.ok(e.view.hp < e.view.maxHp && f.view.hp < f.view.maxHp);
  });
  arena(3, (a) => {
    const e = spawn(a, 1, 0, -1, false, point(-10, -5));
    a.waveTime = 1;
    tickMap(a);
    tick(a, 33, false);
    assert.equal(e.view.hp, e.view.maxHp);
    tick(a, 1, false);
    assert.ok(e.view.hp < e.view.maxHp && e.stunned > 0);
  });
  arena(7, (a) => {
    const e = spawn(a, 2, 0, -1, false, point(-3, -8));
    assert.ok(e.view.hidden);
    tickMap(a);
    tick(a);
    assert.ok(!e.view.hidden);
  });
  arena(8, (a, m) => {
    const lift = a.scene.solids.find((s) => s.kind === 'lift' && s.h < 1)!;
    Object.assign(m.view, point(lift.x, lift.z, lift.h));
    a.waveTime = 330;
    tickMap(a);
    assert.match(a.world.notice, /Lifts/);
    a.waveTime = 480;
    tickMap(a);
    assert.equal(m.view.y, 0.45);
    for (let i = 0; i < liftTicks; i++) {
      const prior: number = m.view.y;
      advanceLifts(a);
      assert.ok(m.view.y > prior && m.view.y - prior < 0.24);
      const hit = a.physics.trace(point(lift.x, lift.z, 7), point(0, 0, -1), 8);
      assert.ok(hit && Math.abs(hit.point.y - m.view.y) < 0.001);
    }
    assert.equal(m.view.y, 5);
    assert.equal(a.world.liftStep, undefined);
  });
});

void test('a Saboteur descends the Keep ramp to fire past its lip instead of shooting into the wall', () => {
  const a = new Arena(config({ seed: 1789 }));
  try {
    const m = addPlayer(a, 'm', 'Engineer', [basicHero()]);
    a.world.phase = 'combat';
    Object.assign(m.view, point(-6.09, 9.046));
    const x = -8.632,
      z = 11.006;
    const e = spawn(a, 3, 0, -1, false, point(x, z, a.nav.height(x, z)));
    assert.ok(a.scene.lanes[0][e.waypoint].z < z, 'summon heads downhill');
    const clear = () => a.physics.clear(centerOf(e.view), at(m.view, 0.6));
    assert.equal(clear(), false);
    for (let i = 0; i < 300 && !e.view.tell; i++) {
      a.world.tick++;
      runEnemies(a);
    }
    assert.ok(e.view.z < z - 0.8);
    assert.ok(e.view.tell > 0);
    assert.equal(clear(), true);
    assert.equal(e.aimId, 'core');
    assert.ok(a.physics.clear(centerOf(e.view), at(a.world.objectives[0], 0.6)));
    assert.equal(e.purpose, 'Volley');
  } finally {
    a.dispose();
  }
});

void test('unstable Nexus portals reinforce an active wave without sustaining it after the last scheduled enemy', () => {
  const a = new Arena(config({ map: 9 }));
  try {
    a.world.phase = 'combat';
    a.waveTime = 270;
    assert.equal(a.world.state, 1);
    a.world.toSpawn = 0;
    spawn(a, 0, 0, -1, false, undefined, true);
    tickMap(a);
    assert.ok(!a.world.effects.some((e) => e.text === 'Unstable route'));
    spawn(a, 0, 1);
    a.waveTime += 270;
    tickMap(a);
    const breach = a.world.effects.find((e) => e.text === 'Unstable route');
    assert.ok(breach);
    assert.equal(Math.max(Math.abs(breach.x), Math.abs(breach.z)), 45);
  } finally {
    a.dispose();
  }
});
