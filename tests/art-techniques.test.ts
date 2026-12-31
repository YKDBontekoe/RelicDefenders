import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WeaponId, weapons } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { recorder } from './art/spell-recorder';
import { techniqueFrames } from './art/techniques';

await initPhysics();

await test('Every mastery move is drawn within budget at each quality and with reduced motion', () => {
  for (const [weapon, { name }] of weapons.entries())
    for (const mode of ['', 'med', 'low', 'still']) {
      const { render } = recorder();
      let drawn = 0;
      for (const view of techniqueFrames('mastery' + weapon + mode).slice(8, 70)) {
        const before = structuredClone(view.snapshot);
        const marked = render(view).rows.length;
        const plain = structuredClone(view.snapshot);
        plain.effects = plain.effects.filter((f) => f.technique == null);
        plain.projectiles = plain.projectiles.filter((s) => s.technique == null);
        if (marked > recorder().render({ ...view, snapshot: plain }).rows.length) drawn++;
        assert.deepEqual(view.snapshot, before);
      }
      // The leash is ordinary lightning. Everything else has a cue of its own.
      if (weapon !== WeaponId.Wand) assert.ok(drawn > 4, name + mode + ' ' + drawn);
    }
});
