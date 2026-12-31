import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CompanionId } from '../packages/content/ids';
import { petForms, pets } from '../packages/content';
import { petAccessories } from '../packages/progression/catalog';
import { Director } from '../apps/client/render/core/camera';
import { B, eyeLine, flying } from '../apps/client/render/companions/companion-kit';
import { drawPet, petModel, type Companion, type PetPose } from '../apps/client/render/companions/companions';
import { NIGHT } from '../apps/client/render/world/regions';
import { build, type M } from '../apps/client/render/core/sculpt';

const camera = new Director();
function pose(spec: Companion, time: number, animation: PetPose = {}, still = false) {
  let key = '';
  let matrices: (M | undefined)[] = [];
  drawPet(
    {
      light() {},
      draw(id, _model, root, _color, _opacity, _layer, joints) {
        if (!id.startsWith('pet/')) return;
        assert.equal(key, '');
        key = id;
        matrices = [...joints!];
        matrices[B.body] = root;
      },
    },
    camera,
    { camera, dt: 1 / 60, time, low: false, still, mood: NIGHT, resolution: 1 },
    [0, 0, 0],
    0,
    spec,
    animation,
  );
  assert.ok(key);
  return { key, matrices };
}

await test('All growth stages, palettes and accessories fit the animated rig and geometry budgets', () => {
  for (const [kind, { name }] of pets.entries()) {
    const { matrices } = pose({ kind }, 1.275, { speed: 3, attention: 1, cast: 0.5 });
    const animated = matrices.map((m) => m?.every(Number.isFinite));
    // The last two entries are the forms of a mature companion.
    for (const [stage, form] of [[0], [1], [2], [2, 0], [2, 1]])
      for (const rare of [false, true])
        for (const accessory of petAccessories.keys())
          for (const detail of [0, 1, 2]) {
            const spec = { kind, stage, rare, accessory, form };
            const { vertices: v, indices, joints } = build((s) => petModel(s, spec), detail);
            const label = [
              form === undefined ? name : petForms[kind][form].name,
              stage,
              rare,
              petAccessories[accessory],
              detail,
            ].join(' ');
            // Includes the most elaborate grown model at each LOD.
            assert.ok(v.byteLength + indices.byteLength <= [185_000, 465_000, 820_000][detail], label);
            assert.ok(indices.length > 300 && indices.every((i) => i < v.length / 8), label);
            assert.ok(joints <= 15, label);
            let low = Infinity;
            let high = -Infinity;
            for (let i = 0; i < v.length; i += 8) {
              const joint = v[i + 7];
              if (!animated[joint] || joint >= joints) assert.fail(label + ' missing joint ' + joint);
              const radius = Math.max(Math.abs(v[i]), Math.abs(v[i + 1]), Math.abs(v[i + 2]));
              const length = v[i + 3] ** 2 + v[i + 4] ** 2 + v[i + 5] ** 2;
              if (!(radius < 1.36 && Math.abs(1 - length) < 0.002)) assert.fail(label + ' invalid vertex');
              if (joint === B.iris) {
                low = Math.min(low, v[i + 1]);
                high = Math.max(high, v[i + 1]);
              }
            }
            assert.ok(high > low && Math.abs(0.5 * (low + high) - eyeLine[kind]) < 0.006, label);
          }
  }
});

await test('Every form has its own look', () => {
  for (const kind of pets.keys()) {
    const keys = [undefined, 0, 1].map((form) => pose({ kind, stage: 2, form }, 0).key);
    assert.equal(new Set(keys).size, 3);
    const [plain, ...forms] = [undefined, 0, 1].map((form) =>
      build((s) => petModel(s, { kind, stage: 2, form }), 1),
    );
    for (const g of forms) assert.notDeepEqual(g.vertices, plain.vertices);
  }
});

await test('The stag and lynx keep short tails while the grown fox fans out its brushes', () => {
  for (const detail of [0, 1, 2]) {
    const tail = (kind: number, stage = 2) => {
      const { vertices: v } = build((s) => petModel(s, { kind, stage }), detail);
      let width = 0;
      let reach = 0;
      for (let i = 0; i < v.length; i += 8) {
        if (v[i + 7] !== B.tail) continue;
        width = Math.max(width, Math.abs(v[i]));
        reach = Math.max(reach, -v[i + 2]);
      }
      return { width, reach };
    };
    const fox = tail(2);
    assert.ok(fox.reach > 0.65 && fox.width > tail(2, 0).width * 1.2);
    for (const kind of [8, 12]) {
      const { reach, width } = tail(kind);
      assert.ok(reach > 0.35 && reach < 0.56 && width < fox.width / 2);
    }
    assert.ok(tail(6).reach > fox.reach);
  }
});

await test('The iris closes around its socket without baking new meshes or freezing a blink', () => {
  for (const [kind, { name }] of pets.entries()) {
    const spec = { kind };
    const frozen = pose(spec, 0, {}, true);
    assert.deepEqual(pose(spec, 3.57, { speed: 4, attention: 1 }, true), frozen, name);
    const height = (m: M) => Math.hypot(m[1], m[5], m[9]);
    assert.ok(Math.abs(height(frozen.matrices[B.iris]!) - height(frozen.matrices[B.body]!)) < 1e-6);
    let blink = false;
    for (let frame = 0; frame < 360; frame++) {
      const { matrices, key } = pose(spec, frame / 60);
      assert.equal(key, frozen.key);
      const face = matrices[kind === 5 || kind === 14 ? B.body : B.head]!;
      const iris = matrices[B.iris]!;
      if (height(iris) > 0.2 * height(face)) continue;
      for (const i of [0, 4, 8])
        assert.ok(Math.abs((iris[i + 1] - face[i + 1]) * eyeLine[kind] + iris[i + 3] - face[i + 3]) < 1e-6);
      blink = true;
      break;
    }
    assert.ok(blink, name);
  }
});

/** Measure submitted vertices. Checking the root alone misses a dipping wingtip
 * or a planted toe that travels through the ground during the stride. */
function lowestPoints(v: Float32Array, matrices: (M | undefined)[]) {
  const feet = new Float64Array(15).fill(Infinity);
  for (let i = 0; i < v.length; i += 8) {
    const joint = v[i + 7];
    const m = matrices[joint]!;
    const y = m[4] * v[i] + m[5] * v[i + 1] + m[6] * v[i + 2] + m[7];
    feet[joint] = Math.min(feet[joint], y);
  }
  return feet;
}

await test('Moth streamers clear the plinth and walking companions plant their feet', () => {
  for (const [kind, { name }] of pets.entries()) {
    for (const [detail, form] of [[0], [2], [0, 0], [0, 1]]) {
      const spec = { kind, accessory: 1, stage: 2, form };
      const { vertices } = build((s) => petModel(s, spec), detail);
      for (let frame = 0; frame < 90; frame++) {
        const { matrices } = pose(spec, frame / 16, { hover: 0.153, speed: flying(kind) ? 0 : 4.3 });
        const floor = Math.min(...lowestPoints(vertices, matrices));
        assert.ok(floor > -0.009, name + ' below floor by ' + -floor);
        if (!flying(kind) && kind !== 5 && kind !== 7) assert.ok(floor < 0.023, name + ' in the air');
      }
    }
  }
});

await test('Clockwork Beetle alternates three planted feet on opposite sides', () => {
  const spec = { kind: 9 };
  const { vertices } = build((s) => petModel(s, spec));
  const legs = [B.leftArm, B.rightMiddle, B.leftHip, B.rightArm, B.leftMiddle, B.rightHip];
  const tripods = new Set<string>();
  for (let frame = 0; frame < 24; frame++) {
    const { matrices } = pose(spec, frame / 60, { speed: 4.3 });
    const feet = lowestPoints(vertices, matrices);
    if (Math.max(...legs.map((i) => feet[i])) < 0.02) continue;
    tripods.add(legs.map((i) => Number(feet[i] < 0.006)).join(''));
  }
  assert.deepEqual(tripods, new Set(['111000', '000111']));
});

await test('a following pet advances its feet by distance while the head keeps an independent idle', () => {
  const fox = { kind: CompanionId.SpiritFox, stage: 2 };
  const step = (time: number, distance: number, still = false) =>
    pose(fox, time, { speed: 3.2, distance }, still).matrices;
  const first = step(0.632, 0.3);
  const later = step(1.71, 0.3);
  // Remove uniform breathing scale from the support angle.
  const leg = (m: (M | undefined)[]) => m[B.leftHip]![6] / m[B.body]![5];
  assert.ok(Math.abs(leg(first) - leg(later)) < 1e-6);
  assert.notDeepEqual(first[B.head], later[B.head]);
  assert.ok(Math.abs(leg(first) - leg(step(0.632, 0.851))) > 0.1);
  assert.deepEqual(step(0.5, 0.22, true), step(4.7, 1.27, true));
});
