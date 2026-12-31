import test from 'node:test';
import assert from 'node:assert/strict';
import { battlefield, enemies, indoorMaps, indoorSiege, maps, modes } from '../packages/content';
import { floorSections, inField } from '../packages/content/footprint';
import { approachHeight, layout, waterAt, type Layout, type Point } from '../packages/content/layout';
import { campaignAccess, campaignLock, applyReward } from '../packages/progression';
import { configSchema, initPhysics, move } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { runEnemies } from '../packages/sim/ai';
import { controlText, phases, setState, tickMap, useControl } from '../packages/sim/encounters';
import { bodyAt, distance2 } from '../packages/sim/move';
import { spawn } from '../packages/sim/spawn';
import { addPlayer, spawnPlayer } from '../packages/sim/party';
import { prepare } from '../packages/sim/waves';
import { fixture, reward } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const mode = indoorSiege;

void test('indoor wave forecasts and both regular and cache boss packs use the room’s gates and ground roster', () => {
  for (const [map, site] of indoorMaps.entries()) {
    const a = new Arena(config({ map, mode }));
    try {
      for (let i = 0; i < 4; i++) addPlayer(a, 'guest' + i, 'Guest', [basicHero()]);
      a.playersAtStart = 4;
      assert.equal(a.world.waves, 4);
      for (let wave = 1; wave <= 4; wave++) {
        a.world.wave = wave;
        a.bonusSummoned = wave === 4;
        prepare(a);
        const troops = a.queue.filter((v) => v.boss < 0);
        const pack = 3 + Math.floor(wave / 2);
        const start = 2 * (wave - 1);
        for (let i = 0; i < troops.length; i += pack) {
          const gates = site.formation[(start + i / pack) % site.formation.length];
          const group = troops.slice(i, i + pack);
          const lanes = [...new Set(group.map((v) => v.lane))];
          assert.deepEqual(lanes, gates.slice(0, group.length));
          assert.ok(group.at(-1)!.due - group[0].due < 60);
        }
        if (wave === 1) {
          const opening = troops.slice(0, 3).map((v) => v.lane);
          assert.deepEqual(
            opening,
            [
              [0, 0, 0],
              [2, 2, 2],
              [0, 0, 0],
              [3, 0, 3],
            ][map],
          );
          const pincer = troops.slice(12, 15).map((v) => v.lane);
          if (map === 1) assert.deepEqual(pincer, [0, 1, 0]);
          if (map === 2) assert.deepEqual(pincer, [0, 2, 0]);
          if (map === 3)
            assert.deepEqual(
              pincer.map((i) => a.scene.routes[i]),
              [1, 1, 1],
            );
        }
        assert.ok(troops.every((v) => site.roster.includes(v.kind)));
        assert.deepEqual(
          a.world.forecast,
          Array.from(
            { length: Math.max(...enemies.map((e) => e.kind)) + 1 },
            (_, i) => troops.filter((v) => v.kind === i).length,
          ),
        );
        assert.equal(a.world.bossCount, wave === 4 ? 2 : 0);
      }
      const bosses = a.queue.filter((v) => v.boss >= 0);
      assert.deepEqual(
        bosses.map((v) => v.boss),
        [(map + 9) % 10, map],
      );
      a.world.phase = 'combat';
      for (const order of bosses) {
        const e = spawn(a, order.kind, order.lane, order.boss);
        const first = a.foes.length;
        for (const phase of [1, 2, 3]) {
          e.view.hp = Math.floor(e.view.maxHp * (1 - 0.25 * phase));
          phases(a, e);
          assert.equal(e.view.phase, phase);
        }
        const adds = a.foes.slice(first);
        assert.equal(adds.length, 6);
        assert.ok(
          adds.every(({ view }) => !view.flying && site.roster.includes(view.kind) && view.lane < site.gates),
        );
      }
      for (const { effect } of a.zones) assert.ok(!a.nav.blocked(effect.x, effect.z));
    } finally {
      a.dispose();
    }
  }
});

void test('room switches redirect packs, electrify both sluices or send a cart down the selected track', () => {
  for (const [map, site] of indoorMaps.entries()) {
    const a = new Arena(config({ map, mode }));
    try {
      const m = addPlayer(a, 'guest', 'Guest', [basicHero()]);
      a.world.phase = 'combat';
      const initial = a.scene.lanes;
      assert.equal(controlText(a, 0), site.choices[1]);
      useControl(a, m, 0);
      assert.equal(a.world.state, 1);
      assert.equal(controlText(a, 0), site.choices[0]);
      useControl(a, m, 0);
      assert.equal(a.world.state, 1);
      if (map < 2) {
        const changed = a.scene.lanes.map((lane, i) => JSON.stringify(lane) !== JSON.stringify(initial[i]));
        assert.equal(changed.filter(Boolean).length, 1);
      } else {
        const x = map === 2 ? 7 : 10;
        for (const state of [1, 0]) {
          if (!state) {
            a.world.tick += 27;
            useControl(a, m, 0);
          }
          const pair = [-x, x].map((x) => spawn(a, 0, 0, -1, false, { x, y: 0, z: 6.5 }));
          const safe = spawn(a, 0, 0, -1, false, { x: 0, y: 0, z: -2 });
          if (map === 2) {
            a.waveTime = 64;
            tickMap(a);
            assert.ok(pair.every((e) => e.wet > 0 && e.view.hp === e.view.maxHp));
          }
          a.waveTime = map === 2 ? 65 : 1;
          tickMap(a);
          if (map === 3) {
            assert.equal(a.delayed.length, 1);
            assert.equal(a.delayed[0].at, a.tick + 34);
            assert.ok(pair.every((e) => e.view.hp === e.view.maxHp));
            a.world.tick += 34;
            a.delayed.shift()!.run();
          } else assert.ok(pair.every((e) => (state ? !e.wet : e.wet > 0)));
          assert.equal(safe.view.hp, safe.view.maxHp);
          assert.ok(!safe.wet);
          assert.deepEqual(
            pair.map((e) => e.view.hp < e.view.maxHp),
            map === 2 ? [!!state, !!state] : [!state, !!state],
          );
        }
      }
    } finally {
      a.dispose();
    }
  }
});

void test('interior battles validate the activity and site as a pair and never unlock a Campaign chapter', () => {
  const { p, ctx } = fixture();
  const friend = fixture().p;
  const before = campaignAccess(p);
  assert.equal(indoorMaps.length, 4);
  for (const [map, room] of indoorMaps.entries()) {
    const choice = config({ map, mode });
    assert.deepEqual(configSchema.parse(choice), choice);
    assert.equal(battlefield(map, mode).name, room.name);
    assert.equal(battlefield(map, 0).name, maps[map].name);
    assert.notEqual(room.name, maps[map].name);
    assert.equal(campaignLock(campaignAccess(p, friend), choice, true), undefined);
    assert.deepEqual(
      [...new Set(room.formation.flat())].sort((a, b) => a - b),
      Array.from({ length: room.gates }, (_, i) => i),
    );
    applyReward(p, { ...reward(p, { loot: [] }), config: choice, seconds: 297 }, ctx);
    assert.equal(p.bests[[map, mode, 0].join('-')], 297);
  }
  assert.deepEqual(campaignAccess(p), before);
  assert.ok(campaignLock(campaignAccess(p), { map: 0, mode: 2 }));
  for (const map of [-1, 4, 9, 10, 11, 0.5]) {
    const choice = config({ mode, map });
    assert.equal(configSchema.safeParse(choice).success, false);
    assert.ok(campaignLock(before, choice));
    assert.throws(() => layout(map, 0, 0, mode), /indoor arena/);
  }
  assert.equal(configSchema.safeParse(config({ map: 0, mode: modes.length })).success, false);
});

function walk(scene: Layout, path: Point[], label: string) {
  const body = bodyAt(path[0]);
  let seq = 0;
  for (const p of path.slice(1)) {
    for (let i = 0; i < 130 && distance2(p, body) > 0.21 ** 2; i++) {
      const dx = p.x - body.x,
        dz = p.z - body.z,
        distance = Math.hypot(dx, dz);
      move(body, { seq: ++seq, x: dx / distance, z: dz / distance, yaw: 0, pitch: 0 }, scene);
      assert.ok(inField(scene, body.x, body.z, 0.4), label);
      assert.ok(body.y + 0.001 >= approachHeight(scene, body.x, body.z), label);
    }
    assert.ok(distance2(p, body) < 0.22 ** 2, label + ' stuck on foot going to ' + [p.x, p.z].join(','));
  }
  assert.ok(Math.abs(body.y - path.at(-1)!.y) < 0.05, label + ' missed landing');
  return body;
}

void test('four enclosed footprints preserve all fourteen lanes in both directions and both switch states', () => {
  let traversed = 0;
  for (const [map, site] of indoorMaps.entries()) {
    const before = layout(map, 714, 0, mode);
    const after = layout(map, 714, 1, mode);
    assert.deepEqual(
      before.lanes.map((l) => l[0]),
      after.lanes.map((l) => l[0]),
    );
    assert.deepEqual(before.routes, after.routes);
    assert.equal(JSON.stringify(before.lanes) !== JSON.stringify(after.lanes), map < 2);
    for (const [state, scene] of [before, after].entries()) {
      assert.equal(scene.lanes.length, site.gates);
      assert.equal(scene.objectives.length, site.objectives);
      assert.equal(scene.switches.length, 1);
      assert.deepEqual(scene, layout(map, 714, state, mode));
      const area = floorSections(scene).reduce((sum, q) => sum + q.w * q.d, 0);
      assert.equal(area, 4 * site.halfWidth * site.halfDepth);
      assert.ok(area <= 1400);
      assert.ok(scene.solids.some((q) => q.indoor === 'ceiling' && q.y === site.ceiling));
      const a = new Arena(config({ map, mode, seed: 714 }));
      try {
        setState(a, state);
        assert.deepEqual(a.scene, scene);
        for (const point of [
          ...scene.switches,
          ...scene.secrets,
          ...scene.objectives,
          ...Array.from({ length: 4 }, (_, n) => spawnPlayer(a, n)),
        ]) {
          assert.equal(a.nav.blocked(point.x, point.z), false, site.name + ' anchor');
          assert.equal(a.nav.height(point.x, point.z), point.y);
          assert.ok(inField(scene, point.x, point.z, 0.41));
        }
        const { spawn: p } = scene;
        const roof = a.physics.trace({ ...p, y: p.y + 1 }, { x: 0, y: 1, z: 0 }, 20);
        assert.ok(roof && Math.abs(roof.point.y - site.ceiling) < 0.001, site.name + ' ceiling');
        for (const [lane, path] of scene.lanes.entries()) {
          const label = site.name + ' ' + state + ' gate ' + (lane + 1);
          assert.deepEqual(path.at(-1), scene.objectives[scene.routes[lane]]);
          // Enemy paths target the centre. A hero reaches the nearest face
          // of the solid Heartstone and has to turn back from there.
          const core = path.at(-1)!;
          const last = path.at(-2)!;
          const dx = core.x - last.x,
            dz = core.z - last.z;
          const distance = Math.max(Math.abs(dx), Math.abs(dz));
          const clearance = 1.87 / 2 + 0.41;
          assert.ok(distance > clearance, label);
          const x = dx / distance,
            z = dz / distance;
          const contact = { x: core.x - x * clearance, y: core.y, z: core.z - z * clearance };
          const approach = path.slice(0, -1);
          const hero = walk(scene, [...approach, contact], label);
          for (let seq = 1; seq <= 8; seq++) move(hero, { seq, x, z, yaw: 0, pitch: 0 }, scene);
          const gap = Math.max(Math.abs(core.x - hero.x), Math.abs(core.z - hero.z));
          assert.ok(Math.abs(gap - clearance) < 0.001, label + ' Heartstone face');
          walk(scene, [hero, ...approach.reverse()], label + ' return');
          traversed++;
        }
      } finally {
        a.dispose();
      }
    }
  }
  assert.equal(traversed, 28);
});

void test('ground attackers reach their assigned indoor core before and after a live route change', () => {
  for (const [map, site] of indoorMaps.entries())
    for (const initial of [0, 1])
      for (const change of [false, true]) {
        const a = new Arena(config({ map, mode }));
        try {
          setState(a, initial);
          a.world.phase = 'combat';
          const pack = a.scene.lanes.map((_, gate) => spawn(a, 0, gate));
          const pending = new Set(pack);
          for (let i = 0; i < 1050 && pending.size; i++) {
            a.world.tick++;
            if (change && i === 106) setState(a, initial ^ 1);
            runEnemies(a);
            for (const e of pending) {
              const v = e.view;
              const water = waterAt(a.scene, v.x, v.z);
              assert.ok(!water || v.y > water.y);
              assert.ok(Math.abs(a.nav.height(v.x, v.z) - v.y) < 0.001);
              assert.ok(!a.nav.blocked(v.x, v.z), site.name + ' passed through a wall');
              const goal = a.scene.objectives[a.scene.routes[v.lane]];
              if (distance2(v, goal) < 3.6 ** 2) pending.delete(e);
            }
          }
          assert.equal(
            pending.size,
            0,
            site.name + ' stalled lanes ' + [...pending].map((e) => e.view.lane).join(','),
          );
        } finally {
          a.dispose();
        }
      }
});
