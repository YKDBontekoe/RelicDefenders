import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initPhysics } from '../packages/sim';
import { sceneSource } from '../apps/client/render/core/shaders';
import { blastFrames, blastScenes } from './art/blasts';
import { recorder } from './art/spell-recorder';

await initPhysics();
const at = (key: string, tick: number) => blastFrames(key)[8 + tick];
const count = (rows: { key: string }[], key: string) => rows.filter((r) => r.key === 'vfx/' + key).length;

await test('Every explosion on or by a defense has a cloud at each quality and with reduced motion', () => {
  for (const scene of blastScenes)
    for (const mode of ['', 'med', 'low', 'still']) {
      const view = at('blast' + scene + mode, 3);
      const before = structuredClone(view.snapshot);
      const { rows, stats } = recorder().render(view);
      assert.ok(count(rows, 'blaze') >= 3, scene + mode);
      assert.ok(!rows.some((r) => r.key === 'burst' || r.key === 'wave shell'), scene + mode);
      if (mode === 'still') {
        assert.equal(stats.lights, 0, scene);
        assert.equal(count(rows, 'blastwave') + count(rows, 'rubble'), 0, scene);
      }
      assert.deepEqual(view.snapshot, before);
    }
});

await test('An enemy shell gets a detailed blast and shows the radius that dealt damage', () => {
  const view = at('blastsiege', 3);
  const f = view.snapshot.effects.find((e) => e.kind === 'explosion')!;
  assert.ok(f.hostile);
  const { rows, stats } = recorder().render({ ...view, friendlyEffects: 0 });
  assert.equal(stats.blasts, 1);
  const edge = rows.filter((r) => r.key === 'vfx/boundary');
  assert.ok(edge.length > 6);
  for (const { m } of edge)
    assert.ok(Math.abs(Math.hypot(m[3] - f.x, m[7] - 0.036 - f.y, m[11] - f.z) - f.radius) < 0.07);
});

await test('Smoke outlives the event, clears in time and never appears for a finished blast', () => {
  const frames = blastFrames('blastsiege');
  const { render } = recorder();
  const start = frames[8].snapshot.tick;
  for (const view of frames.slice(8)) {
    const rows = render(view).rows;
    const age = view.snapshot.tick - start;
    if (age === 20) assert.ok(count(rows, 'blaze') > 0);
    if (age >= 36) assert.equal(count(rows, 'blaze'), 0);
  }
  assert.equal(recorder().render(frames[8 + 20]).rows.length, 0);
});

await test('A destroyed Decoy announces the blast that it already dealt', () => {
  const { effects, tick } = at('blastdecoy', 0).snapshot;
  const blast = effects.find((f) => f.kind === 'explosion' && f.start === tick)!;
  assert.equal(blast.radius, 5);
  assert.ok(blast.tower != null && !blast.hostile);
});

await test('Terrain and actor programs leave out the explosion cards', () => {
  for (const masked of [false, true]) assert.doesNotMatch(sceneSource(masked), /blazeTone/);
  assert.match(sceneSource(true, true), /blazeTone/);
});
