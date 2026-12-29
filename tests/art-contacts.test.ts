import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WeaponId } from '../packages/content/ids';
import { impactOf, packImpact } from '../packages/content/impact';
import { initPhysics } from '../packages/sim';
import { spellFrames } from './art/spells';
import { recorder } from './art/spell-recorder';
import { dot, type V, unit } from '../apps/client/render/core/sculpt';

await initPhysics();

await test('Sniper cracks diverge in the plane of the confirmed hit, even on a steep shot', () => {
  const frame = spellFrames('weapon' + WeaponId.SniperRifle)[11];
  const contact = frame.snapshot.effects.find((f) => f.kind === 'spark' && f.impact != null)!;
  const info = impactOf(contact)!;
  for (const [yaw, pitch] of [
    [0, 0],
    [1.2, -0.68],
    [2.5, Math.PI / 2],
  ]) {
    contact.impact = packImpact({ ...info, yaw, pitch });
    const aim = impactOf(contact)!;
    const n: V = [
      Math.sin(aim.yaw) * Math.cos(aim.pitch),
      Math.sin(aim.pitch),
      Math.cos(aim.yaw) * Math.cos(aim.pitch),
    ];
    const { rows } = recorder().render(frame);
    const rays = rows.filter((q) => q.key === 'vfx/fracture').map(({ m }) => unit([m[2], m[6], m[10]]));
    assert.equal(rays.length, 4);
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(dot(rays[i], n)) < 1e-5);
      assert.ok(Math.abs(dot(rays[i], rays[(i + 1) % 4])) < 1e-5);
      assert.ok(dot(rays[i], rays[(i + 2) % 4]) < -0.999);
    }
  }
});

await test('Each physical contact keeps a distinct anchored shape with particles and motion disabled', () => {
  const { render } = recorder();
  const seen = new Set<string>();
  for (const id of [
    WeaponId.AssaultRifle,
    WeaponId.Shotgun,
    WeaponId.Minigun,
    WeaponId.Bow,
    WeaponId.Crossbow,
    WeaponId.Greatsword,
    WeaponId.Hammer,
    WeaponId.SwordAndShield,
  ]) {
    const frames = spellFrames('weapon' + id);
    const name = 'weapon' + id;
    const marks = (t: number, still: boolean) => {
      const { rows, stats } = render({
        ...frames[8 + t],
        lowEffects: true,
        reducedMotion: still,
        screenFlash: 0,
        particleDensity: 0,
      });
      assert.equal(stats.particles + stats.debris + stats.lights, 0, name);
      return rows.filter((r) => r.key.startsWith('vfx/contact-'));
    };
    assert.deepEqual(marks(-1, false), []);
    const first = marks(1, false);
    assert.ok(first.length > 0, name);
    assert.equal(new Set(first.map((r) => r.key)).size, 1, name);
    assert.ok(!seen.has(first[0].key), name);
    seen.add(first[0].key);
    const next = marks(2, false);
    assert.notDeepEqual(first[0].m, next[0].m, name);
    const frozen = marks(2, true);
    assert.equal(frozen[0].key, first[0].key, name);
    const fading = marks(3, true);
    assert.deepEqual(
      fading.map((r) => r.m),
      frozen.map((r) => r.m),
      name,
    );
    assert.ok(fading[0].alpha < frozen[0].alpha, name);
    assert.deepEqual(marks(30, true), []);
  }
});
