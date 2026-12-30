import assert from 'node:assert/strict';
import test from 'node:test';
import { classes, weapons } from '../packages/content';
import { defaultAppearance } from '../packages/progression';
import { actor } from '../apps/client/render/actors/actors';
import { heroBody, heroHands, heroModel, J } from '../apps/client/render/actors/costumes';
import type { Stage } from '../apps/client/render/core/pipeline';
import { build, ID } from '../apps/client/render/core/sculpt';

await test('a weapon swap keeps the costume mesh and only changes the hands', () => {
  for (let classId = 0; classId < classes.length; classId++) {
    const bodies = new Set<string>(),
      hands = new Set<string>();
    let body: Parameters<Stage['draw']>[6], pair: Parameters<Stage['draw']>[6];
    const stage: Stage = {
      light() {},
      draw(key, _model, _root, _tint, _opacity, _layer, joints) {
        if (key.startsWith('hero')) {
          bodies.add(key);
          body = joints;
        } else if (key.startsWith('hands/')) {
          hands.add(key);
          pair = joints;
        }
      },
    };
    for (let weapon = 0; weapon < weapons.length; weapon++)
      for (const battle of [true, false]) {
        actor(stage, ID, { classId, weapon }, { time: 1, battle });
        assert.deepEqual(pair, [body![J.handL], body![J.handR]]);
      }
    assert.equal(bodies.size, 1);
    assert.ok(hands.size > 1 && hands.size <= 4);
  }
});

await test('separate hands and body hold the same triangles as the complete figure', () => {
  for (let id = 0; id < classes.length; id++)
    for (const detail of [0, 1]) {
      const a = defaultAppearance(id);
      const whole = build((s) => heroModel(s, a, id, 'gun'), detail);
      const body = build((s) => heroBody(s, a, id), detail);
      const hands = build((s) => heroHands(s, a, id, 'gun'), detail);
      assert.equal(whole.indices.length, body.indices.length + hands.indices.length);
      assert.equal(hands.joints, 2);
      for (let i = 7; i < body.vertices.length; i += 8)
        assert.ok(body.vertices[i] !== J.handL && body.vertices[i] !== J.handR);
      // A swap has to stay far below one costume, which cost about 30 ms.
      assert.ok(hands.indices.length * 8 < body.indices.length);
    }
});
