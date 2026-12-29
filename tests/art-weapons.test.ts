import test from 'node:test';
import assert from 'node:assert/strict';
import { actor } from '../apps/client/render/actors/actors';
import { J } from '../apps/client/render/actors/costumes';
import { at, build, ID, Mat, type Geometry, type M } from '../apps/client/render/core/sculpt';
import { weaponModel } from '../apps/client/render/actors/weapons';

// Sample all layers under an orthographic ray, including covered surfaces.
function layers({ vertices, indices }: Geometry, x: number, y: number) {
  const packed = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  const hits: { z: number; material: number; joint: number }[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8,
      b = indices[i + 1] * 8,
      c = indices[i + 2] * 8;
    const bx = vertices[b] - vertices[a],
      by = vertices[b + 1] - vertices[a + 1];
    const cx = vertices[c] - vertices[a],
      cy = vertices[c + 1] - vertices[a + 1];
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-10) continue;
    const localX = x - vertices[a],
      localY = y - vertices[a + 1];
    const u = (localX * cy - localY * cx) / det;
    const v = (bx * localY - by * localX) / det;
    if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
    const z = (1 - u - v) * vertices[a + 2] + u * vertices[b + 2] + v * vertices[c + 2];
    hits.push({ z, material: packed[a + 6] >>> 24, joint: vertices[a + 7] });
  }
  return hits;
}

function visibleMaterial(mesh: Geometry, y: number, face: number) {
  let nearest = -Infinity;
  let material = -1;
  for (const hit of layers(mesh, 0, y)) {
    if (face * hit.z > nearest) {
      nearest = face * hit.z;
      material = hit.material;
    }
  }
  return material;
}

function posedHero(classId: number, species: number, detail: number, speed: number) {
  let posed: { mesh: Geometry; torso: M } | undefined;
  actor(
    {
      light() {},
      draw(key, model, _root, _color, _opacity, _layer, joints) {
        if (!key.startsWith('hero') || !joints) return;
        const mesh = typeof model === 'function' ? build(model, detail) : model;
        const vertices = mesh.vertices.slice();
        for (let i = 0; i < vertices.length; i += 8) {
          const joint = joints[vertices[i + 7]]!;
          vertices.set(at(joint, [vertices[i], vertices[i + 1], vertices[i + 2]]), i);
        }
        posed = { mesh: { ...mesh, vertices }, torso: joints[J.torso]! };
      },
    },
    ID,
    { classId, appearance: { species, cape: 3 } },
    { time: 1.57, speed, battle: speed > 0, detail },
  );
  assert.ok(posed);
  return posed;
}

for (const { classId, item, sides, uncut } of [
  {
    classId: 0,
    item: 'shield',
    sides: [
      [-0.12, 0.24],
      [0.16, 0.04],
    ],
    uncut: [
      [0, 0.141],
      [0.165, -0.04],
      [0.055, -0.155],
    ],
  },
  {
    classId: 3,
    item: 'quiver',
    sides: [
      [0.135, 0.3],
      [-0.129, 0.026],
    ],
    uncut: [
      [0, 0.12],
      [-0.097, -0.026],
    ],
  },
]) {
  await test('The ' + item + ' remains visible without a cape at rest and at a sprint', () => {
    for (const species of [0, 3]) {
      // Beastfolk carry a shorter shield to clear the tail.
      const probes = species === 3 && classId === 0 ? sides : [...sides, ...uncut];
      for (const detail of [0, 1, 2]) {
        for (const speed of [0, 9.5]) {
          const { mesh, torso } = posedHero(classId, species, detail, speed);
          for (const [px, py] of probes) {
            const [x, y] = at(torso, [px, py, -0.23]);
            const hits = layers(mesh, x, y);
            const probe = JSON.stringify({ item, species, detail, speed, px, py });
            assert.ok(!hits.some((h) => h.material === Mat.Drape), probe);
            assert.ok(
              hits.some((h) => h.joint === J.torso && h.material === Mat.Wood && h.z < torso[11]),
              probe,
            );
          }
        }
      }
    }
  });
}

await test('Both faces of each sword expose the elemental inlay along the tapered groove', () => {
  for (const [id, tip] of [
    [9, 1.395],
    [10, 0.63],
    [13, 1.07],
  ]) {
    for (const detail of [0, 1, 2])
      for (const finish of [0, 1, 2, 3, 4] as const) {
        const blade = build((s) => weaponModel(s, id, 0, 0, finish), detail);
        const guard = 0.187;
        for (const face of [-1, 1]) {
          for (const fraction of [0.141, 0.32, 0.58, 0.696]) {
            const y = guard + (tip - guard) * fraction;
            const material = visibleMaterial(blade, y, face);
            assert.ok(
              material === Mat.Light || material === Mat.Crystal,
              `Weapon ${id} detail ${detail}, finish ${finish}, face ${face}, height ${y} shows material ${material}`,
            );
          }
        }
      }
  }
});
