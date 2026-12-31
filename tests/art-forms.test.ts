import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import { budgets } from '../apps/client/render/core/combat-budget';
import { postPlace } from '../apps/client/render/core/companion-posts';
import { MissionScene } from '../apps/client/render/core/mission';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { ID, type M } from '../apps/client/render/core/sculpt';
import { regionStyle } from '../apps/client/render/world/regions';
import { petForms, pets } from '../packages/content';
import { CompanionId } from '../packages/content/ids';
import { initPhysics } from '../packages/sim';
import { spellFrames, type CombatView } from './art/spells';

await initPhysics();

/** Render mission frames in order and record where everything was drawn. */
function theatre(first: CombatView) {
  const camera = new Director();
  const scene = new MissionScene();
  const style = regionStyle(first.snapshot.map);
  const env: Environment = { camera, time: 0, dt: 1 / 30, low: false, mood: style.mood, resolution: 1 };
  let rows: { key: string; m: M }[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _model, m = ID, _tint, alpha = 1) {
      assert.ok(m.every(Number.isFinite) && Number.isFinite(alpha), key);
      rows.push({ key, m: [...m] });
    },
  };
  return (view: CombatView) => {
    rows = [];
    env.time += env.dt;
    env.still = !!view.reducedMotion;
    env.low = !!view.lowEffects;
    camera.update(view, 1280, 720, env.dt);
    scene.draw(stage, view, env, camera, style);
    const { stats } = scene.combat;
    const limit = budgets[stats.quality];
    for (const key of ['instances', 'particles', 'triangles', 'screen', 'draws'] as const)
      assert.ok(stats[key] <= limit[key], key);
    const pet = rows.find((r) => r.key.startsWith('pet/'));
    return { rows, pet: pet && ([pet.m[3], pet.m[7], pet.m[11]] as const) };
  };
}

await test('Every ranger flies out to its spot, works there and comes back to its hero', () => {
  for (const kind of pets.keys()) {
    const name = petForms[kind][1].name;
    const frames = spellFrames('pet' + kind + '-form1');
    const paint = theatre(frames[0]);
    const hero = frames[0].snapshot.players[0];
    let worked = 0;
    let prior: readonly [number, number, number] | undefined;
    for (const frame of frames.slice(0, 90)) {
      const { rows, pet } = paint(frame);
      const post = frame.snapshot.players[0].petPost;
      if (pet && prior) {
        const step = Math.hypot(pet[0] - prior[0], pet[1] - prior[1], pet[2] - prior[2]);
        assert.ok(step < 5, name + ' jumped ' + step.toFixed(1) + ' m');
      }
      prior = pet ?? prior;
      if (!post || frame.snapshot.tick < post.start + 30) continue;
      worked++;
      assert.ok(
        rows.some((r) => r.key.startsWith('vfx/')),
        name + ' shows its work',
      );
      // The trickster is drawn as its hero.
      if (kind === CompanionId.SpiritFox) {
        assert.equal(pet, undefined);
        assert.ok(
          rows.some((r) => r.key.startsWith('hero') && Math.hypot(r.m[3] - post.x, r.m[11] - post.z) < 1),
        );
      } else {
        assert.ok(pet, name + ' is visible');
        assert.ok(Math.hypot(pet[0] - post.x, pet[2] - post.z) < post.radius + 1.5, name + ' is at its spot');
      }
    }
    assert.ok(worked > 10, name);
    // Without a spot the companion returns to its hero within two seconds.
    const last = structuredClone(frames[89]);
    delete last.snapshot.players[0].petPost;
    let pet;
    for (let i = 0; i < 60; i++) ({ pet } = paint(last));
    assert.ok(pet && Math.hypot(pet[0] - hero.x, pet[2] - hero.z) < 2, name + ' came back');
  }
});

await test('Reduced motion and low effects keep the working area visible and still', () => {
  for (const kind of pets.keys()) {
    const frame = { ...spellFrames('pet' + kind + '-form1')[60], reducedMotion: true };
    const post = frame.snapshot.players[0].petPost!;
    assert.ok(post, petForms[kind][1].name);
    assert.deepEqual(postPlace(kind, post, 1, true), postPlace(kind, post, 9, true));
    for (const lowEffects of [false, true]) {
      const paint = theatre(frame);
      const spots = () =>
        paint({ ...frame, lowEffects })
          .rows.filter((r) => r.key.startsWith('vfx/'))
          .map((r) => r.key).length;
      assert.ok(spots() > 0, petForms[kind][1].name);
    }
  }
});
