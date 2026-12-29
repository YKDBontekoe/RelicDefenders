import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defenses, mortarDeadZone } from '../packages/content';
import { layout, floorAt } from '../packages/content/layout';
import { Director } from '../apps/client/render/core/camera';
import { drawTower } from '../apps/client/render/defenses/fortifications';
import {
  activationPhase,
  animateTower,
  Arm,
  Barrel,
  bowstring,
  bowTip,
  cycleTicks,
  demonstration,
  rows,
} from '../apps/client/render/defenses/defense-motion';
import { footing } from '../apps/client/render/defenses/defense-site';
import { shellPosition } from '../apps/client/render/core/effects';
import { exhibitTower } from '../apps/client/render/world/exhibits';
import { coverage } from '../apps/client/render/core/indicators';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import {
  ID,
  T,
  at,
  build,
  sub,
  sides,
  O,
  UP,
  type Geometry,
  type V,
} from '../apps/client/render/core/sculpt';
import { mapSector } from '../apps/client/play/tacticalMarkers';
import { defenseModels, upgrades, placementProfile, reachText } from '../apps/client/play/defensePlacement';

function fixture(kind: number, tier: number, variant: number, near: boolean) {
  const tower = exhibitTower(kind, 0.46, tier, variant);
  tower.aim = 0.93;
  tower.id = 35;
  if (kind === 14) tower.surface = 'ceiling';
  const camera = new Director();
  camera.eye = [0, 1, near ? -5 : -100];
  const env = { camera, time: 2, dt: 1 / 60, mood: DAY, resolution: 1, low: !near };
  let body: Geometry | undefined;
  const stage: Stage = {
    light() {},
    draw(key, recipe, _root, _tint, _alpha, _layer, _joints, detail = 1) {
      if (!body && key.startsWith('tower/' + kind + '/'))
        body = typeof recipe === 'function' ? build(recipe, detail) : recipe;
    },
  };
  const submit = (attack: number) => drawTower(stage, tower, env, camera, { attack });
  submit(0);
  assert.ok(body);
  return { tower, body, stage, camera, submit };
}
const gap = (a: V, b: V) => Math.hypot(...sub(a, b));

await test('All 24 defense activations visibly move bound vertices and reset on both LODs', () => {
  assert.equal(cycleTicks.length, defenses.length);
  for (const [kind, spec] of defenses.entries())
    for (const near of [false, true])
      for (const tier of [1, 5]) {
        for (const variant of tier === 1 ? [0] : [0, 7]) {
          const { tower, body } = fixture(kind, tier, variant, near);
          const root = T(2, 3, -4, 0.46, tower.surface === 'ceiling' ? Math.PI : 0);
          const pose = (p: number, still = false, clock = 1.2) =>
            animateTower(tower, root, p, clock, false, still);
          const idle = pose(0);
          const rest = pose(1);
          const points = body.vertices;
          let moving = 0,
            maxTravel = 0;
          const active = [0.16, 0.33, 0.64].map((k) => pose(k));
          for (let j = 0; j < points.length; j += 8) {
            const index = points[j + 7];
            const v: V = [points[j], points[j + 1], points[j + 2]];
            const pos = at(idle[index] ?? root, v);
            const travel = Math.max(...active.map((m) => gap(pos, at(m[index] ?? root, v))));
            assert.ok(Number.isFinite(travel) && travel < 3, spec.name + ' travel ' + travel);
            if (travel > 0.028) moving++;
            maxTravel = Math.max(maxTravel, travel);
            assert.ok(gap(pos, at(rest[index] ?? root, v)) < 0.00001, spec.name + ' reload');
          }
          const label = spec.name + ' tier ' + tier + (near ? ' near' : ' far');
          assert.ok(moving >= 8 && maxTravel > 0.071, label + ' ' + moving + ' moved ' + maxTravel);
          assert.deepEqual(pose(0.5, true, 1), pose(0.89, true, 11), label + ' reduced motion');
          tower.disabled = 9;
          assert.deepEqual(pose(0.5, false, 1), pose(0.9, false, 111), label + ' disabled');
        }
      }
});

await test('A server activation outlasts short trails and a delayed impact cannot retrigger it', () => {
  for (const [kind] of defenses.entries()) {
    const t = exhibitTower(kind);
    t.damage = 1300;
    assert.equal(activationPhase(t, 32), 0);
    t.activated = 100;
    const length = cycleTicks[kind];
    assert.equal(activationPhase(t, 98), 0);
    assert.equal(activationPhase(t, 100 + length * 0.5), 0.5);
    assert.equal(activationPhase(t, 100 + length), 0);
    t.damage += 430;
    assert.equal(activationPhase(t, 200), 0);
    t.activated = 200;
    assert.ok(activationPhase(t, 201) > 0);
    t.disabled = 1;
    assert.equal(activationPhase(t, 201), 0);
    assert.equal(demonstration(kind, 0.97), 0);
    assert.ok(demonstration(kind, 1.21) > 0);
    assert.equal(demonstration(kind, 3.54), 0);
  }
});

await test('Ballista strings meet the two bow tips and the same nock throughout draw and release', () => {
  for (const tier of [1, 3, 5])
    for (const surface of ['ground', 'wall', 'ceiling'] as const) {
      const tower = exhibitTower(12, 0.47, tier, 3);
      tower.surface = surface;
      tower.aim = 1.53;
      const root = T(-0.55, 3, 0.741, 0.47, 0, surface === 'ceiling' ? Math.PI : 0, 0.752);
      for (let i = 0; i <= 60; i++) {
        const m = animateTower(tower, root, i / 60, 1, false, false);
        for (const [j, d] of sides.entries()) {
          const end = at(m[Arm + j]!, bowTip(tier, d));
          assert.ok(gap(end, at(m[bowstring + j]!, O)) < 0.00001);
          const nock = at(m[Barrel]!, [0, 1.168, -0.379]);
          assert.ok(gap(nock, at(m[bowstring + j]!, UP)) < 0.00001);
        }
      }
    }
});
await test('Trench rows travel in order and the downward volley begins in the middle', () => {
  const trench = animateTower(exhibitTower(1), ID, 0.132, 0, false, false);
  const a = rows.map((j) => at(trench[j]!, O)[1]);
  assert.ok(a[2] > a[1] && a[1] > a[0]);
  const ceiling = animateTower(exhibitTower(14), T(0, 4, 0, 0, 0, Math.PI), 0.112, 0, false, false);
  const y = rows.map((j) => at(ceiling[j]!, O)[1]);
  assert.ok(y[1] < y[0] && y[0] === y[2]);
});

await test('Twin guns and lanterns emit from both moving sockets on every supported surface', () => {
  for (const k of [2, 6, 8, 10, 12, 17, 21]) {
    const { submit, tower } = fixture(k, 5, 7, true);
    const mounts =
      defenses[k].surface === 'any' ? (['ground', 'wall', 'ceiling'] as const) : (['ground'] as const);
    for (const surface of mounts) {
      tower.surface = surface;
      const resting = submit(0)!,
        active = submit(0.208)!;
      assert.equal(resting.exits.length, 2);
      assert.ok(gap(resting.exits[0], resting.exits[1]) > 0.13);
      assert.ok(gap(resting.exits[0], active.exits[0]) > 0.035, defenses[k].name + ' ' + surface);
      for (const p of active.exits) assert.ok(p.every(Number.isFinite));
    }
  }
  const origin: V = [0, 1.3, 1],
    to: V = [5, 3, -22];
  assert.deepEqual(shellPosition(origin, to, 0, 10), origin);
  assert.ok(shellPosition(origin, to, 0.5, 10)[1] > 12);
  assert.deepEqual(shellPosition(origin, to, 1, 10), to);
});

await test('The same equipped sector appears on the card, ground projection and north-up map', () => {
  const tower = exhibitTower(6, Math.PI / 2, 5, 7, 3);
  tower.arc = Math.PI * 0.734;
  tower.range = 19.52;
  const equipped = { kind: 6, range: 17.3, arc: Math.PI * 0.687, element: 2 };
  for (const moving of [false, true]) {
    const q = { ...tower, ...placementProfile(6, equipped, moving ? tower : undefined), valid: true };
    const expected = moving ? tower : equipped;
    const projected = mapSector(q, 8);
    assert.ok(projected.directional);
    assert.equal(projected.forward, 0);
    assert.equal(projected.outer, expected.range * 8);
    assert.ok(Math.abs(projected.end - projected.start - expected.arc!) < 0.00001);
    assert.equal(q.tier, moving ? 5 : 1);
    assert.equal(q.evolution, moving ? 3 : -1);
    assert.equal(q.element, expected.element);
    assert.equal(reachText(q), moving ? '19.5 m · 132°' : '17.3 m · 124°');
    let count = 0;
    coverage(
      {
        draw() {},
        light() {},
        field(_p, r, yaw, arc, _c, _s, _life, inner) {
          count++;
          assert.equal(r, expected.range);
          assert.equal(yaw, tower.yaw);
          assert.equal(arc, expected.arc);
          assert.equal(inner, 0);
          return true;
        },
      },
      new Director(),
      q,
      true,
      true,
    );
    assert.equal(count, 1);
  }
  const stale = placementProfile(12, equipped);
  assert.equal(stale.range, defenses[12].range);
  assert.equal(stale.arc, Math.PI * 0.75);
});

await test('The blind radius is horizontal, matches the rule, and is omitted for artillery without one', () => {
  for (const kind of [2, 10, 8]) {
    const t = exhibitTower(kind, 0);
    const inner = kind === 10 ? mortarDeadZone : 0;
    const sector = mapSector(t, 5);
    assert.equal(sector.inner, 5 * inner);
    assert.equal(sector.forward, -Math.PI / 2);
    assert.equal(sector.directional, kind === 2);
    if (kind === 10) assert.equal(reachText(t), '3.8–21 m · 360°');
    let calls = 0;
    coverage(
      {
        draw() {},
        light() {},
        field(_p, r, _yaw, _arc, _color, _brightness, _life, min) {
          calls++;
          assert.equal(r, t.range);
          assert.equal(min, inner);
          return true;
        },
      },
      new Director(),
      t,
      true,
    );
    assert.equal(calls, 1);
  }
});

await test('Ramp supports clear the uphill edge without lifting an unrelated mount or mutating the anchor', () => {
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714);
    const ramps = scene.solids.filter((s) => s.kind === 'ramp' && s.approach);
    assert.ok(ramps.length > 0);
    for (const ramp of ramps) {
      const t = { ...exhibitTower(8, 0, 5, 7), x: ramp.x, y: floorAt(ramp, ramp.x, ramp.z), z: ramp.z };
      const saved = structuredClone(t);
      const fit = footing(scene, t)!;
      const uphillX = t.x + Math.sin(fit.yaw) * fit.r;
      const uphillZ = t.z + Math.cos(fit.yaw) * fit.r;
      assert.ok(fit.lift + t.y >= floorAt(ramp, uphillX, uphillZ) + 0.1);
      assert.deepEqual(t, saved);
      assert.equal(footing(scene, { ...t, surface: 'wall' }), undefined);
      assert.equal(footing(scene, { ...t, surface: 'ceiling' }), undefined);
      assert.equal(footing(scene, { ...t, y: t.y + 1 }), undefined);
      const camera = new Director();
      camera.layout = scene;
      const pedestal: number[] = [];
      for (const ghost of [true, false]) {
        drawTower(
          {
            light() {},
            draw(key, _model, root) {
              if (key.startsWith('tower/8/')) pedestal.push(root![7]);
            },
          },
          t,
          { camera, mood: DAY, time: 1, dt: 0, low: false, resolution: 1 },
          camera,
          { ghost },
        );
      }
      assert.deepEqual(pedestal, [t.y + fit.lift, t.y + fit.lift]);
    }
  }
});

await test('Ceiling volleys feed six independent arrow tips and clear the display floor at full extension', () => {
  for (const [tier, variant] of [
    [1, 0],
    [5, 0],
    [5, 7],
  ]) {
    const { submit, stage, camera, tower, body } = fixture(14, tier, variant, true);
    const rest = submit(0)!;
    const active = submit(0.208)!;
    assert.equal(new Set(active.exits.map((v) => v.join(','))).size, 6);
    assert.ok(active.exits[0][1] < rest.exits[0][1] - 0.3);
    assert.equal(active.exits[4][1], rest.exits[4][1]);
    let lowest = Infinity;
    stage.draw = (name, _model, root, _color, _alpha, _layer, joints) => {
      if (!name.startsWith('tower/14/')) return;
      for (let i = 0; i < body.vertices.length; i += 8) {
        const p = body.vertices;
        lowest = Math.min(lowest, at(joints?.[p[i + 7]] ?? root!, [p[i], p[i + 1], p[i + 2]])[1]);
      }
    };
    for (let i = 0; i <= 24; i++)
      drawTower(stage, tower, { camera, time: 2, dt: 1 / 60, mood: DAY, resolution: 1, low: false }, camera, {
        inspect: true,
        attack: i / 24,
      });
    assert.ok(Number.isFinite(lowest) && lowest > 0.04, 'arrow clearance ' + lowest);
  }
});

await test('The Codex includes all 336 legal models and names each specialization and evolution from the upgrade menu', () => {
  let inspected = 0;
  for (const [kind, models] of defenseModels.entries()) {
    assert.deepEqual(
      [1, 2, 3, 4, 5].map((t) => models.filter((v) => v.tier === t).length),
      [1, 1, 2, 2, 8],
    );
    assert.equal(new Set(models.map((v) => v.name)).size, 14);
    for (const { tier, variant, name } of models) {
      const t = exhibitTower(kind, 0, tier, variant);
      if (tier >= 3) assert.ok(name.includes(upgrades({ kind, tier: 2 })[t.branch]));
      if (tier === 5) assert.ok(name.includes(upgrades({ kind, tier: 4 })[t.evolution]));
      inspected++;
    }
  }
  assert.equal(inspected, 336);
});

await test('Replay restarts each mechanism at the current orbit and reduced motion pauses all demonstrations', () => {
  const camera = new Director();
  for (const [id] of defenses.entries()) {
    const v = { mode: 'inspect', kind: 'defense', id, replay: 1, yaw: 1.04 } as const;
    const frame = (replay: number, reducedMotion = false) => {
      camera.update({ ...v, replay, reducedMotion }, 1280, 720, 1 / 60);
      return demonstration(id, 2.9, camera.showcase.replayAge);
    };
    assert.equal(frame(1), 0);
    for (let i = 0; i < 6; i++) frame(1);
    assert.ok(frame(1) > 0);
    const eye = camera.eye.slice();
    assert.equal(frame(2), 0);
    assert.deepEqual(camera.eye, eye);
    for (let i = 0; i < 6; i++) frame(2);
    assert.ok(frame(2) > 0);
    frame(3, true);
    assert.equal(camera.showcase.replayAge, undefined);
  }
});
