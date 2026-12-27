import test from 'node:test';
import assert from 'node:assert/strict';
import { drawEnemy } from '../apps/client/render/bestiary';
import { drawTower } from '../apps/client/render/fortifications';
import { exhibitEnemy, exhibitTower } from '../apps/client/render/exhibits';
import { Director } from '../apps/client/render/camera';
import { build, at, ID, type M } from '../apps/client/render/sculpt';
import { DAY, type Stage, type Environment } from '../apps/client/render/pipeline';
import { enemies, maps, defenses } from '../packages/content';

// Exercise the same recipes and joint matrices that are submitted to WebGPU.
// Color and material occupy a bit-packed float lane and aren't coordinates.
function scene(near = true) {
  const camera = new Director();
  camera.eye = [0, 1, near ? -4 : -121];
  const env: Environment = { camera, time: 1, dt: 1 / 30, low: !near, mood: DAY, resolution: 1 };
  let triangles = 0,
    bottom = Infinity,
    top = -Infinity;
  const poses: M[][] = [];
  const keys: string[] = [];
  const stage: Stage = {
    light() {},
    draw(key, recipe, root = ID, _color, _opacity, _layer, joints = [], detail = 1) {
      if (!key.startsWith('foe/') && !key.startsWith('tower/')) return;
      const {
        vertices: v,
        indices,
        joints: n,
      } = typeof recipe === 'function' ? build(recipe, detail) : recipe;
      keys.push(key);
      assert.equal(indices.length % 3, 0);
      assert.equal(v.length % 8, 0);
      triangles += indices.length / 3;
      const pose = Array.from({ length: n }, (_, i) => joints[i] ?? root);
      poses.push(pose);
      for (const m of pose) assert.ok(m.every(Number.isFinite), key + ' joint');
      let invalid = false;
      for (const index of indices)
        if (index < 0 || index >= v.length / 8) {
          invalid = true;
          break;
        }
      assert.ok(!invalid, key + ' index bounds');
      for (let i = 0; i < v.length; i += 8) {
        if (v[i + 7] >= n || v[i + 7] < 0 || !Number.isInteger(v[i + 7])) {
          invalid = true;
          break;
        }
        const p = at(pose[v[i + 7]], [v[i], v[i + 1], v[i + 2]]);
        if (!Number.isFinite(p[0] + p[1] + p[2] + v[i + 3] + v[i + 4] + v[i + 5])) {
          invalid = true;
          break;
        }
        top = Math.max(top, p[1]);
        bottom = Math.min(bottom, p[1]);
      }
      assert.ok(!invalid, key + ' finite coordinates, normals and joint indices');
    },
  };
  return { camera, stage, env, stats: () => ({ bottom, top, triangles, keys, poses }) };
}
void test('enemy silhouettes, training dummy and boss rig heights follow hit volumes at both LODs', () => {
  for (const boss of [false, true])
    for (const near of [false, true]) {
      const count = boss ? maps.length : enemies.length + 1;
      const keys = new Set<string>();
      for (let id = 0; id < count; id++) {
        const g = scene(near);
        const v = exhibitEnemy(id, boss);
        const spec = boss ? maps[id] : enemies[id];
        drawEnemy(g.stage, v, g.env, g.camera, { inspect: near });
        const t = g.stats();
        assert.ok(
          t.triangles > 180 && t.triangles <= (boss ? 8500 : near ? 4150 : 840),
          id + ' triangle budget',
        );
        const ratio = (t.top - t.bottom) / (spec?.height ?? 1.8);
        assert.ok(ratio > 0.75 && ratio < 1.38, id + ' height ' + ratio);
        keys.add(t.keys[0]);
      }
      assert.equal(keys.size, count);
    }
});
void test('all defense tiers and final branches generate bounded chassis and sockets on every surface', () => {
  const keys = new Set<string>();
  for (const [id, spec] of defenses.entries())
    for (const near of [true, false]) {
      let previous = '';
      for (let tier = 1; tier <= 5; tier++) {
        const variants = tier === 5 ? 8 : tier >= 3 ? 2 : 1;
        for (let variant = 0; variant < variants; variant++) {
          const g = scene(near);
          const t = exhibitTower(id, 0.317, tier, variant);
          const surfaces = spec.surface === 'any' ? (['ground', 'wall', 'ceiling'] as const) : [spec.surface];
          t.surface = surfaces[variant % surfaces.length];
          t.id += tier * 123;
          drawTower(g.stage, t, g.env, g.camera, { attack: 0.34 });
          const stats = g.stats();
          const chassis = stats.keys.find((k) => /^tower\/\d/.test(k))!;
          assert.ok(chassis && chassis !== previous, spec.name + ' tier or specialization changed');
          keys.add(chassis);
          if (tier === 5) assert.ok(stats.keys.includes('tower/evo/' + t.evolution));
          if (t.surface === 'ceiling')
            assert.ok(stats.bottom < -0.24 && stats.top < 0.2, spec.name + ' hangs from the roof');
          assert.ok(
            stats.triangles > 80 && stats.triangles < (near ? 7500 : 1370),
            spec.name + ' frame budget ' + stats.triangles,
          );
          previous = chassis;
        }
      }
    }
  assert.equal(keys.size, defenses.length * 8);
});
void test('a windup and a broken shield move joints without allocating another body mesh', () => {
  const mob = exhibitEnemy(0, true);
  const g = scene();
  for (let n = 0; n < 3; n++) {
    if (n === 1) mob.tell = 27;
    if (n === 2) {
      mob.tell = 0;
      mob.part = 0;
      mob.shield = false;
    }
    g.env.time += 0.1;
    drawEnemy(g.stage, mob, g.env, g.camera);
  }
  const { keys, poses } = g.stats();
  assert.equal(new Set(keys).size, 1);
  assert.notDeepEqual(poses[0], poses[1]);
  assert.notDeepEqual(poses[1], poses[2]);
});
