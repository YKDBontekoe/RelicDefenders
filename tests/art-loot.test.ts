import test from 'node:test';
import assert from 'node:assert/strict';
import { drawEquipment } from '../apps/client/render/core/drops';
import { equipment } from '../apps/client/render/actors/equipment';
import { showSeal } from '../apps/client/render/core/seals';
import { Director } from '../apps/client/render/core/camera';
import { build, T, type M } from '../apps/client/render/core/sculpt';
import type { Stage, Environment } from '../apps/client/render/core/pipeline';
import type { View } from '../apps/client/render/core/api';
import { regionStyle } from '../apps/client/render/world/regions';
import { canonicalSlots, SlotId, tiers } from '../packages/progression/catalog';
import { weapons } from '../packages/content';
import { combatState } from './client.fixture';
import { drop, fixture } from './progress.fixture';

type Drops = NonNullable<Extract<View, { mode: 'mission' }>['drops']>;
void test('all floor armor and weapon combinations have bounded, indexed geometry', (t) => {
  let largest = 0;
  const forms = canonicalSlots.flatMap((slot) =>
    slot === SlotId.MainHand ? weapons.map((_, id) => ({ slot, id })) : [{ slot, id: -1 }],
  );
  for (const { slot, id } of forms) {
    const geometry = build((s) => equipment(s, slot, id), 0);
    const { indices, vertices } = geometry;
    assert.equal(indices.length % 3, 0);
    assert.ok(indices.length > 0 && indices.every((i) => i < vertices.length / 8));
    for (let i = 0; i < vertices.length; i += 8) {
      const size = Math.hypot(vertices[i], vertices[i + 1], vertices[i + 2]);
      assert.ok(size < 1.6, 'invalid equipment vertex ' + [slot, id, size].join(' / '));
    }
    largest = Math.max(largest, indices.length / 3);
  }
  assert.ok(largest < 32000);
  t.diagnostic(forms.length + ' silhouettes, largest ' + largest + ' triangles');
});

function scene() {
  const snapshot = combatState(),
    camera = new Director();
  camera.update(
    { mode: 'mission', snapshot, me: 'a', yaw: 0, pitch: -0.2, distance: 5.2, fov: 66 },
    1280,
    720,
    1 / 60,
  );
  const env: Environment = {
    camera,
    time: 2.6,
    dt: 1 / 60,
    low: false,
    mood: regionStyle(snapshot.map).mood,
    resolution: 1,
  };
  const calls: { key: string; world: M; layer: string; tint: number }[] = [];
  const stage: Stage = {
    draw(key, _model, world = T(), tint = 0xffffff, opacity = 1, layer = 'opaque') {
      assert.ok(world.every(Number.isFinite) && Number.isFinite(tint) && Number.isFinite(opacity), key);
      calls.push({ key, world, layer, tint });
    },
    light(p, c, r, b = 1) {
      assert.ok([...p, c, r, b].every(Number.isFinite));
    },
  };
  return { camera, env, calls, stage };
}

void test('crowded loot keeps the target, clips distant clutter and caps lights and effects', (t) => {
  const { p } = fixture();
  const { camera, env, calls, stage } = scene();
  const pile: Drops = Array.from({ length: 1024 }, (_, i) => ({
    x: (i % 7) * 0.07,
    y: 0,
    z: -5 + (i % 13) * 0.24,
    loot: drop(p, { id: 'gear-' + i }),
    slot: SlotId.Helm,
    rarity: i % tiers.length,
  }));
  pile.push({ ...pile[0], slot: SlotId.Gloves, targeted: true, loot: drop(p, { id: 'chosen' }) });
  const run = (gear: Drops, low = false) => {
    calls.length = 0;
    drawEquipment(stage, camera, env, gear, low);
    return {
      models: calls.filter((c) => c.key.startsWith('equipment/') && c.layer === 'opaque'),
      lights: calls.filter((c) => c.key === 'treasure-light'),
      all: calls.slice(),
    };
  };
  const full = run(pile),
    small = run(pile, true);
  assert.equal(full.models[0].key, 'equipment/' + SlotId.Gloves + '/-1');
  assert.equal(full.models.length, 32);
  assert.equal(small.models.length, 14);
  assert.equal(full.lights.length, 20);
  assert.ok(small.all.length < full.all.length);
  assert.ok(full.all.length < 800);
  const far = { ...pile[0], z: 44 };
  assert.equal(run([far]).all.length, 0);
  assert.equal(run([{ ...far, rarity: 5 }]).lights.length, 1);
  assert.equal(run([{ ...far, z: -24, rarity: 6 }]).all.length, 0);
  env.still = true;
  const a = run(pile);
  env.time = 20;
  assert.deepEqual(run(pile), a);
  env.still = false;
  assert.notDeepEqual(run(pile).models, a.models);
  t.diagnostic(
    '1,025 drops, ' +
      full.all.length +
      ' full and ' +
      small.all.length +
      ' reduced submissions before instancing',
  );
});

void test('the preview is sealed until reveal, with a different aura for Forbidden and Exalted', () => {
  const { camera, env, calls, stage } = scene();
  const draw = (phase: 'closed' | 'opening' | 'cracked' | 'revealed', outcome: number) => {
    calls.length = 0;
    showSeal(stage, camera, env, { slot: SlotId.Chest, phase, outcome, tier: 5, cursed: outcome >= 4 }, 0);
    return calls.slice();
  };
  const closed = draw('closed', 0);
  assert.ok(closed.some((c) => c.key === 'binding'));
  assert.ok(!closed.some((c) => c.key.startsWith('unsealed/')));
  const opening = draw('opening', 5);
  const cracked = draw('cracked', 5);
  assert.ok(cracked.length > opening.length);
  const revealed = draw('revealed', 5);
  assert.ok(revealed.some((c) => c.key.startsWith('unsealed/')));
  assert.ok(revealed.every((c) => c.key !== 'binding'));
  assert.notDeepEqual(draw('revealed', 6), revealed);
  env.still = true;
  const reduced = draw('revealed', 6);
  env.time = 655;
  assert.deepEqual(draw('revealed', 6), reduced);
});
