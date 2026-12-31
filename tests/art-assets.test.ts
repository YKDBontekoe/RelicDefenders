import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { brushPixels } from '../apps/client/render/core/texture';
import { decodeTexture } from '../apps/client/render/core/model-bank';
import {
  type ModelCatalog,
  type FileRecord,
  relicParts,
  relicDuration,
} from '../apps/client/render/world/reliquary';
import {
  at,
  T,
  type V,
  type M,
  dot,
  build,
  sub,
  cross,
  point,
  sum,
  scale,
} from '../apps/client/render/core/sculpt';
import { drawEnemy } from '../apps/client/render/bestiary/bestiary';
import { Director, castSolid } from '../apps/client/render/core/camera';
import { layout, approachHeight } from '../packages/content/layout';
import { bodyAt, move } from '../packages/sim/move';
import { causeway } from '../apps/client/render/world/crossings';
import { showCamp } from '../apps/client/render/core/menus';
import { staff, eyeHeight } from '../apps/client/render/actors/portraits';
import { staffModel } from '../apps/client/render/actors/uniforms';
import { attendant, routine, staffPose } from '../apps/client/render/world/people';
import { heroModel, J } from '../apps/client/render/actors/costumes';
import { actor } from '../apps/client/render/actors/actors';
import { tracer } from '../apps/client/render/core/effects';
import { interactables } from '../apps/client/render/world/shrines';
import { MissionScene } from '../apps/client/render/core/mission';
import { DetailQueue, trimModels, type DetailJob } from '../apps/client/render/core/details';
import { muzzle } from '../apps/client/render/actors/weapons';
import { regionStyle } from '../apps/client/render/world/regions';
import type { View } from '../apps/client/render/core/api';
import {
  advanceStride,
  footCycle,
  strideLength,
  steps,
  walkSurface,
} from '../apps/client/render/actors/locomotion';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { defaultAppearance } from '../packages/progression/catalog';
import { npcs, classes, maps } from '../packages/content';
import { combatState, target } from './client.fixture';

const base = 'apps/client/public/models/';
const catalog: ModelCatalog = JSON.parse(await readFile(base + 'catalog.json', 'utf8'));
async function checked(r: FileRecord) {
  const bytes = await readFile(base + r.file);
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash, r.sha256);
  assert.equal(bytes.byteLength, r.bytes);
  assert.ok(r.file.includes(hash.slice(0, 20)));
  return new Uint8Array(bytes);
}
await test('Packed art textures match the generator byte for byte', async () => {
  const brush = await checked(catalog.surface);
  const pixels = await decodeTexture(brush.buffer, catalog.tiles);
  assert.deepEqual(pixels, brushPixels());
  const palette = await checked(catalog.colors);
  const swatches = await decodeTexture(palette.buffer, catalog.swatches);
  assert.equal(swatches.length, catalog.swatches ** 2 * 4);
  await assert.rejects(decodeTexture(palette.buffer, 7), /layout/);
});
await test('Reference and Meshopt Heartstones have equal attributes, pivots, valid faces and animation channels', async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const reference = await io.read('assets/models/Heartstone.reference.glb');
  const glb = await checked(catalog.heartstone);
  const packed = await io.readBinary(glb);
  const a = reference.getRoot(),
    b = packed.getRoot();
  assert.equal(b.listNodes().length, a.listNodes().length);
  assert.equal(a.listNodes().filter((n) => n.getName().startsWith('FX_')).length, 2);
  assert.equal(b.listMeshes().length, relicParts.length);
  assert.equal(b.listAnimations().length, 1);
  assert.equal(b.listAnimations()[0].getName(), catalog.clip.name);
  assert.equal(b.listMaterials().filter((m) => m.getAlphaMode() === 'BLEND').length, 1);
  const channels = b.listAnimations()[0].listChannels();
  assert.equal(channels.length, relicParts.length * 2);
  for (const ch of channels) {
    const sampler = ch.getSampler()!;
    assert.equal(sampler.getInput()?.getArray()?.at(-1), relicDuration);
    assert.ok(sampler.getOutput()?.getArray()?.every(Number.isFinite));
  }
  let triangles = 0,
    vertices = 0;
  for (const [j, m] of b.listMeshes().entries()) {
    const source = a.listMeshes()[j].listPrimitives()[0],
      target = m.listPrimitives()[0];
    assert.equal(m.getName(), relicParts[j].name);
    for (const name of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0']) {
      assert.deepEqual(target.getAttribute(name)!.getArray(), source.getAttribute(name)!.getArray());
    }
    const positions = target.getAttribute('POSITION')!.getArray()!;
    const normals = target.getAttribute('NORMAL')!.getArray()!;
    const uv = target.getAttribute('TEXCOORD_0')!.getArray()!;
    const faces = target.getIndices()!.getArray()!;
    assert.equal(positions.length, normals.length);
    assert.ok(uv.every((x) => Number.isFinite(x) && x > 0 && x < 1));
    assert.ok(positions.every((x) => Number.isFinite(x) && Math.abs(x) < 1.2));
    for (let i = 0; i < normals.length; i += 3)
      assert.ok(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < 1e-5);
    const position = (j: number): V => [positions[3 * j], positions[3 * j + 1], positions[3 * j + 2]];
    for (let i = 0; i < faces.length; i += 3) {
      const v = position(faces[i]);
      const n = cross(sub(position(faces[i + 1]), v), sub(position(faces[i + 2]), v));
      assert.ok(dot(n, n) > 1e-18);
    }
    triangles += faces.length / 3;
    vertices += positions.length / 3;
  }
  assert.deepEqual(catalog.geometry, { triangles, vertices, parts: relicParts.length });
});
await test('the resident is fully dressed on arrival and through the first and last frames of conversation', () => {
  const camera = new Director();
  camera.layout = layout(10);
  const env = { camera, time: 2, dt: 1 / 60, resolution: 1, mood: DAY, low: true };
  for (const { id } of staff) {
    const worker = camera.layout.npcs[id],
      place = camera.layout.visits[id];
    camera.eye = [worker.x, worker.y + 2, worker.z + 7];
    function appearance(speaker: number, blend: number, visitor?: V) {
      camera.speaker = speaker;
      camera.dialogueBlend = blend;
      let result: { detail: number; deferred: boolean } | undefined;
      const stage: Stage = {
        light() {},
        draw(key, _model, _root, _tint, _alpha, _layer, _joints, detail = 1, upgrade) {
          if (key === 'stewards/' + id) result = { detail, deferred: !!upgrade };
        },
      };
      attendant(stage, camera, env, id, false, visitor);
      return result;
    }
    const immediate = { detail: 1, deferred: false };
    assert.deepEqual(appearance(-1, 0), { detail: 1, deferred: true });
    assert.deepEqual(appearance(-1, 0, [place.x, place.y, place.z]), immediate);
    for (const k of [0.01, 0.45, 1, 0.04]) assert.deepEqual(appearance(id, k), immediate);
  }
});
await test('Hero and steward vertex streams contain complete finite poses', () => {
  const scene = layout(10);
  assert.equal(scene.npcs.length, staff.length);
  assert.equal(npcs.length, staff.length);
  const subjects = [
    ...classes.map((_, id) => build((s) => heroModel(s, defaultAppearance(id), id), 1)),
    ...staff.map((a) => build((s) => staffModel(s, a), 1)),
    ...classes.map((_, id) =>
      build((s) => heroModel(s, { ...defaultAppearance(id), species: 3, cape: 1 }, id), 1),
    ),
  ];
  for (const g of subjects) {
    const count = g.vertices.length / 8;
    assert.ok(count > 1000 && g.indices.length > 3000);
    assert.ok(g.indices.every((i) => i < count));
    for (let k = 0; k < g.vertices.length; k += 8) {
      const v = g.vertices;
      assert.ok(Number.isFinite(v[k] + v[k + 1] + v[k + 2]));
      assert.ok(
        Math.max(Math.abs(v[k]), Math.abs(v[k + 1]), Math.abs(v[k + 2])) < 2.5,
        'Model vertex escaped local rig',
      );
      const magnitude = Math.hypot(v[k + 3], v[k + 4], v[k + 5]);
      assert.ok(magnitude > 0.999 && magnitude < 1.001);
      assert.ok(Number.isInteger(v[k + 7]) && v[k + 7] >= 0 && v[k + 7] < g.joints);
    }
  }
  for (const p of staff) {
    const worker = scene.npcs[p.id];
    assert.ok(eyeHeight(p.id) > 1.3 && eyeHeight(p.id) < 2.05);
    const base = T(...point(worker), worker.yaw, 0, 0, p.width, p.height, p.depth);
    const mesh = subjects[classes.length + p.id];
    const visited = new Set<number>();
    for (let i = 7; i < mesh.vertices.length; i += 8) visited.add(mesh.vertices[i]);
    for (let i = 0; i <= 30; i++) {
      const pose = staffPose(base, p, 0.217 * i, i / 30);
      for (const joint of visited)
        assert.ok(
          pose.matrices[joint]?.every(Number.isFinite),
          'Missing animation channel ' + joint + ' for ' + npcs[p.id].name,
        );
    }
  }
  const contact = at(routine(1, 0, 0).tool, [0, 0.314, 0.1115]);
  assert.ok(Math.hypot(...sub(contact, [0.276, 0.954, 0.567])) < 0.001, 'Hammer meets hot bar');
});
await test('Both planted soles stay in world space at constant speed across all six rigs', () => {
  const feet: V[] = [];
  const stage: Stage = {
    draw(key, _shape, _root, _c, _alpha, _layer, joints) {
      if (!key.startsWith('hero') || !joints) return;
      for (const [index, socket] of [J.footR, J.footL].entries()) {
        feet[index] = at(joints[socket]!, [0, -0.09, 0.031]);
      }
    },
    light() {},
  };
  for (const [id] of classes.entries())
    for (const speed of [1.32, 4.63, 8.231])
      for (const direction of [0, 0.83, Math.PI * 0.5, Math.PI]) {
        const span = strideLength(speed),
          yaw = 1.573;
        for (let i = 0; i < 2; i++) {
          let plant: V | undefined;
          for (let j = 0; j <= 16; j++) {
            const distance = (i * 0.5 - 0.061 + j * 0.007625) * span;
            const a = yaw + direction,
              step = (distance * 2 * Math.PI) / span;
            const root = T(Math.sin(a) * distance, 0, Math.cos(a) * distance, yaw);
            actor(
              stage,
              root,
              { classId: id },
              {
                battle: true,
                speed,
                sidestep: direction,
                time: distance / speed,
                step,
                detail: 0,
                surface: () => 0,
              },
            );
            assert.equal(footCycle(step, i ? -1 : 1, speed).lift, 0);
            assert.ok(feet[i][1] >= 0 && feet[i][1] < 0.002);
            plant ??= feet[i];
            assert.ok(Math.hypot(...sub(plant, feet[i])) < 1e-6, 'A planted foot moved');
          }
        }
      }
});
await test('Blocked feet settle at walls and stewards, then sidestep along the resolved path', () => {
  for (const steward of [false, true]) {
    const scene = layout(10);
    const p = bodyAt({ x: 0, y: 0, z: 0 });
    scene.solids = steward ? [] : [{ x: 0, z: 3, y: 0, w: 40, d: 1, h: 3, kind: 'wall' }];
    scene.npcs = steward ? [{ x: 0, z: 3, y: 0, yaw: Math.PI }] : [];
    const state = { x: p.x, z: p.z, gait: 1.55, strafe: 0, speed: 0 };
    const advance = (x: number) => {
      const start = { ...p };
      move(p, { seq: 0, x, z: 1, yaw: 0, pitch: 0 }, scene);
      // The local view samples a fractional pose between fixed ticks.
      const half = { ...p, x: (start.x + p.x) / 2, z: (start.z + p.z) / 2 };
      advanceStride(state, half, p.yaw, 1 / 60);
      const before = { ...p };
      advanceStride(state, p, p.yaw, 1 / 60);
      assert.deepEqual(p, before);
    };
    for (let i = 0; i < 6; i++) advance(0);
    assert.ok(state.speed > 5);
    for (let i = 0; i < 24; i++) advance(0);
    assert.ok(p.vz > 6 && state.speed < 0.001);
    for (const side of [-1, 1]) assert.ok(footCycle(state.gait, side, state.speed).lift < 0.001);
    if (!steward) {
      for (let i = 0; i < 23; i++) advance(1);
      assert.ok(Math.abs(state.speed - p.vx) < 0.001);
      assert.ok(Math.abs(state.strafe - Math.PI / 2) < 0.001);
    }
    const gait = state.gait;
    advanceStride(state, { ...p, z: p.z + 9 }, p.yaw, 1 / 60);
    assert.equal(state.gait, gait, 'Teleport advanced the foot cycle');
  }
});
await test('Stone and timber courses close every deck at the walkable height', () => {
  for (let map = 0; map < 10; map++) {
    const style = regionStyle(map);
    for (const q of layout(map, 714).solids.filter((s) => s.approach === 'crossing')) {
      for (const detail of [0, 1]) {
        const { vertices: v, indices } = build((s) => causeway(s, style, q, map), detail);
        let area = 0;
        // Only the walking surface lies exactly at h. Rails, thresholds
        // and the foundation have their own distinct elevations.
        for (let i = 0; i < indices.length; i += 3) {
          const a = indices[i] * 8,
            b = indices[i + 1] * 8,
            c = indices[i + 2] * 8;
          if ([a, b, c].some((j) => Math.abs(v[j + 1] - q.h) > 1e-6)) continue;
          const twice = (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2]);
          assert.ok(twice > 0);
          area += twice * 0.5;
        }
        assert.ok(
          Math.abs(area - q.w * q.d) < 0.0001,
          'Deck area in map ' + map + ' differs by ' + (area - q.w * q.d),
        );
      }
    }
  }
});
await test('Walkable bridge tops and all stair treads stay aligned with the lane height envelope', () => {
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714);
    for (const s of scene.solids) {
      if (s.approach === 'crossing') {
        const h = s.y + s.h;
        assert.equal(walkSurface(scene, map, s.x, s.z, h), h);
        assert.equal(approachHeight(scene, s.x, s.z), h);
        if (s.y > 1) assert.ok(walkSurface(scene, map, s.x, s.z, 0) < 0.1, 'Underpass reached bridge deck');
      }
      if (s.approach === 'steps') {
        const count = steps(s.h);
        for (let i = 0; i < count; i++) {
          const z = s.z + ((i + 0.5) / count - 0.5) * s.d;
          const h = approachHeight(scene, s.x, z);
          const foot = walkSurface(scene, map, s.x, z, h);
          assert.ok(
            Math.abs(foot - h) < (i === count - 1 ? 0.093 : 1e-5),
            'Incorrect foot height on step ' + i + ' in region ' + map,
          );
        }
      }
    }
  }
  const fort = layout(10);
  for (const p of fort.visits) assert.ok(walkSurface(fort, 10, p.x, p.z, p.y) > 0.046);
  for (let i = 0; i < 4; i++) {
    const crossing = T(0, 0, 0, (Math.PI * i) / 2);
    for (const x of [-1.51, 0, 1.51]) {
      for (const z of [8.14, 8.691, 9.12]) {
        const p = at(crossing, [x, 0, z]);
        assert.equal(walkSurface(fort, 10, p[0], p[2], 0), 0.051);
      }
    }
    const bank = at(crossing, [2.1, 0, 8.4]);
    assert.equal(walkSurface(fort, 10, bank[0], bank[2], 0), 0.043);
  }
});
await test('Projection, slope, wall and ceiling picking use the same metre coordinates', () => {
  const scene = layout(0);
  const ramp = scene.solids.find((s) => s.kind === 'ramp')!;
  for (const f of [0.12, 0.51, 0.89]) {
    const o: V = [ramp.x, ramp.y + ramp.h + 10, ramp.z + (f - 0.5) * ramp.d];
    const h = castSolid(o, [0, -1, 0], ramp)!;
    assert.equal(h.surface, 'ground');
    assert.ok(Math.abs(o[1] - h.time - (ramp.y + f * ramp.h)) < 1e-6);
  }
  const bridge = scene.solids.find((s) => s.kind === 'bridge')!;
  assert.equal(castSolid([bridge.x, bridge.y - 1, bridge.z], [0, 1, 0], bridge)?.surface, 'ceiling');
  assert.equal(
    castSolid([bridge.x + bridge.w, bridge.y + bridge.h / 2, bridge.z], [-1, 0, 0], bridge)?.surface,
    'wall',
  );
  const camera = new Director();
  for (const [w, h] of [
    [1024, 768],
    [1600, 900],
    [2560, 720],
  ]) {
    camera.update({ mode: 'title' }, w, h, 0.016);
    for (const [x, y] of [
      [0.03, 0.04],
      [0.52, 0.451],
      [0.891, 0.783],
    ]) {
      const ray = camera.ray(x * w, y * h),
        o = ray.origin,
        d = ray.direction;
      const projected = camera.project(o.x + d.x * 6, o.y + d.y * 6, o.z + d.z * 6);
      assert.ok(projected.visible);
      assert.ok(Math.abs(projected.x - x * w) < 0.001 && Math.abs(projected.y - y * h) < 0.001);
    }
    const lead = camera.project(-0.079, 1.67, -0.384);
    assert.ok(lead.visible && lead.x > w * 0.67 && lead.x < w * 0.8);
  }
});
await test('All four camp members fit between the navigation and the journal', () => {
  const c = new Director();
  for (const [w, h] of [
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2560, 720],
  ]) {
    for (let count = 1; count <= 4; count++) {
      const heroes = Array.from({ length: 4 }, (_, i) => (i < count ? { classId: i } : null));
      c.update({ mode: 'camp', heroes }, w, h, 1 / 60);
      const pins = c.campSlots.slice(0, count).map(([x, , z]) => c.project(x, 2.19, z));
      for (const [i, p] of pins.entries()) {
        assert.ok(p.visible && p.x / w > 0.317 && p.x / w < 0.686 && p.y / h > 0.12 && p.y / h < 0.4);
        for (const q of pins.slice(i + 1)) assert.ok(Math.abs(q.x - p.x) > Math.min(w * 0.082, h * 0.155));
      }
    }
  }
});
await test('The four-member camp keeps the rifle, sword and fire visually separate', () => {
  const c = new Director();
  const heroes = [2, 0, 1, 3].map((classId) => ({ classId }));
  const view = { mode: 'camp' as const, heroes };
  for (const [w, h] of [
    [1024, 768],
    [1280, 720],
    [2560, 720],
  ]) {
    for (let i = 0; i < 30; i++) {
      c.update({ ...view, yaw: i * 0.49 }, w, h, 1 / 60);
      const matrices = new Map<string, M>();
      const flames: M[] = [];
      const stage: Stage = {
        light() {},
        draw(key, _shape, world) {
          if (world) matrices.set(key, world);
          if (world && key === 'bonfire/veil') flames.push(world);
        },
      };
      showCamp(
        stage,
        view,
        { camera: c, time: i * 0.31, dt: 1 / 60, low: false, mood: regionStyle(0).mood, resolution: 1 },
        c,
      );
      const project = (key: string, p: V) => c.project(...at(matrices.get(key)!, p));
      const fire = project('fire-circle', [0, 0.51, 0]);
      const tip = project('weapon/9/0/0', [0, 1.395, 0]);
      const guard = project('weapon/9/0/0', [-0.278, 0.234, 0]);
      const gun = project('weapon/0/0/0', muzzle(0));
      assert.ok(tip.x - fire.x > h * 0.044, 'Sword resting in flames');
      assert.ok(guard.x - gun.x > h * 0.025, 'Rifle reaches the sword guard');
      assert.ok(flames.length);
      for (const flame of flames) {
        const edge = c.project(...at(flame, [0, 0.445, 0]));
        assert.ok(tip.x - edge.x > 0.015 * h, 'A plume crossed the blade');
      }
    }
  }
});
await test('The entrance lens holds the boss above the caption and immediately restores field visibility', () => {
  const snapshot = combatState();
  const view = { mode: 'mission' as const, snapshot, me: 'a' };
  for (const [id, def] of maps.entries()) {
    snapshot.map = id;
    for (const [gate, next] of layout(id, snapshot.config.seed).lanes) {
      const boss = target({
        ...gate,
        y: gate.y + (id === 6 ? 3.2 : 0),
        kind: -1,
        boss: id,
        yaw: Math.atan2(next.x - gate.x, next.z - gate.z),
      });
      snapshot.enemies = [boss];
      for (const w of [1280, 2560]) {
        const c = new Director();
        snapshot.bossIntro = 64;
        c.update(view, w, 720, 1 / 60);
        const [x, y, z] = point(boss);
        const top = c.project(x, y + def.height, z),
          low = c.project(x, y, z);
        assert.ok(
          c.entrance && Math.abs(top.x - w / 2) < 0.001 && top.y > 88 && low.y < 534 && low.y - top.y > 310,
          def.boss,
        );
        const front: V = [(x + c.eye[0]) * 0.5, (y + c.eye[1]) * 0.5, (z + c.eye[2]) * 0.5];
        assert.ok(c.coversEntrance(front, 0.5, 2));
        assert.ok(
          !c.coversEntrance([front[0] + c.right[0] * 4, front[1], front[2] + c.right[2] * 4], 0.5, 2),
        );
        for (const mode of [
          { building: true },
          { fixed: true },
          { reducedMotion: true },
          { overhead: true },
        ]) {
          c.update({ ...view, ...mode }, w, 720, 1 / 60);
          assert.ok(!c.coversEntrance(front, 0.5, 2));
        }
        c.update(view, w, 720, 1 / 60);
        snapshot.bossIntro = 0;
        c.update(view, w, 720, 1 / 60);
        assert.ok(!c.coversEntrance(front, 0.5, 2));
      }
    }
  }
});
await test('Approach all fourteen artisans on either shoulder and frame their eyes in conversation', () => {
  const snapshot = combatState(),
    fort = layout(10);
  snapshot.map = 10;
  snapshot.phase = 'fortress';
  const player = snapshot.players[0];
  for (const [id, p] of fort.visits.entries()) {
    const worker = fort.npcs[id];
    Object.assign(player, p);
    for (const shoulder of [-1, 1] as const) {
      for (const [w, h, distance, fov] of [
        [1280, 720, 4.7, 66],
        [1024, 768, 1.8, 60],
        [2560, 720, 4.7, 90],
      ]) {
        const c = new Director();
        const view = {
          mode: 'mission' as const,
          snapshot,
          me: player.id,
          yaw: p.yaw,
          pitch: -0.019,
          fov,
          distance,
          shoulder,
        };
        c.update(view, w, h, 1 / 60);
        const hip = c.project(p.x, 1.25, p.z);
        const face = c.project(worker.x, eyeHeight(id), worker.z);
        assert.ok(hip.visible && face.visible && hip.x > w * 0.12 && hip.x < w * 0.88);
        assert.ok(shoulder * (face.x - hip.x) > h * 0.091);
        c.update({ ...view, talkingTo: id, reducedMotion: true }, w, h, 1 / 60);
        const eyes = c.project(worker.x, eyeHeight(id), worker.z);
        assert.ok(
          eyes.visible && Math.abs(eyes.x / w - 0.368) < 0.005 && Math.abs(eyes.y / h - 0.32) < 0.007,
        );
        c.update({ ...view, reducedMotion: true }, w, h, 1 / 60);
        assert.equal(c.dialogueBlend, 0);
        const normal = c.project(p.x, 1.25, p.z);
        assert.ok(Math.abs(normal.x - w / 2) < Math.abs(hip.x - w / 2));
      }
    }
  }
});
await test('Permanent practice dummies allow a rested weapon in town until firing, aiming or locking on', () => {
  const s = combatState(),
    scene = new MissionScene(),
    camera = new Director();
  s.phase = 'fortress';
  s.map = 10;
  s.players.length = 1;
  s.enemies = [target({ kind: 20 })];
  const player = s.players[0];
  const style = regionStyle(10);
  const e = { camera, time: 0, dt: 1 / 60, low: false, mood: style.mood, resolution: 1 };
  let rifle: M | undefined;
  const stage: Stage = {
    light() {},
    draw(key, _shape, root) {
      if (key.startsWith('weapon/0/')) rifle = root;
    },
  };
  function render(options: Partial<Extract<View, { mode: 'mission' }>> = {}) {
    const view = { mode: 'mission' as const, me: player.id, snapshot: s, ...options };
    camera.update(view, 1280, 720, e.dt);
    rifle = undefined;
    scene.draw(stage, view, e, camera, style);
    assert.ok(rifle, 'Missing rifle model');
    return sub(at(rifle, muzzle(0)), at(rifle, [0, 0, 0]));
  }
  const rest = render();
  assert.ok(rest[0] < -0.5 && rest[1] < -0.1 && rest[2] < 0.36);
  assert.ok(render({ aiming: true })[2] > 0.69);
  assert.ok(render({ focusEnemy: s.enemies[0].id })[2] > 0.69);
  assert.ok(render({ firing: true })[2] > 0.69);
  assert.ok(render()[2] > 0.69, 'Weapon dropped while firing');
  e.dt = 0.075;
  for (let i = 0; i < 26; i++) render();
  assert.ok(render()[1] < -0.1);
  s.enemies.push(target({ kind: 1, id: 18 }));
  assert.ok(render()[2] > 0.69, 'Live opponent did not restore combat posture');
});
await test('Near-plane tracers and lever markers retain bounded screen widths at all lens angles', () => {
  const c = new Director(),
    snapshot = combatState();
  const view = { mode: 'mission' as const, me: 'a', snapshot };
  for (const fov of [60, 82, 120]) {
    c.update({ ...view, fov, smoothing: 0 }, 1280, 720, 1 / 60);
    const project = (m: M, p: V) => c.project(...at(m, p));
    let traces = 0,
      marks = 0;
    const stage: Stage = {
      light() {},
      draw(key, _shape, world, _tint, opacity, layer) {
        if (!world) return;
        if (key === 'tracer' || key === 'energy ribbon') {
          traces++;
          for (const [a, b] of [
            [
              [-1, 0, 0],
              [1, 0, 0],
            ],
            [
              [0, 1, -1],
              [0, 1, 1],
            ],
          ] as [V, V][]) {
            const A = project(world, a),
              B = project(world, b);
            assert.ok(Math.min(A.depth, B.depth) >= 0.249);
            assert.ok(Math.hypot(A.x - B.x, A.y - B.y) < (key === 'tracer' ? 4.75 : 15.59));
          }
        }
        if (key === 'handle diamond') {
          marks++;
          const delta = project(world, [0, -0.231, 0]).y - project(world, [0, 0.231, 0]).y;
          assert.ok(Math.abs(delta) < 28 && layer === 'translucent' && (opacity ?? 1) < 0.8);
        }
      },
    };
    const position = (x: number, z: number) => sum(c.eye, sum(scale(c.forward, z), scale(c.right, x)));
    for (const [a, b] of [
      [1.14, 1.13],
      [-12, 8],
      [7, -9],
      [20, 5],
      [-3, -1],
    ]) {
      for (const strong of [true, false])
        tracer(stage, c, position(-1.3, a), position(1.7, b), 0.877, 0xffcc11, 1, strong);
    }
    assert.equal(traces, 8);
    const r = regionStyle(snapshot.map);
    for (const d of [1.01, 2.1, 7.56, 27.87]) {
      const [x, y, z] = position(0.345, d);
      c.layout.switches = [{ x, y: y - 1.569, z }];
      interactables(stage, c, snapshot, {
        camera: c,
        time: 0,
        dt: 1 / 60,
        low: false,
        mood: r.mood,
        resolution: 1,
      });
    }
    assert.equal(marks, 4);
  }
});
await test('A camera turn preserves recent town meshes, then ages out cold scenes in bounded batches', () => {
  const models = new Map<string, { bytes: number; lastFrame: number }>();
  let bytes = 0;
  let frees = 0;
  const insert = (id: string, amount: number, lastFrame: number) => {
    models.set(id, { bytes: amount, lastFrame });
    bytes += amount;
  };
  const clean = (frame: number, low = false) =>
    trimModels(models, frame, bytes, low, (k, b) => {
      assert.ok(frame - b.lastFrame > 3, 'released a mesh still in use');
      assert.ok(models.delete(k));
      bytes -= b.bytes;
      frees++;
    });
  // A walk past the plaza, a turn behind the hero and the return to camp.
  for (let i = 0; i < 240; i++) insert('town' + i, 398_000, 1);
  for (let frame = 2; frame < 462; frame++) clean(frame);
  assert.equal(frees, 0);
  insert('camp', 20_000_000, 462);
  clean(463);
  assert.equal(frees, 8);
  for (let frame = 464; frame < 507; frame++) clean(frame);
  assert.ok(models.has('camp'));
  assert.ok(bytes < 104_000_000);
  for (let frame = 508; frame < 521; frame++) clean(frame, true);
  assert.ok(bytes <= 64_000_000);
  for (let frame = 521; frame < 1850; frame++) clean(frame);
  assert.equal(models.size, 0);
  assert.equal(bytes, 0);
});
await test('Detailed costumes transfer once per key and unavailable workers leave a synchronous path', () => {
  const jobs: DetailJob[] = [];
  let stops = 0;
  const service = {
    onmessage: undefined as Worker['onmessage'] | undefined,
    terminate() {
      stops++;
    },
    postMessage(job: DetailJob) {
      jobs.push(job);
    },
  };
  const detail = new DetailQueue(() => service as unknown as Worker);
  const recipe = { kind: 'steward' as const, id: 1 };
  assert.equal(detail.request('smith', recipe), null);
  assert.equal(detail.request('smith', recipe), null);
  assert.deepEqual(jobs, [{ key: 'smith', recipe }]);
  const mesh = build((s) => staffModel(s, staff[1]), 1);
  service.onmessage!.call(
    service as unknown as Worker,
    new MessageEvent('message', { data: { key: 'smith', mesh } }),
  );
  assert.equal(detail.request('smith', recipe), mesh);
  detail.dispose();
  assert.equal(stops, 1);
  assert.equal(detail.request('smith', recipe), undefined);
  const offline = new DetailQueue(() => {
    throw Error('disabled');
  });
  assert.equal(offline.request('smith', recipe), undefined);
});

await test('The last eleven boss ticks keep the reveal clear of the courtyard walls and return to the exact live shoulder', () => {
  const snapshot = combatState();
  const view = { mode: 'mission' as const, snapshot, me: 'a', yaw: 0.1, pitch: -0.07 };
  const encounter = new Director();
  const field = new Director();
  for (const [id, spec] of maps.entries()) {
    snapshot.map = id;
    for (const [gate, next] of layout(id, snapshot.config.seed).lanes) {
      const boss = target({
        ...gate,
        y: gate.y + (id === 6 ? 3.2 : 0),
        kind: -1,
        boss: id,
        yaw: Math.atan2(next.x - gate.x, next.z - gate.z),
      });
      snapshot.enemies = [boss];
      for (const [w, h] of [
        [1280, 720],
        [390, 844],
        [2560, 720],
      ]) {
        for (const count of [90, 64, 24, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) {
          snapshot.bossIntro = 0;
          field.update(view, w, h, 1 / 60);
          snapshot.bossIntro = count;
          encounter.update(view, w, h, 1 / 60);
          if (count) {
            const center = encounter.project(boss.x, boss.y + spec.height * 0.417, boss.z);
            assert.ok(
              center.visible && Math.abs(center.x - w / 2) < 0.01 && Math.abs(center.y - h / 2) < 0.01,
              spec.boss + ' at ' + count + ' ticks left the frame ' + JSON.stringify(center),
            );
          } else {
            assert.equal(encounter.entrance, undefined);
            assert.deepEqual(encounter.eye, field.eye);
            assert.deepEqual(encounter.forward, field.forward);
            assert.equal(encounter.fov, field.fov);
          }
        }
      }
    }
  }
});

await test('Portrait entrances fit the moving weapons and wings outside each boss collision volume', () => {
  const snapshot = combatState();
  const view = { mode: 'mission' as const, snapshot, me: 'a' };
  const w = 390,
    h = 844;
  for (const [id, spec] of maps.entries()) {
    snapshot.map = id;
    let left = Infinity,
      top = Infinity,
      bottom = -Infinity,
      right = -Infinity;
    let mesh: Float32Array | undefined;
    const mood = regionStyle(id).mood;
    for (const [gate, next] of layout(id, snapshot.config.seed).lanes) {
      const camera = new Director();
      const boss = target({
        ...gate,
        y: gate.y + (id === 6 ? 3.2 : 0),
        kind: -1,
        boss: id,
        flying: id === 6,
        yaw: Math.atan2(next.x - gate.x, next.z - gate.z),
      });
      snapshot.enemies = [boss];
      const stage: Stage = {
        light() {},
        draw(key, model, root, _, _opacity, _layer, joints) {
          if (!key.startsWith('foe/boss')) return;
          mesh ??= (typeof model === 'function' ? build(model, 1) : model).vertices;
          for (let i = 0; i < mesh.length; i += 8) {
            const p = camera.project(
              ...at(joints?.[mesh[i + 7]] ?? root!, [mesh[i], mesh[i + 1], mesh[i + 2]]),
            );
            left = Math.min(left, p.x);
            right = Math.max(right, p.x);
            top = Math.min(top, p.y);
            bottom = Math.max(bottom, p.y);
          }
        },
      };
      for (const count of [90, 64, 40, 22, 10, 1]) {
        snapshot.bossIntro = count;
        camera.update(view, w, h, 1 / 60);
        drawEnemy(
          stage,
          boss,
          { camera, time: (90 - count) / 30, dt: 1 / 60, low: false, mood, resolution: 1 },
          camera,
        );
      }
    }
    assert.ok(
      left > 5 && right < w - 5 && top > h * 0.07 && bottom < h * 0.76 && right - left > w * 0.55,
      spec.boss + ' bounds ' + [left, top, right, bottom].map(Math.round).join(' '),
    );
  }
});
