import test from 'node:test';
import assert from 'node:assert/strict';
import { drawEnemy, drawFallen, prepareBestiary } from '../apps/client/render/bestiary/bestiary';
import {
  attackStroke,
  marchPivot,
  march,
  fitRoadRamp,
  stepLength,
  stepSpan,
} from '../apps/client/render/bestiary/bestiary-motion';
import { Joint } from '../apps/client/render/bestiary/bestiary-sculpt';
import { limb } from '../apps/client/render/bestiary/bestiary-raiders';
import { beastLeg } from '../apps/client/render/bestiary/bestiary-hounds';
import { drawTower } from '../apps/client/render/defenses/fortifications';
import { exhibitEnemy, exhibitTower } from '../apps/client/render/world/exhibits';
import { Director } from '../apps/client/render/core/camera';
import { build, at, ID, multiply, T, type M } from '../apps/client/render/core/sculpt';
import { DAY, type Stage, type Environment } from '../apps/client/render/core/pipeline';
import { layout, floorAt } from '../packages/content/layout';
import {
  coreCharge,
  enemies,
  enemyById,
  EnemyId,
  maps,
  defenses,
  TwistId,
  uniques,
} from '../packages/content';
import { BossId, DefenseId } from '../packages/content/ids';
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
const enemyKinds = enemies.map(({ kind }) => kind);
void test('enemy silhouettes, training dummy and boss rig heights follow hit volumes at both LODs', () => {
  for (const boss of [false, true])
    for (const near of [false, true]) {
      const ids = boss ? [...maps.keys()] : [...enemyKinds, EnemyId.TrainingDummy];
      const keys = new Set<string>();
      for (const id of ids) {
        const g = scene(near);
        const v = exhibitEnemy(id, boss);
        const spec = boss ? maps[id] : enemyById[id];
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
      assert.equal(keys.size, ids.length);
    }
});
void test('a working core burns brighter with each grade and a perfect one has its own look', () => {
  const t = { ...exhibitTower(DefenseId.Mortar, 0.2), twist: TwistId.ScorchedEarth };
  const draw = (state: { core?: number; perfect?: true }, near = true) => {
    const g = scene(near);
    const { draw: record } = g.stage;
    let light: number | undefined;
    let shaft = false;
    g.stage.draw = (...call) => {
      if (call[0] === 'tower/core') [, , , light] = call;
      shaft ||= call[0] === 'line';
      record(...call);
    };
    drawTower(g.stage, { ...t, ...state }, g.env, g.camera);
    return { ...g.stats(), light, shaft };
  };
  const sealed = draw({});
  const grades = coreCharge.map((core) => draw({ core }));
  for (const stats of grades) {
    assert.ok(stats.keys.includes('tower/core'));
    assert.ok(stats.triangles - sealed.triangles < 1500, 'a core stays inside its budget');
  }
  assert.deepEqual(
    grades.map((stats) => stats.shaft),
    [false, false, true, true, true],
    'a shaft of light from Flame on',
  );
  assert.equal(
    new Set(grades.map((stats) => stats.light)).size,
    grades.length,
    'each grade has its own color',
  );
  assert.ok(draw({ perfect: true }).keys.includes('tower/perfect'));
  assert.ok(!sealed.keys.includes('tower/core') && !sealed.keys.includes('tower/perfect'));
  assert.ok(draw({ core: 100 }, false).keys.includes('tower/core'), 'readable from afar');
});
void test('a twisted defense wears a small seal that names its variant on every surface', () => {
  for (const [id, spec] of defenses.entries())
    for (const near of [true, false])
      for (const variant of [0, 1]) {
        const plain = scene(near);
        const sealed = scene(near);
        const t = exhibitTower(id, 0.2, 1, 0);
        t.surface = spec.surface === 'any' ? 'ground' : spec.surface;
        drawTower(plain.stage, t, plain.env, plain.camera);
        drawTower(sealed.stage, { ...t, twist: id * 2 + variant }, sealed.env, sealed.camera);
        const added = sealed.stats().keys.filter((k) => !plain.stats().keys.includes(k));
        assert.deepEqual(added, ['tower/twist/' + variant]);
        assert.ok(sealed.stats().triangles - plain.stats().triangles < 700, spec.name + ' seal budget');
        assert.ok(sealed.stats().top < 4.5 && sealed.stats().bottom > -4.5);
      }
});
void test('a named core wears its own crowned seal and lights its defense', () => {
  for (const { id, defense } of uniques) {
    const { stage, env, camera, stats } = scene(true);
    drawTower(stage, { ...exhibitTower(defense, 0.2, 1, 0), twist: id }, env, camera);
    assert.ok(stats().keys.includes('tower/twist/2'));
    assert.ok(stats().top < 4.5 && stats().bottom > -4.5);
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
        for (const span of [stepLength, stepSpan(4.1, 0.78), stepSpan(7, 0.7)]) {
          const support = stepLength / span;
          let contactZ = 0;
          for (let frame = 0; frame <= 64; frame++) {
            const phase =
              frame <= 32 ? (support * frame) / 32 : support + ((2 - support) * (frame - 32)) / 32;
            const step = phase * Math.PI - (i ? 0 : Math.PI) - (hind ? Math.PI + 0.081 : 0);
            const pelvis = marchPivot(step, 1, 0, 0, span);
            const root = multiply(T(0, 0, (step * span) / Math.PI), pelvis);
            const joints: M[] = [];
            march(id, i, step, 1, pelvis[7], root, joints, hind, span);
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
  }
});

void test('planted boots follow signed road grades in both directions across all regions', () => {
  for (const map of maps.keys()) {
    const scene = layout(map);
    for (const road of scene.solids) {
      if (road.approach !== 'slope' || !road.grade) continue;
      const axisX = road.grade.axis === 'x';
      for (const turn of [0, Math.PI]) {
        const yaw: number = turn + (axisX ? Math.PI / 2 : 0);
        const { ankle } = limb(0, 1);
        const soleAt = (step: number, along = 0) => {
          const x = road.x + (axisX ? along : 0);
          const z = road.z + (axisX ? 0 : along);
          const origin = T(x, floorAt(road, x, z), z, yaw);
          const pivot = marchPivot(step, 1, 0, 0);
          const ramp = fitRoadRamp(scene, origin, pivot, false);
          assert.ok(ramp);
          const joints: M[] = [];
          march(0, 1, step, 1, pivot[7], multiply(origin, pivot), joints, undefined, stepLength, ramp);
          return joints[Joint.ankle + 1];
        };
        for (const step of [0, Math.PI / 2, Math.PI]) {
          const sole = soleAt(step);
          for (const offset of [-0.08, 0.24]) {
            const [x, y, z] = at(sole, [ankle[0], 0, ankle[2] + offset]);
            assert.ok(Math.abs(y - floorAt(road, x, z)) < 0.001, `map ${map} yaw ${yaw} step ${step}`);
          }
        }
        for (const side of [-1, 1]) {
          const edge = (side * (axisX ? road.w : road.d)) / 2;
          const toeY = (s: number) => at(soleAt(0, s), [ankle[0], 0, ankle[2] + 0.24])[1];
          assert.ok(Math.abs(toeY(edge + 0.0001) - toeY(edge - 0.0001)) < 0.001, 'continuous at landing');
        }
      }
    }
  }
});

void test('body and boot shadows sit on the same road plane when turning', () => {
  const { camera, env } = scene();
  for (const road of camera.layout.solids) {
    if (road.approach !== 'slope') continue;
    const { x, z } = road;
    const y = floorAt(road, x, z);
    camera.eye = [x, y + 1, z - 4];
    let contacts = 0;
    const stage: Stage = {
      light() {},
      draw(key, _model, root = ID) {
        if (key !== 'contact') return;
        contacts++;
        const height = root[7] - floorAt(road, root[3], root[11]);
        assert.ok(height > 0 && height < 0.04);
        for (const side of [-1, 1]) {
          const [a, b, c] = at(root, [0.5, 0, side * 0.5]);
          assert.ok(Math.abs(b - floorAt(road, a, c) - height) < 0.001);
        }
      },
    };
    drawEnemy(stage, { ...exhibitEnemy(0, false, 0.7), x, y, z }, env, camera);
    assert.equal(contacts, 3);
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

void test('wyvern and roc wing tips flex at the wrist and stay attached through the entire beat', () => {
  for (const boss of [false, true]) {
    const { camera, stage, env, bodies } = responseScene();
    const mob = exhibitEnemy(boss ? BossId.TempestRoc : EnemyId.Wyvern, boss);
    for (let i = 0; i <= 60; i++) {
      env.still = i === 60;
      env.time += env.dt;
      drawEnemy(stage, mob, env, camera);
      const { pose } = bodies[i];
      for (const side of [0, 1]) {
        const wing = pose[Joint.wing + side]!,
          wrist = pose[Joint.wrist + side]!;
        const d = 2 * side - 1;
        const hinge = (m: M) => at(m, boss ? [d * 0.954, 1.437, 0.19] : [d * 0.894, 1.633, 0.271]);
        const root = hinge(wing);
        assert.ok(hinge(wrist).every((x, j) => Math.abs(x - root[j]) < 1e-6));
        if (env.still) assert.deepEqual(wing, wrist);
        else assert.notDeepEqual(wing, wrist);
      }
    }
  }
});

void test('enemy eyelids share the moving socket, freeze mid-blink and rest open with reduced motion', () => {
  for (const [kind, boss] of [
    [EnemyId.Grunt, false],
    [EnemyId.MirrorWisp, false],
    [BossId.TempestRoc, true],
  ] as const) {
    const { camera, stage, env, bodies } = responseScene();
    const mob = exhibitEnemy(kind, boss);
    const parent = mob.kind === EnemyId.MirrorWisp ? Joint.chest : Joint.head;
    env.time = 3.63 / (boss ? 0.77 : 0.938);
    drawEnemy(stage, mob, env, camera);
    const shut = bodies[0].pose;
    assert.notDeepEqual(shut[Joint.gaze], shut[parent]);
    mob.frozen = true;
    env.time += 0.28;
    drawEnemy(stage, mob, env, camera);
    assert.deepEqual(bodies[1].pose[Joint.gaze], shut[Joint.gaze]);
    mob.frozen = false;
    env.time += 0.28;
    drawEnemy(stage, mob, env, camera);
    assert.deepEqual(bodies[2].pose[Joint.gaze], bodies[2].pose[parent]);
    env.still = true;
    env.time -= 0.56;
    drawEnemy(stage, mob, env, camera);
    assert.deepEqual(bodies[3].pose[Joint.gaze], bodies[3].pose[parent]);
  }
});

void test('freezing holds the running, casting and flying rigs mid-pose until thaw', () => {
  for (const kind of [2, 4, 7, 12]) {
    const { camera, stage, env, bodies } = responseScene();
    const mob = exhibitEnemy(kind, false);
    for (let i = 0; i < 12; i++) {
      env.time += env.dt;
      mob.frozen = i >= 5 && i < 11;
      if (kind === 4) mob.tell = 24;
      else if (!mob.frozen) mob.z += 0.1;
      drawEnemy(stage, mob, env, camera);
    }
    for (const frame of bodies.slice(5, 11)) assert.deepEqual(frame.pose, bodies[4].pose);
    assert.notDeepEqual(bodies[11].pose, bodies[4].pose);
  }
});

void test('fast enemies extend their stride and heavy attacks recover more slowly', () => {
  const span = stepSpan(4.1, 0.78);
  assert.ok(span > stepLength && 4.1 / (2 * span * 0.78) < 2.2);
  assert.equal(stepSpan(1.5, 1.43), stepLength);
  for (const heavy of [true, false]) {
    assert.equal(attackStroke(0, heavy), 0);
    assert.ok(attackStroke(0.09, heavy) > 0.88);
    assert.equal(attackStroke(0.6, heavy), 0);
  }
  assert.ok(attackStroke(0.35, true) > 0.3);
  assert.equal(attackStroke(0.35, false), 0);
});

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
    for (const id of boss ? maps.keys() : enemyKinds) {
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
