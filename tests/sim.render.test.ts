import test from 'node:test';
import assert from 'node:assert/strict';
import { drawEnemy, drawFallen, prepareBestiary } from '../apps/client/render/bestiary';
import { marchPivot, march, stepLength } from '../apps/client/render/bestiary-motion';
import { Joint } from '../apps/client/render/bestiary-sculpt';
import { limb } from '../apps/client/render/bestiary-raiders';
import { beastLeg } from '../apps/client/render/bestiary-hounds';
import { drawTower } from '../apps/client/render/fortifications';
import { exhibitEnemy, exhibitTower } from '../apps/client/render/exhibits';
import { Director } from '../apps/client/render/camera';
import { build, at, ID, multiply, T, type M } from '../apps/client/render/sculpt';
import { DAY, type Stage, type Environment } from '../apps/client/render/pipeline';
import { enemies, maps, defenses } from '../packages/content';
import { sampleFrame, sampleImpact } from './sim.impact.fixture';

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
          t.triangles > 180 && t.triangles <= (boss ? (near ? 19500 : 4500) : near ? 13200 : 2150),
          (boss ? 'Boss ' : 'Enemy ') + id + ' triangle budget ' + t.triangles,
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

void test('boots and paws stay planted through stance and clear the floor during swing', () => {
  for (const id of [0, 1, 10, 12]) {
    for (const i of [0, 1]) {
      for (const hind of id >= 10 ? [true, false] : [undefined]) {
        const side = i * 2 - 1;
        const { ankle } = hind === undefined ? limb(id, side) : beastLeg(id === 12, side, hind);
        let contactZ = 0;
        for (let frame = 0; frame <= 64; frame++) {
          const step = (frame * Math.PI) / 32 - (i ? 0 : Math.PI) - (hind ? Math.PI + 0.081 : 0);
          const pelvis = marchPivot(step, 1, 0, 0);
          const root = multiply(T(0, 0, (step * stepLength) / Math.PI), pelvis);
          const joints: M[] = [];
          march(id, i, step, 1, pelvis[7], root, joints, hind);
          const sole = joints[(hind ? Joint.palm : Joint.ankle) + i];
          const [x, y, z] = at(sole, [ankle[0], 0, ankle[2]]);
          if (!frame) contactZ = z;
          if (frame <= 32) {
            assert.ok(Math.abs(y) < 0.001, 'foot touches floor');
            assert.ok(Math.hypot(x - ankle[0], z - contactZ) < 0.001, 'no slide along ground');
          }
          if (frame === 48) assert.ok(y > 0.12, 'mid-stride lift');
          for (const end of [-0.1, 0.272]) {
            const [, height] = at(sole, [ankle[0], 0, ankle[2] + end]);
            assert.ok(height > -0.001, 'heel and toe clear the floor');
          }
        }
      }
    }
  }
});

void test('a crowd uses bounded variations and a hit flash reuses each original body', () => {
  for (const kind of [0, 1]) {
    for (const near of [true, false]) {
      const { env, camera } = scene(near);
      const batches = new Set<string>();
      let bodies = 0,
        flashes = 0;
      const stage: Stage = {
        light() {},
        draw(key, _model, _root, _tint, opacity = 1, layer, _joints, detail) {
          if (!key.startsWith('foe/')) return;
          bodies++;
          assert.equal(layer, 'opaque');
          assert.equal(detail, Number(near));
          batches.add(key);
          if (opacity > 1) flashes++;
        },
      };
      for (let frame = 0; frame < 3; frame++) {
        env.time += env.dt;
        env.still = frame === 2;
        for (let id = 0; id < 120; id++) {
          const unit = { ...exhibitEnemy(kind, false), id, hit: frame ? 5 : 0 };
          drawEnemy(stage, unit, env, camera);
        }
      }
      assert.equal(batches.size, near ? 3 : 1);
      assert.equal(bodies, 360);
      assert.equal(flashes, near ? 120 : 0, 'distance and reduced motion suppress flash');
    }
  }
});

function responseScene() {
  const { camera, env } = scene();
  const bodies: { key: string; pose: (M | undefined)[]; root: M; alpha: number; detail: number }[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _body, root = ID, _color, alpha = 1, layer, joints = [], detail = 0) {
      if (!key.startsWith('foe/')) return;
      assert.equal(layer, 'opaque');
      assert.ok(root.every(Number.isFinite));
      for (const joint of joints) assert.ok(!joint || joint.every(Number.isFinite));
      bodies.push({ key, pose: joints, root, alpha, detail });
    },
  };
  return { camera, env, stage, bodies };
}

void test('a hit kicks the chest toward the incoming shot while the legs stay planted', () => {
  function sample(yaw: number, still = false) {
    const { camera, stage, env, bodies } = responseScene();
    env.still = still;
    const mob = { ...exhibitEnemy(0, false), id: 43, hit: 3 };
    const packet = sampleFrame(122, [sampleImpact(mob, 120, { yaw, weak: true }, true)]);
    prepareBestiary(packet, camera, 122);
    drawEnemy(stage, mob, env, camera);
    assert.equal(bodies.length, 1);
    const { pose, alpha } = bodies[0];
    assert.ok(still ? alpha === 1 : alpha > 1 && alpha <= 1.5);
    return { chest: at(pose[Joint.chest]!, [0, 1.44, 0]), sole: at(pose[Joint.ankle]!, [-0.211, 0, 0.082]) };
  }
  const left = sample(-Math.PI / 2),
    right = sample(Math.PI / 2);
  assert.ok(left.chest[0] < -0.08 && right.chest[0] > 0.08);
  assert.deepEqual(left.sole, right.sole);
  assert.ok(Math.abs(sample(Math.PI / 2, true).chest[0]) < 0.001);
});

void test('every enemy falls from the last rendered pose and dissolves in its original batch', () => {
  for (const boss of [false, true])
    for (const id of (boss ? maps : enemies).keys()) {
      const { camera, stage, env, bodies } = responseScene();
      const mob = { ...exhibitEnemy(id, boss), id: 113 + id };
      if (mob.flying) mob.y = 3.2;
      const live = sampleFrame(44);
      prepareBestiary(live, camera, 44);
      drawEnemy(stage, mob, env, camera);
      const death = sampleImpact(mob, 45, { lethal: true, yaw: Math.PI / 2 });
      for (const tick of [45, 48, 55, 66]) {
        const packet = sampleFrame(tick, [death]);
        prepareBestiary(packet, camera, tick);
        drawFallen(stage, packet, env, camera);
      }
      assert.equal(bodies.length, 4, 'no body after expiry');
      const [opening, release, impact, fade] = bodies;
      const center = (index: number) => at(bodies[index].root, [0, 0.86, 0]);
      assert.ok(Math.abs(center(0)[0] - center(1)[0]) < 0.001, 'no snap at release');
      assert.ok(center(2)[0] > center(0)[0] + 0.1);
      assert.deepEqual([opening.key, opening.detail], [release.key, release.detail]);
      assert.deepEqual([opening.key, opening.detail], [fade.key, fade.detail]);
      assert.ok(impact.alpha > 1 && fade.alpha < 0 && fade.alpha >= -1);
    }
});

void test('repeated frames, mass kills and reconnects never duplicate fallen bodies', () => {
  for (const low of [false, true]) {
    const { camera, stage, env, bodies } = responseScene();
    env.low = low;
    const group = Array.from({ length: 42 }, (_, id) => ({ ...exhibitEnemy(id % 3, false), id }));
    const live = sampleFrame(105);
    prepareBestiary(live, camera, 105);
    for (const mob of group) drawEnemy(stage, mob, env, camera);
    const dead = sampleFrame(
      107,
      group.map((mob) => sampleImpact(mob, 106, { lethal: true })),
    );
    const budget = low ? 6 : 16;
    for (const tick of [107, 107.5]) {
      bodies.length = 0;
      prepareBestiary(dead, camera, tick);
      drawEnemy(stage, group[0], env, camera);
      drawFallen(stage, dead, env, camera);
      assert.equal(bodies.length, budget + 1);
    }
    bodies.length = 0;
    dead.config.runId = 'other';
    prepareBestiary(dead, camera, 108);
    drawFallen(stage, dead, env, camera);
    assert.equal(bodies.length, 0);
  }
});
