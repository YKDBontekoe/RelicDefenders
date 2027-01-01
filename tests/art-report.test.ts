import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maps, indoorMaps, indoorSiege, mortarDeadZone } from '../packages/content';
import { DefenseId, ModeId, RegionId } from '../packages/content/ids';
import { approachHeight, layout } from '../packages/content/layout';
import { steps } from '../apps/client/render/actors/locomotion';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Environment, type Stage } from '../apps/client/render/core/pipeline';
import { build, Mat } from '../apps/client/render/core/sculpt';
import { crownHall } from '../apps/client/render/world/cloister';
import { indoorStyles } from '../apps/client/render/world/regions';
import { exhibitTower } from '../apps/client/render/world/exhibits';
import { killDensity } from '../apps/client/render/world/killDensity';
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
  const kills = Array<number>(256).fill(0);
  kills[11] = 4;
  const layer = { ...report, towers: [tower], coverage: [tower.id], heat: killDensity(kills).levels };
  const settings = { ...scout, report: layer, gate: 1 };
  const view = { mode: 'world', selected: 0, preview, scout: settings } as const;
  camera.update(view, 1920, 1080, 1 / 60);
  const k = camera.tableScale;
  assert.equal(camera.layoutKey, '0/0/457/0');
  assert.deepEqual(camera.worldPins()[camera.layout.lanes.length], camera.project(4 * k, 1.65 * k, -5 * k));
  const trace: string[] = [];
  let sectors = 0,
    models = 0;
  const stage: Stage = {
    light() {},
    draw(key, _recipe, world) {
      if (key.startsWith('scout-trace/')) trace.push(key);
      if (key.startsWith('tower/')) {
        models++;
        assert.equal(world?.[3], 4 * k);
        assert.equal(world?.[11], -5 * k);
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
  const env: Environment = { camera, time: 2, dt: 1 / 60, mood: DAY, resolution: 1, low: true };
  scoutMap(stage, camera, env, 0, settings);
  assert.equal(env.density?.levels[11], 255);
  assert.equal(env.density?.cellSize, (camera.layout.bounds * k) / 8);
  assert.equal(sectors, 1);
  assert.equal(models, 1);
  assert.equal(trace.length, 1);
  assert.ok(trace[0].endsWith('/1'));
  const earlier = { ...scout, report: { ...report, routes: false, hearts: false } };
  camera.update({ ...view, scout: earlier }, 1920, 1080, 1 / 60);
  scoutMap(stage, camera, env, 0, earlier);
  assert.equal(camera.worldPins().length, camera.layout.lanes.length);
  assert.equal(env.density, undefined);
  assert.equal(sectors + models + trace.length, 3);
});

await test('Density keeps isolated kills legible and scales only against this region’s peak', () => {
  const kills = Array<number>(256).fill(0);
  assert.deepEqual(killDensity(kills), { peak: 0, levels: undefined });
  assert.equal(killDensity([2]).levels, undefined);
  assert.equal(killDensity().levels, undefined);
  kills[0] = 1;
  const single = killDensity(kills);
  assert.equal(single.peak, 1);
  assert.ok(single.levels && single.levels[0] > 0 && single.levels[0] < 255);
  kills[1] = 101;
  kills[16] = kills[255] = 10001;
  const { peak, levels } = killDensity(kills);
  assert.ok(levels);
  assert.equal(peak, 10001);
  assert.equal(levels[2], 0);
  assert.equal(levels[0], single.levels[0]);
  assert.ok(levels[1] > levels[0] && levels[1] < levels[16]);
  assert.equal(levels[16], 255);
  assert.equal(levels[255], 255);
  assert.equal(kills[16], peak, 'the report keeps the unscaled counts for inspection');
});

await test('Inspecting Crown Hall follows the runner up the cutaway stairs at every orbit and zoom', () => {
  const camera = new Director();
  const heat = new Uint8Array(256);
  const cells = [24, 72, 120, 168, 200, 216];
  for (const cell of cells) heat[cell] = 255;
  for (const yaw of [-0.235, -0.63, 0.94, 1.8]) {
    for (const pitch of [-0.38, 0.1, 0.52]) {
      for (const zoom of [0.75, 1, 1.25]) {
        const view = {
          mode: 'world',
          selected: 0,
          preview,
          yaw,
          pitch,
          scout: { ...scout, activity: indoorSiege, report: { ...report, zoom, heat } },
        } as const;
        camera.update(view, 1920, 1080, 1 / 60);
        const k = camera.tableScale;
        for (const cell of cells) {
          const x = 1.25,
            z = (Math.floor(cell / 16) - 7.5) * 2.5;
          const projected = camera.project(x * k, approachHeight(camera.layout, x, z) * k, z * k);
          assert.deepEqual(camera.reportSpot(cell), { cell, x: projected.x, y: projected.y });
          assert.equal(camera.reportSpot(projected)?.cell, cell);
        }
        assert.equal(camera.reportSpot(23), undefined);
      }
    }
  }
  camera.update({ mode: 'world', selected: 0, preview, scout: { ...scout, report } }, 1920, 1080, 1 / 60);
  assert.equal(camera.reportSpot(cells[0]), undefined);
});

await test('The carpet, treads and landing receive density without changing their cloth material', () => {
  const scene = layout(0, 457, 0, indoorSiege);
  for (const detail of [0, 1]) {
    const { vertices } = build((s) => crownHall(s, scene, indoorStyles[0], true), detail);
    const bits = new Uint32Array(vertices.buffer);
    const heights = new Set<number>();
    for (let i = 0; i < vertices.length; i += 8) {
      const material = bits[i + 6] >>> 24;
      if ((material & 127) !== Mat.Cloth || vertices[i + 4] < 0.99) continue;
      if (Math.abs(Math.abs(vertices[i]) - 1.436) > 0.001) continue;
      // The upright risers terminate below the carpet’s top face.
      if ((material & 128) !== 0) heights.add(vertices[i + 1]);
    }
    const flight = scene.solids.find((q) => q.approach === 'steps')!;
    assert.equal(heights.size, steps(flight.h) + 1, 'the last step meets the landing');
    assert.ok(Math.abs(Math.min(...heights) - 0.0325) < 0.001);
    const landing = scene.solids.find((q) => q.approach === 'shelf')!;
    assert.ok(Math.abs(Math.max(...heights) - (landing.h + 0.0325)) < 0.001);
  }
});

await test('Density keeps route lines still until a gate is selected, then restores regular scouting', () => {
  const camera = new Director();
  const heat = new Uint8Array(256).fill(255);
  const env: Environment = { camera, time: 2, dt: 1 / 60, mood: DAY, resolution: 1, low: true };
  const draws: string[] = [];
  const stage: Stage = {
    light() {},
    draw(key) {
      draws.push(key);
    },
  };
  const survey = (gate: number, grid?: Uint8Array) => {
    draws.length = 0;
    const scoutMapState = { ...scout, gate, report: { ...report, heat: grid } };
    camera.update({ mode: 'world', selected: 0, preview, scout: scoutMapState }, 1920, 1080, 1 / 60);
    scoutMap(stage, camera, env, 0, scoutMapState);
    return draws.filter((key) => key.startsWith('scout-trace/')).length;
  };
  assert.equal(survey(-1, heat), camera.layout.lanes.length);
  assert.ok(!draws.includes('scout-chevron'));
  assert.equal(survey(1, heat), 1);
  assert.ok(draws.includes('scout-chevron'));
  assert.equal(survey(-1), camera.layout.lanes.length);
  assert.ok(draws.includes('scout-chevron'));
  assert.equal(env.density, undefined);
});

await test('A measured cell on the Rift Nexus ramp seam remains pickable at the upper landing', () => {
  const camera = new Director();
  const heat = new Uint8Array(256);
  heat[57] = 255;
  const view = {
    mode: 'world',
    selected: RegionId.RiftNexus,
    yaw: -0.235,
    pitch: 0.1,
    preview: { x: 42, y: 179, width: 664, height: 544 },
    scout: { ...scout, activity: ModeId.Campaign, report: { ...report, seed: 256, heat } },
  } as const;
  camera.update(view, 1440, 900, 1 / 60);
  const marker = camera.reportSpot(57);
  assert.ok(marker);
  assert.equal(camera.reportSpot(marker)?.cell, 57);
});
