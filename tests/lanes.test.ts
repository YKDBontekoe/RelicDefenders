import test from 'node:test';
import assert from 'node:assert/strict';
import { castle } from '../packages/content/castle';
import { FacilityId, maps, ModeId, RegionId } from '../packages/content';
import { approachHeight, beneath, groundAt, layout, point, waterAt } from '../packages/content/layout';
import { initPhysics, Mission } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { runEnemies } from '../packages/sim/ai';
import { spawn } from '../packages/sim/spawn';
import { addPlayer } from '../packages/sim/party';
import { bodyAt, move, distance2 } from '../packages/sim/move';
import { config, basicHero, commands } from './sim.fixture';
import { setState } from '../packages/sim/encounters';
import { Navigation } from '../packages/sim/navigation';
import { random } from '../packages/content/random';
import { decorationIssue } from '../packages/progression';
import { fixture } from './progress.fixture';

await initPhysics();
void test('Wyverns and Wisps clear raised roofs and find an open shot at their assigned core', () => {
  for (const [map, zone] of maps.entries()) {
    const a = new Arena(config({ map, seed: 42 }));
    try {
      a.world.phase = 'combat';
      const flyers = a.scene.lanes.flatMap((_, lane) => [7, 16].map((kind) => spawn(a, kind, lane)));
      const pending = new Set(flyers);
      for (let i = 0; i < 950 && pending.size; i++) {
        a.world.tick++;
        runEnemies(a);
        for (const e of pending) {
          const v = e.view;
          assert.ok(v.y > groundAt(a.scene, v.x, v.z), zone.name + ' flew through scenery');
          if (e.aimId === 'core') pending.delete(e);
        }
      }
      assert.equal(pending.size, 0, zone.name + ' flyer failed to attack');
    } finally {
      a.dispose();
    }
  }
});
void test('a Wyvern climbs out of the Emberfall roof even with a nearby hero behind cover', () => {
  const a = new Arena(config({ seed: 42 }));
  try {
    a.world.phase = 'combat';
    const m = addPlayer(a, 'p', 'Engineer', [basicHero()]);
    Object.assign(m.view, point(-13.1, 4.2));
    const e = spawn(a, 7, 0, -1, false, point(-15.05, 3.56));
    for (let i = 0; i < 100; i++) {
      a.world.tick++;
      runEnemies(a);
      assert.ok(e.view.y > groundAt(a.scene, e.view.x, e.view.z));
    }
    assert.ok(e.view.x > -14.5);
  } finally {
    a.dispose();
  }
});
void test('stationary survivors remain vulnerable on roofs, stairs and in shallows across every region', () => {
  let goals = 0;
  for (const [map, zone] of maps.entries()) {
    const a = new Arena(config({ map, seed: 42, mode: 1 }));
    try {
      const m = addPlayer(a, 'hero', 'Survivor', [basicHero()]);
      a.world.phase = 'combat';
      const locations = [
        ...a.scene.solids,
        ...a.scene.water.map((w) =>
          point(w.x + (w.w > w.d ? w.w * 0.3 : 0), w.z + (w.d >= w.w ? w.d * 0.3 : 0)),
        ),
        ...a.scene.objectives,
      ];
      // These routes exercise the edge of a stair and the far side of the
      // Foundry aqueduct, where 1 m look-ahead used to make pursuers double back.
      if (map === 9) locations.push(point(18.437, 40.842));
      for (const { x, z } of locations) {
        const lane = map === 3 && x === -25 ? 3 : 0;
        const y = groundAt(a.scene, x, z);
        const h = m.view.deck[0];
        h.hp = h.maxHp;
        Object.assign(m.view, { x, y, z });
        const e = spawn(a, 0, lane);
        for (let i = 0; i < 2300 && h.hp === h.maxHp; i++) {
          a.world.tick++;
          runEnemies(a);
          a.sweep();
        }
        assert.ok(h.hp < h.maxHp, zone.name + ' pursuer failed at target ' + [x, y, z].join(', '));
        if (e.purpose === 'Breach') assert.ok(a.nav.blocked(x, z) || Math.abs(y - a.nav.height(x, z)) >= 2.8);
        e.view.hp = 0;
        a.sweep();
        goals++;
      }
    } finally {
      a.dispose();
    }
  }
  assert.ok(goals >= 180);
});
void test('Survival breaches warn before damaging a fixed position, allowing a dodge', () => {
  const a = new Arena(config({ mode: 1 }));
  try {
    const m = addPlayer(a, 'p', 'Hero', [basicHero()]);
    a.world.phase = 'combat';
    Object.assign(m.view, point(0, 1.35));
    const e = spawn(a, 0, 0, -1, false, point(0, -2));
    const step = () => {
      a.world.tick++;
      runEnemies(a);
      a.sweep();
    };
    for (let i = 0; i < 180 && !e.view.tell; i++) step();
    assert.equal(e.purpose, 'Breach');
    assert.ok(a.tick > 45);
    const warning = a.world.effects.find((f) => f.text === 'Breach');
    assert.ok(warning?.hostile && warning.kind === 'warn' && warning.end - a.tick > 30);
    m.view.x += 3.5;
    while (e.view.tell) step();
    assert.equal(m.view.deck[0].hp, m.view.deck[0].maxHp);
    assert.equal(e.target.x, 0);
  } finally {
    a.dispose();
  }
});
void test('the navigation index matches authored collision planes at fractional edges and throughout all map states', () => {
  const roll = random(1677);
  let samples = 0;
  for (let map = 0; map <= 10; map++) {
    for (let state = 0; state < (map === 9 ? 4 : map === 10 ? 1 : 2); state++) {
      const scene = layout(map, 267, state);
      const nav = new Navigation(scene);
      const check = (x: number, z: number) => {
        const height = approachHeight(scene, x, z);
        const blocked =
          scene.cutouts.some((q) => beneath(q, x, z, 0.38)) ||
          (!!waterAt(scene, x, z, 0.25) && height < 0.23) ||
          scene.solids.some(
            (s) => !s.approach && s.y < 1.6 && (s.h > 0.5 || s.kind === 'lift') && beneath(s, x, z, 0.38),
          );
        assert.equal(nav.height(x, z), height);
        assert.equal(nav.blocked(x, z), blocked);
        samples++;
      };
      for (let i = 0; i < 2000; i++) check((roll() * 2 - 1) * scene.bounds, (roll() * 2 - 1) * scene.bounds);
      for (const s of [...scene.solids, ...scene.water, ...scene.cutouts]) {
        check(s.x, s.z);
        for (const offset of [0, 0.25, 0.38])
          for (const sign of [-1, 1])
            for (const delta of [-1e-5, 0, 1e-5]) {
              check(s.x + sign * (s.w * 0.5 + offset + delta), s.z);
              check(s.x, s.z + sign * (s.d * 0.5 + offset + delta));
            }
      }
    }
  }
  assert.ok(samples > 50000);
});
void test('All ten maps have multi-directional gates, elevated approaches and crossings', () => {
  for (const [map, region] of maps.entries()) {
    const scene = layout(map);
    const dirs = new Set(
      scene.lanes.map(([p]) =>
        Math.abs(p.x) > Math.abs(p.z) ? 'side' + Math.sign(p.x) : 'end' + Math.sign(p.z),
      ),
    );
    assert.ok(dirs.size > 1, region.name + ' flanks');
    assert.ok(
      scene.lanes.some(([p]) => p.y >= 3),
      region.name + ' elevated portal',
    );
    for (const s of scene.solids.filter((s) => s.approach === 'crossing')) {
      assert.ok(waterAt(scene, s.x, s.z));
      assert.ok(s.h + s.y > waterAt(scene, s.x, s.z)!.y);
    }
  }
});
void test('Ground attackers reach their assigned Heartstone via stairs and bridges in every route state', () => {
  const failures: string[] = [];
  let traversed = 0;
  for (const [map, region] of maps.entries())
    for (const seed of [0, 256, 1789])
      for (const state of map === 9 ? [0, 1, 2, 3] : [0, 1]) {
        const a = new Arena(config({ map, seed }));
        try {
          setState(a, state);
          const s = a.scene;
          a.world.phase = 'combat';
          const crossings = new Set(s.solids.filter((s) => s.approach === 'crossing'));
          const visitors = s.lanes.map((_lane, i) => spawn(a, 0, i));
          const reached = new Set<number>();
          for (let i = 0; i < 1500 && reached.size < visitors.length; i++) {
            a.world.tick++;
            runEnemies(a);
            for (const [j, { view: v }] of visitors.entries()) {
              const target = s.objectives[s.routes[j]];
              if (distance2(v, target) < 3.6 ** 2) reached.add(j);
              assert.ok(Math.abs(v.y - approachHeight(s, v.x, v.z)) < 0.001, region.name + ' grounded');
              const water = waterAt(s, v.x, v.z);
              assert.ok(!water || v.y > water.y, region.name + ' crossed without swimming');
              for (const q of crossings) if (beneath(q, v.x, v.z, -0.5)) crossings.delete(q);
            }
          }
          for (const [j, e] of visitors.entries())
            if (!reached.has(j))
              failures.push(
                region.name +
                  ' ' +
                  seed +
                  ' state ' +
                  state +
                  ' lane ' +
                  j +
                  ' stuck at ' +
                  [e.view.x, e.view.y, e.view.z].map((n) => n.toFixed(2)).join(',') +
                  ' aiming for ' +
                  e.waypoint,
              );
          // Closing Emberfall's portcullis diverts the west column to the eastern bridge.
          if (map === 0 && state === 1) {
            assert.deepEqual(
              [...crossings].map((c) => c.x),
              [-7],
            );
            crossings.clear();
          }
          for (const q of crossings)
            failures.push(region.name + ' state ' + state + ' unused crossing at ' + q.x + ',' + q.z);
          traversed += visitors.length;
        } finally {
          a.dispose();
        }
      }
  console.log('Ground route trials', traversed);
  assert.deepEqual(failures, []);
});
void test('Stair and bridge heights agree with player motion, collision rays and build validation', () => {
  const game = new Mission(config());
  try {
    game.join('p', 'Engineer', [basicHero()]);
    const build = commands(game);
    const slot = { type: 'place' as const, slot: 0, yaw: 0 };
    assert.match(build('p', { ...slot, ...point(0, 1.35) })!, /dry land/);
    assert.match(build('p', { ...slot, ...point(7, 1.35) })!, /bridge/);
    assert.equal(build('p', { ...slot, ...point(7, 1.35, 0.42) }), null);
  } finally {
    game.dispose();
  }
  for (let map = 0; map < maps.length; map++) {
    const a = new Arena(config({ map }));
    try {
      for (const stair of a.scene.solids.filter((s) => s.approach === 'steps')) {
        const p = bodyAt(point(stair.x, stair.z - stair.d / 2 - 0.2));
        for (let i = 0; i < 70 && p.z < stair.z + stair.d / 2 + 0.42; i++)
          move(p, { seq: i, x: 0, z: 1, yaw: 0, pitch: 0 }, a.scene);
        assert.ok(p.y >= stair.h - 0.05 && p.grounded, maps[map].name + ' accessible landing');
        const hit = a.physics.trace(point(stair.x, stair.z, 14), point(0, 0, -1), 16);
        assert.ok(hit && Math.abs(hit.point.y - stair.h / 2) < 0.01);
      }
    } finally {
      a.dispose();
    }
  }
});

void test('all fortress interiors admit heroes, stop projectiles and check decoration footprints', () => {
  const a = new Arena(config({ map: 10, mode: 7 }));
  try {
    const { p } = fixture();
    const decor = (x: number, z: number, y = 0) =>
      decorationIssue(p, { x, z, y, yaw: 0, kind: 1, variant: 0 });
    const trunks = a.scene.solids.filter((s) => s.alcove && s.h === 2.45);
    assert.equal(trunks.length, 4);
    for (const tree of trunks) {
      assert.equal(decor(tree.x, tree.z), 'Clear the wall.');
      const body = bodyAt(point(tree.x, tree.z - 1.5));
      for (let seq = 0; seq < 18; seq++) move(body, { seq, x: 0, z: 1, yaw: 0, pitch: 0 }, a.scene);
      assert.ok(body.z < tree.z - 0.5 && body.z > tree.z - 1);
      assert.equal(groundAt(a.scene, tree.x, tree.z), 2.45);
    }
    const walls = a.scene.solids.filter((s) => s.alcove && s.h === 4.3);
    assert.equal(walls.length, 35);
    const jambs = a.scene.solids.filter((s) => s.castle === 'jamb');
    assert.equal(jambs.length, 2);
    for (const s of [...walls, ...jambs]) {
      assert.equal(s.h, 4.3);
      assert.equal(decor(s.x, s.z), 'Clear the wall.');
    }
    for (const [i, f] of a.scene.npcs.entries()) {
      const side = Math.abs(f.x) === 22;
      const dx = side ? Math.sign(f.x) : 0,
        dz = side ? 0 : Math.sign(f.z);
      const p = (d: number, y = 0) => point(side ? dx * d : f.x, side ? f.z : dz * d, y);
      assert.equal(decor(f.x, f.z), 'Leave this area clear.');
      const visit = a.scene.visits[i];
      assert.equal(decor(visit.x, visit.z), 'Leave this area clear.');
      assert.equal(decor(visit.x - dx, visit.z - dz), 'Leave this area clear.');
      // The merchant counter and trailhead each sit outside the twelve workshops.
      if (i === FacilityId.CursedMerchant || i === FacilityId.Outskirts) continue;
      const interior = p(24.55);
      assert.equal(decor(interior.x, interior.z), '');
      assert.equal(decor(f.x, f.z, 4.85), '');
      const body = bodyAt(p(16)),
        bypass = bodyAt(p(16));
      // Take the side of the door opposite the courtyard launch pads.
      if (i === castle.armory) bypass.x = 0;
      else bypass.x -= 1.25 * dz;
      bypass.z -= 1.25 * dx;
      const yaw = Math.atan2(dx, dz);
      for (let seq = 0; seq < 80; seq++) {
        const run = { seq, x: 0, z: 1, yaw, pitch: 0 };
        move(body, run, a.scene);
        move(bypass, run, a.scene);
      }
      assert.ok(Math.abs(Math.hypot(body.x - f.x, body.z - f.z) - 0.9) < 0.001);
      const travel = bypass.x * dx + bypass.z * dz;
      if (i === castle.armory) assert.ok(travel > castle.hall);
      else assert.ok(travel > 24 && travel < 25.1);
      assert.ok(body.grounded && body.y === 0);
      const ray = a.physics.trace(p(16, 1.3), point(dx, dz), 14);
      assert.ok(ray && Math.abs(ray.t - 9.1) < 0.01);
    }
    const throne = a.scene.solids.find((q) => q.castle === 'throne')!;
    const central = a.physics.trace(point(0, 16, 1.3), point(0, 1), 44);
    assert.ok(central && Math.abs(central.point.z - (throne.z - throne.d / 2)) < 0.01);
    assert.ok(!a.physics.trace(point(0, 20, castle.gallery + 1.3), point(0, 1), 22));
    for (const stair of a.scene.solids.filter((q) => q.castle === 'stair')) {
      const hit = a.physics.trace(point(stair.x, stair.z, 9), point(0, 0, -1), 10);
      assert.ok(hit && Math.abs(hit.point.y - stair.h / 2) < 0.01);
    }
    assert.equal(decor(15, 35), 'Choose a location inside the fortress.');
    assert.equal(decor(35, 0), 'Choose a location inside the fortress.');
    assert.equal(decor(0, 40), '');
    assert.equal(decor(0, 35, castle.gallery), '');
    assert.equal(decor(0, throne.z), 'Clear the wall.');
  } finally {
    a.dispose();
  }
});

void test('the Veiled Alcove has an open approach between two solid counters inside the hall', () => {
  const a = new Arena(config({ map: RegionId.Headquarters, mode: ModeId.Headquarters }));
  try {
    const visit = a.scene.visits[FacilityId.CursedMerchant];
    const f = a.scene.npcs[FacilityId.CursedMerchant];
    assert.equal(f.z, castle.merchant.z);
    assert.equal(f.x, castle.merchant.x);
    assert.ok(visit.z > castle.foot && visit.z < f.z);
    const counters = a.scene.solids.filter((s) => s.alcove && s.z > castle.foot);
    assert.equal(counters.length, 2);
    const advance = (x: number) => {
      const body = bodyAt(point(x, visit.z));
      for (let seq = 0; seq < 30; seq++) move(body, { seq, x: 0, z: 1, yaw: 0, pitch: 0 }, a.scene);
      assert.ok(body.grounded && body.y === 0);
      return body.z;
    };
    assert.ok(Math.abs(advance(visit.x) - (f.z - 0.9)) < 0.001);
    const wall = a.physics.trace(point(visit.x, visit.z, 1.3), point(0, 1), 8);
    assert.ok(wall && wall.point.z > f.z && wall.point.z < castle.north);
    for (const counter of counters) {
      const front = counter.z - counter.d / 2;
      assert.ok(advance(counter.x) < front);
      const ray = a.physics.trace(point(counter.x, visit.z, 0.6), point(0, 1), 8);
      assert.ok(ray && Math.abs(ray.point.z - front) < 0.01);
    }
  } finally {
    a.dispose();
  }
});
