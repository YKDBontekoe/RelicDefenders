import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { build } from '../apps/client/render/core/sculpt';
import { type Animal, Herds } from '../apps/client/render/world/wildHerds';
import { WildGround } from '../apps/client/render/world/wildGround';
import { Wildlife } from '../apps/client/render/world/wildlife';
import { inField } from '../packages/content/footprint';
import { groundAt, layout, type Layout, openingState } from '../packages/content/layout';
import type { Snapshot } from '../packages/sim/types';
import { combatState } from './client.fixture';

const dt = 1 / 30;
const sample = combatState();
function world(map: number, change: Partial<Snapshot> = {}): Snapshot {
  const s = structuredClone(sample);
  const arena = layout(map, s.config.seed, openingState(map));
  for (const p of s.players) Object.assign(p, arena.spawn, { lastShot: undefined });
  return { ...s, map, state: openingState(map), phase: 'prep', effects: [], ...change };
}
const arena = (s: Snapshot) => layout(s.map, s.config.seed, s.state);
function run(herds: Herds, s: Snapshot, scene: Layout, seconds: number, each?: () => void) {
  for (let i = 0; i < seconds * 30; i++) {
    s.tick++;
    herds.update(s, scene, dt);
    each?.();
  }
}
const seen = (herds: Herds) => herds.animals.flat().filter((a) => a.visible > 0);
const copy = (herds: Herds) => seen(herds).map((a) => ({ ...a }));

await test('Every battlefield has animals that leave before the fight and come back after it', () => {
  for (let map = 0; map < 10; map++) {
    const s = world(map),
      scene = arena(s),
      herds = new Herds();
    run(herds, s, scene, 1);
    const before = seen(herds);
    assert.ok(before.length >= 12 && before.length <= 24, `${before.length} animals on map ${map}`);
    assert.ok(before.some((a) => a.species === 'bird') && before.some((a) => a.species !== 'bird'));
    s.phase = 'combat';
    run(herds, s, scene, 16);
    assert.equal(seen(herds).length, 0, `map ${map} is empty during the wave`);
    s.phase = 'prep';
    run(herds, s, scene, 40);
    assert.ok(seen(herds).length >= 10, `${seen(herds).length} came back to map ${map}`);
  }
});

await test('Animals on foot stay on open ground, and nothing jumps', () => {
  for (let map = 0; map < 10; map++) {
    const s = world(map),
      scene = arena(s),
      herds = new Herds();
    const last = new Map<Animal, Animal>();
    const check = () => {
      for (const a of seen(herds)) {
        const prior = last.get(a);
        last.set(a, { ...a });
        assert.ok([a.x, a.y, a.z, a.yaw].every(Number.isFinite));
        if (prior) {
          const moved = Math.hypot(a.x - prior.x, a.z - prior.z);
          assert.ok(moved < 0.6, `${a.species} moved ${moved} on map ${map}`);
        }
        if (a.species === 'bird') continue;
        assert.ok(inField(scene, a.x, a.z), `${a.species} left the field on map ${map}`);
        assert.ok(Math.abs(a.y - groundAt(scene, a.x, a.z)) < 1e-6);
        if (prior) assert.ok(Math.abs(a.y - prior.y) < 0.9, `${a.species} jumped a wall on map ${map}`);
      }
    };
    run(herds, s, scene, 8, check);
    s.phase = 'combat';
    run(herds, s, scene, 16, check);
    s.phase = 'prep';
    run(herds, s, scene, 30, check);
  }
});

await test('A shot sends nearby animals away from the shooter', () => {
  const s = world(0),
    scene = arena(s),
    herds = new Herds();
  run(herds, s, scene, 1);
  const before = copy(herds);
  const [hero] = s.players;
  const close = before.filter((a) => Math.hypot(a.x - hero.x, a.z - hero.z) < 24);
  assert.ok(close.length);
  herds.flushed();
  hero.lastShot = { tick: s.tick + 1, seq: 1, weapon: 0, alt: false, charge: 1, interval: 6 };
  run(herds, s, scene, 1.6);
  const flying = seen(herds).filter((a) => a.airborne > 0.9);
  assert.ok(flying.length >= 4);
  assert.ok(flying.every((a) => a.y > groundAt(scene, a.x, a.z)));
  const mean = (list: readonly Animal[]) =>
    list.reduce((n, a) => n + Math.hypot(a.x - hero.x, a.z - hero.z), 0) / list.length;
  assert.ok(mean(flying) > mean(close) + 2);
  const beats = herds.flushed();
  assert.ok(beats.length > 0 && beats.length <= 4);
  assert.equal(herds.flushed().length, 0);
});

await test('A hero who keeps a distance can watch, and one who walks up cannot', () => {
  const s = world(0),
    scene = arena(s),
    herds = new Herds();
  run(herds, s, scene, 1);
  const deer = () => herds.animals.flat().find((a) => a.species === 'deer')!;
  const { x, z } = deer();
  const [hero] = s.players;
  Object.assign(hero, { x: x + 15, z });
  run(herds, s, scene, 3);
  assert.equal(deer().alert, 0);
  Object.assign(hero, { x: x + 5, z });
  run(herds, s, scene, 2);
  assert.ok(deer().alert > 0.9 && deer().speed > 4);
});

await test('The snapshot stays untouched, a pause holds them and a late arrival sees no animals', () => {
  const s = world(1),
    scene = arena(s),
    herds = new Herds();
  herds.update(s, scene, dt);
  const before = structuredClone(s),
    shape = structuredClone(scene);
  const poses = copy(herds);
  herds.update({ ...s, paused: true }, scene, 5);
  assert.deepEqual(copy(herds), poses);
  herds.update(s, scene, dt);
  assert.deepEqual(s, before);
  assert.deepEqual(scene, shape);
  const late = new Herds();
  run(late, world(1, { phase: 'combat' }), scene, 3);
  assert.equal(seen(late).length, 0);
  const hall = new Herds();
  hall.update({ ...s, map: 10 }, layout(10), dt);
  assert.equal(hall.animals.length, 0);
});

await test('Reduced motion shows animals standing still and lets them fade', () => {
  const s = world(0),
    scene = arena(s),
    herds = new Herds();
  const still = (seconds: number) => {
    for (let i = 0; i < seconds * 30; i++) herds.update(s, scene, dt, true);
  };
  still(1);
  const before = copy(herds);
  assert.ok(before.length > 10);
  still(5);
  assert.deepEqual(
    copy(herds).map(({ x, y, z }) => [x, y, z]),
    before.map(({ x, y, z }) => [x, y, z]),
  );
  s.phase = 'combat';
  still(1);
  assert.equal(seen(herds).length, 0);
});

await test('Escape routes lead to a quiet edge and around the threat', () => {
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714, openingState(map));
    const ground = new WildGround(scene);
    const roads = scene.lanes.flat().filter((p) => ground.open(p.x, p.z, true));
    const paths = roads.map((p) => ground.escape(p)).filter((path) => path.length);
    assert.ok(paths.length > roads.length * 0.6, `${paths.length} of ${roads.length} on map ${map}`);
    for (const path of paths) {
      const end = path.at(-1)!;
      assert.ok(scene.lanes.every(([gate]) => Math.hypot(gate.x - end.x, gate.z - end.z) >= 13));
      assert.ok(!inField(scene, end.x, end.z, 1.75));
    }
  }
});

await test('A full cast costs few instances and a wave costs none', () => {
  const s = world(0);
  const camera = new Director();
  camera.update(
    { mode: 'mission', snapshot: s, me: 'a', distance: 4.7, yaw: 0, pitch: 0, fov: 61 },
    1280,
    720,
    dt,
  );
  const count = (low: boolean, phase: Snapshot['phase'] = 'prep') => {
    const wild = new Wildlife();
    let joints = 0,
      triangles = 0;
    const keys = new Set<string>();
    const stage: Stage = {
      light() {},
      draw(key, model, _root, _tint, _opacity, _layer, pose, detail) {
        assert.equal(typeof model, 'function');
        const g = build(model as Parameters<typeof build>[0], detail);
        assert.ok(g.joints === (pose?.length ?? 1), `${key} has ${g.joints} joints`);
        assert.ok((pose ?? []).every((m) => m!.every(Number.isFinite)));
        keys.add(key + (detail ?? 1));
        joints += g.joints;
        triangles += g.indices.length / 3;
      },
    };
    const e = { camera, time: 1, dt, low } as unknown as Environment;
    wild.update({ ...s, phase }, arena(s), e);
    wild.draw(stage, camera, e, () => true);
    return { joints, triangles, models: keys.size };
  };
  const full = count(false),
    low = count(true);
  console.log(full, low);
  assert.ok(full.joints < 160 && full.triangles < 40000 && full.models < 14);
  assert.ok(low.joints < full.joints && low.triangles < full.triangles / 2);
  assert.equal(count(false, 'combat').joints, 0);
});
