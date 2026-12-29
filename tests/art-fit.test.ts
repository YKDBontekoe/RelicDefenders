import assert from 'node:assert/strict';
import test from 'node:test';
import { ClassId, classes } from '../packages/content';
import { BodyId, SpeciesId, defaultAppearance, hairStyles } from '../packages/progression/catalog';
import { actor } from '../apps/client/render/actors/actors';
import { bodyScale, heroModel, J } from '../apps/client/render/actors/costumes';
import { head } from '../apps/client/render/actors/faces';
import { type Stage } from '../apps/client/render/core/pipeline';
import { at, build, dot, ID, Mat, position, sub, T, vector, type M } from '../apps/client/render/core/sculpt';

// Intersect the actual triangles at the hairline, including both temples.
// Test in bind space to exclude shadow, glow and accessories hiding a hole.
function scalp(mesh: ReturnType<typeof build>, side: boolean) {
  const { vertices: v, indices } = mesh;
  const bits = new Uint32Array(v.buffer);
  const x = side ? 2 : 0,
    z = 2 - x;
  const spread = side ? 28 : 22;
  const skin = new Float32Array(2 * spread + 1),
    hair = new Float32Array(skin.length);
  for (const height of [0.081, 0.094, 0.109, 0.12]) {
    skin.fill(-1);
    hair.fill(-1);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 8,
        b = indices[i + 1] * 8,
        c = indices[i + 2] * 8;
      const material = bits[a + 6] >>> 24;
      if (material !== Mat.Hair && material !== Mat.Skin) continue;
      const ay = v[a + 1] - height,
        by = v[b + 1] - height,
        cy = v[c + 1] - height;
      if (ay < 0 === by < 0 && ay < 0 === cy < 0) continue;
      const target = material === Mat.Hair ? hair : skin;
      const ax = v[a + x],
        bx = v[b + x],
        cx = v[c + x];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-12) continue;
      const begin = Math.max(-spread, Math.ceil(Math.min(ax, bx, cx) * 250));
      const end = Math.min(spread, Math.floor(Math.max(ax, bx, cx) * 250));
      for (let j = begin; j <= end; j++) {
        const dx = j / 250 - cx;
        const u = ((by - cy) * dx - (cx - bx) * cy) / det;
        const w = ((cy - ay) * dx - (ax - cx) * cy) / det;
        if (u < -1e-6 || w < -1e-6 || u + w > 1.000001) continue;
        const depth = u * v[a + z] + w * v[b + z] + (1 - u - w) * v[c + z];
        target[spread + j] = Math.max(target[spread + j], depth);
      }
    }
    assert.ok(skin[spread] > 0);
    for (let j = 0; j < skin.length; j++) {
      if (skin[j] !== -1 && skin[j] + 0.0007 > hair[j])
        return { side, height, x: (j - spread) / 250, skin: skin[j], hair: hair[j] };
    }
  }
}

void test('the continuous crown covers the scalp at the front and temple with each cut and either hood', () => {
  const gaps: unknown[] = [];
  for (const detail of [0, 1, 2])
    for (const hair of hairStyles.keys())
      for (const id of [ClassId.Huntress, ClassId.Reaper, ClassId.Vanguard]) {
        const a = { ...defaultAppearance(id), species: SpeciesId.Dwarf, body: BodyId.Broad, hair };
        const mesh = build((s) => head(s, a, id), detail);
        const gap = scalp(mesh, false) ?? scalp(mesh, true);
        if (gap) gaps.push({ detail, cut: hair, id, ...gap });
      }
  assert.equal(gaps.length, 0, JSON.stringify(gaps.slice(0, 4)));
});

void test('construct hands, bare shoulders, necks and faces share the metal finish', () => {
  for (const id of classes.keys()) {
    const a = { ...defaultAppearance(id), species: SpeciesId.Construct };
    const { vertices: v } = build((s) => heroModel(s, a, id), 1);
    const bits = new Uint32Array(v.buffer);
    for (let i = 0; i < v.length; i += 8) assert.notEqual(bits[i + 6] >>> 24, Mat.Skin);
  }
});

void test('the coat seam meets and lifted panels stay clear of the ground through both halves of a stride', () => {
  let bones: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _recipe, _root, _tint, _alpha, _layer, joints) {
      if (key.startsWith('hero')) bones = joints!;
    },
  };
  for (const id of [ClassId.Arcanist, ClassId.Huntress, ClassId.Reaper, ClassId.Alchemist]) {
    const appearance = defaultAppearance(id);
    const { vertices: v } = build((s) => heroModel(s, appearance, id), 1);
    const panels: number[] = [];
    for (let i = 0; i < v.length; i += 8) if (v[i + 7] === J.panelL || v[i + 7] === J.panelR) panels.push(i);
    assert.ok(panels.length > 0);
    for (let i = 0; i < 16; i++) {
      const step = (i * Math.PI) / 8;
      actor(
        stage,
        ID,
        { classId: id, appearance },
        { time: step, speed: 7.8, step, battle: true, detail: 1, slide: i === 15 },
      );
      const seam = at(bones[J.skirt]!, [0, -0.23, -0.18]);
      for (const joint of [J.panelL, J.panelR]) assert.deepEqual(at(bones[joint]!, [0, -0.23, -0.18]), seam);
      for (const k of panels) assert.ok(at(bones[v[k + 7]]!, [v[k], v[k + 1], v[k + 2]])[1] > 0);
    }
  }
});

void test('the rising thigh stays below the belt face at a walk, run and sprint', () => {
  for (const id of classes.keys()) {
    const appearance = defaultAppearance(id);
    const { width, height } = bodyScale(appearance, id);
    // Cancel body proportions so the axes of the moving belt stay orthonormal.
    const root = T(0, 0, 0, 0, 0, 0, 1 / width, 1 / height, 1);
    const { vertices: v } = build((s) => heroModel(s, appearance, id), 1);
    const legs: number[] = [];
    for (let k = 0; k < v.length; k += 8) if (v[k + 7] === J.thighL || v[k + 7] === J.thighR) legs.push(k);
    let poses = 0;
    const stage: Stage = {
      light() {},
      draw(key, _body, _root, _tint, _opacity, _layer, joints) {
        if (!key.startsWith('hero')) return;
        poses++;
        const belt = joints![J.belt]!;
        const centre = position(belt),
          up = vector(belt, [0, 1, 0]),
          front = vector(belt, [0, 0, 1]),
          right = vector(belt, [1, 0, 0]);
        for (const k of legs) {
          const p = sub(at(joints![v[k + 7]]!, [v[k], v[k + 1], v[k + 2]]), centre);
          const y = dot(p, up);
          if (y < 0.015 || y > 0.065 || dot(p, front) < 0) continue;
          assert.ok(
            Math.hypot(dot(p, right) / 0.19, dot(p, front) / 0.158) < 1,
            `class ${id}, stride sample ${poses}`,
          );
        }
      },
    };
    for (const speed of [4.2, 6.4, 8.5])
      for (let i = 0; i < 32; i++) {
        const step = (i * Math.PI) / 16;
        actor(
          stage,
          root,
          { classId: id, appearance },
          { time: step / 10, step, speed, battle: true, detail: 1 },
        );
      }
    assert.ok(legs.length > 0);
    assert.equal(poses, 96);
  }
});
