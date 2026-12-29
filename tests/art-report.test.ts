import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maps, indoorMaps, indoorSiege, mortarDeadZone } from '../packages/content';
import { DefenseId, ModeId } from '../packages/content/ids';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { exhibitTower } from '../apps/client/render/world/exhibits';
import { scoutMap } from '../apps/client/render/world/scout';

const preview = { x: 42, y: 170, width: 850, height: 620 };
const scout = { gate: -1, state: 0, survival: false };
const report = { seed: 457, zoom: 1, routes: true, hearts: true, coverage: [], towers: [] };

await test('Report pins stay inside the rotating field at desktop and compact sizes', () => {
  const camera = new Director();
  const frames = [
    { w: 1920, h: 1080, box: preview },
    { w: 384, h: 812, box: { x: 6, y: 144, width: 372, height: 265 } },
    { w: 812, h: 375, box: { x: 16, y: 95, width: 367, height: 132 } },
  ];
  for (const activity of [ModeId.Campaign, indoorSiege]) {
    const regions = activity === indoorSiege ? indoorMaps : maps;
    for (const [selected, region] of regions.entries()) {
      for (const { w, h, box } of frames) {
        for (const yaw of [0, Math.PI / 4, Math.PI / 2, Math.PI]) {
          const view = {
            mode: 'world',
            selected,
            preview: box,
            yaw,
            scout: { ...scout, activity, report },
          } as const;
          camera.update(view, w, h, 1 / 60);
          const pins = camera.worldPins();
          assert.equal(pins.length, camera.layout.lanes.length + camera.layout.objectives.length);
          for (const { x, y, visible } of pins) {
            assert.ok(visible && x >= box.x && x <= box.x + box.width, region.name);
            assert.ok(y >= box.y && y <= box.y + box.height, region.name);
          }
        }
      }
    }
  }
});

await test('Report scales the selected mortar, blind radius and attack sector with the table', () => {
  const camera = new Director();
  const tower = { ...exhibitTower(DefenseId.Mortar, 0.6), x: 4, z: -5, id: 21, arc: 1.33 };
  const layer = { ...report, towers: [tower], coverage: [tower.id], heat: Array<number>(256).fill(0) };
  layer.heat[11] = 4;
  const settings = { ...scout, report: layer, gate: 1 };
  const view = { mode: 'world', selected: 0, preview, scout: settings } as const;
  camera.update(view, 1920, 1080, 1 / 60);
  const k = camera.tableScale;
  assert.equal(camera.layoutKey, '0/0/457/0');
  assert.deepEqual(camera.worldPins()[camera.layout.lanes.length], camera.project(4 * k, 1.65 * k, -5 * k));
  const trace: string[] = [];
  let sectors = 0,
    models = 0,
    heat = 0;
  const stage: Stage = {
    light() {},
    draw(key, _recipe, world, tint) {
      if (key.startsWith('scout-trace/')) trace.push(key);
      if (key.startsWith('tower/')) {
        models++;
        assert.equal(world?.[3], 4 * k);
        assert.equal(world?.[11], -5 * k);
      }
      if (key === 'halo' && tint === 0xff9a22) {
        heat++;
        assert.equal(world?.[3], (((11 - 7.5) * camera.layout.bounds) / 8) * k);
        assert.equal(world?.[11], ((-7.5 * camera.layout.bounds) / 8) * k);
      }
    },
    field(center, radius, yaw, arc, _color, _strength, _progress, inner) {
      sectors++;
      assert.deepEqual(center, [4 * k, 0, -5 * k]);
      assert.equal(radius, tower.range * k);
      assert.equal(yaw, tower.yaw);
      assert.equal(arc, tower.arc);
      assert.equal(inner, mortarDeadZone * k);
      return true;
    },
  };
  const env = { camera, time: 2, dt: 1 / 60, mood: DAY, resolution: 1, low: true };
  scoutMap(stage, camera, env, 0, settings);
  assert.equal(heat, 1);
  assert.equal(sectors, 1);
  assert.equal(models, 1);
  assert.equal(trace.length, 1);
  assert.ok(trace[0].endsWith('/1'));
  const earlier = { ...scout, report: { ...report, routes: false, hearts: false } };
  camera.update({ ...view, scout: earlier }, 1920, 1080, 1 / 60);
  scoutMap(stage, camera, env, 0, earlier);
  assert.equal(camera.worldPins().length, camera.layout.lanes.length);
  assert.equal(heat + sectors + models + trace.length, 4);
});
