import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { brushPixels } from '../apps/client/render/texture';
import { decodeTexture } from '../apps/client/render/model-bank';
import {
  type ModelCatalog,
  type FileRecord,
  relicParts,
  relicDuration,
} from '../apps/client/render/reliquary';
import { at, T, type V, dot, build, sub, cross, point } from '../apps/client/render/sculpt';
import { Director, castSolid } from '../apps/client/render/camera';
import { layout } from '../packages/content/layout';
import { staff, eyeHeight } from '../apps/client/render/portraits';
import { staffModel } from '../apps/client/render/uniforms';
import { routine, staffPose } from '../apps/client/render/people';
import { heroModel } from '../apps/client/render/costumes';
import { defaultAppearance } from '../packages/progression/catalog';
import { npcs, classes } from '../packages/content';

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
await test('Hero and steward vertex streams contain complete finite poses', () => {
  const scene = layout(10);
  assert.equal(scene.npcs.length, staff.length);
  assert.equal(npcs.length, staff.length);
  const subjects = [
    ...classes.map((_, id) => build((s) => heroModel(s, defaultAppearance(id), id), 1)),
    ...staff.map((a) => build((s) => staffModel(s, a), 1)),
  ];
  for (const g of subjects) {
    const count = g.vertices.length / 8;
    assert.ok(count > 1000 && g.indices.length > 3000);
    assert.ok(g.indices.every((i) => i < count));
    for (let k = 0; k < g.vertices.length; k += 8) {
      const v = g.vertices;
      assert.ok(Number.isFinite(v[k] + v[k + 1] + v[k + 2]));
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
