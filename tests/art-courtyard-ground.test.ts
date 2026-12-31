import { field } from '../packages/content/frontier/land';
import assert from 'node:assert/strict';
import test from 'node:test';
import { drawFrontier } from '../apps/client/render/world/frontier';
import { Director } from '../apps/client/render/core/camera';
import { build, at, ID, Mat, type V } from '../apps/client/render/core/sculpt';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { layout } from '../packages/content/layout';
import { ModeId } from '../packages/content/ids';
import { occupy } from '../packages/content/frontier/solids';
import type { Holding } from '../packages/content/frontier/estate';
import type { FrontierView } from '../packages/sim/types';

void test('ground-floor rugs clear real grass through a chunk seam and leave upstairs rooms and the far lawn alone', () => {
  const seed = 47213;
  const camera = new Director();
  camera.eye = [0, 5, 0];
  camera.forward = [0, 0, 1];
  camera.layout = layout(0, seed, 0, ModeId.Frontier);
  const home: Holding = {
    x: 0,
    y: 3,
    z: 0,
    owner: 'traveler',
    id: 'home',
    name: 'Home',
    level: 2,
    geometry: 1,
    hp: 2200,
    maxHp: 2200,
    parts: [],
  };
  const world: FrontierView = {
    land: { seed, version: field.version },
    holdings: [home],
    group: [],
    now: 1,
    sites: [],
    assaults: [],
    geometry: 0,
  };
  function meadow() {
    occupy(camera.layout, world.holdings);
    const blades: V[] = [];
    const keys: string[] = [];
    const stage: Stage = {
      light() {},
      draw(key, recipe, root = ID) {
        if (!key.startsWith('meadow/')) return;
        keys.push(key);
        const { vertices: v } = typeof recipe === 'function' ? build(recipe) : recipe;
        assert.ok(v.length);
        const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
        for (let i = 0; i < v.length; i += 8) {
          if (bits[i + 6] >>> 24 !== Mat.Grass) continue;
          const p = at(root, [v[i], v[i + 1], v[i + 2]]);
          if (p[1] > 3.05) blades.push(p);
        }
      },
    };
    drawFrontier(stage, camera, world, {
      camera,
      time: 1.75,
      dt: 1 / 60,
      resolution: 1,
      mood: DAY,
      low: true,
    });
    return { blades, keys };
  }
  const uncut = meadow();
  const near = uncut.blades.find(([x, , z]) => Math.abs(x) < 0.87 && z > 8 && z < 29);
  assert.ok(near);
  const z = near[2];
  const under = ([u, , v]: V) => Math.abs(u) < 1.5 && Math.abs(v - z) < 1;
  const far = ([u, , v]: V) => Math.hypot(u, v - z) > 4;
  assert.ok(uncut.blades.some(under));
  assert.ok(uncut.blades.some(far));
  home.parts.push({ kind: 'rug', id: 1, tier: 1, yaw: 0, x: 0, y: 0, z, hp: 90, maxHp: 90 });
  home.geometry++;
  const cut = meadow();
  assert.equal(cut.blades.filter(under).length, 0);
  assert.notDeepEqual(cut.keys, uncut.keys);
  assert.deepEqual(cut.blades.filter(far), uncut.blades.filter(far));
  home.parts[0] = { ...home.parts[0], hp: 33 };
  home.geometry++;
  assert.deepEqual(meadow().keys, cut.keys);
  home.parts[0] = { ...home.parts[0], y: 4 };
  home.geometry++;
  assert.deepEqual(meadow(), uncut);
  home.parts = [];
  home.geometry++;
  assert.deepEqual(meadow(), uncut);
});
