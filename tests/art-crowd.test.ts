import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawEnemy } from '../apps/client/render/bestiary/bestiary';
import { Joint } from '../apps/client/render/bestiary/bestiary-sculpt';
import { Director } from '../apps/client/render/core/camera';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import type { M } from '../apps/client/render/core/sculpt';
import { regionStyle } from '../apps/client/render/world/regions';
import { target } from './client.fixture';

const dt = 1 / 30;

void test('every enemy keeps walking when more than 520 are on the field', () => {
  const camera = new Director();
  const env: Environment = {
    ...{ camera, time: 0, dt, low: false, resolution: 1 },
    mood: regionStyle(0).mood,
  };
  let knees: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _body, _root, _color, _alpha, _layer, joints = []) {
      if (key.startsWith('foe/')) knees.push(joints[Joint.knee]);
    },
  };
  const crowd = Array.from({ length: 700 }, (_, i) => ({
    ...target(),
    ...{ id: 1000 + i, kind: 0, x: (i % 30) * 2 - 30, z: Math.floor(i / 30) * 2, yaw: 0 },
  }));
  const heights: number[][] = [];
  for (let frame = 0; frame < 30; frame++) {
    env.time += dt;
    knees = [];
    for (const mob of crowd) {
      mob.z += 2 * dt;
      drawEnemy(stage, mob, env, camera);
    }
    heights.push(knees.map((knee) => knee![9]));
  }
  const settled = heights.slice(10);
  for (let i = 0; i < crowd.length; i++) {
    const bend = settled.map((frame) => frame[i]);
    assert.ok(Math.max(...bend) - Math.min(...bend) > 0.2, 'enemy ' + i + ' glides without walking');
  }
});
