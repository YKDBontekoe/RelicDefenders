import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indoorMaps, indoorSiege, maps } from '../packages/content';
import { ModeId } from '../packages/content/ids';
import { layout, openingState } from '../packages/content/layout';
import { Director } from '../apps/client/render/core/camera';
import { glide } from '../apps/client/render/core/arrival';
import { hypot, sub, type V } from '../apps/client/render/core/sculpt';
import { combatState } from './client.fixture';

const sizes = [
  [1280, 720],
  [390, 844],
] as const;
const places = [
  ...maps.map((m, map) => ({ name: m.name, map, mode: ModeId.Campaign })),
  ...indoorMaps.map((m, map) => ({ name: m.name, map, mode: indoorSiege })),
];
function arrival(map: number, mode: number, seat = 0) {
  const s = combatState();
  s.phase = 'prep';
  s.enemies = [];
  s.map = map;
  s.activity = s.config.mode = mode;
  s.config.map = map;
  s.state = openingState(map);
  const scene = layout(map, s.config.seed, s.state, mode);
  const p = s.players[0];
  Object.assign(p, scene.spawn, { x: scene.spawn.x + [0, -1.7, 1.7, -3.4][seat], vx: 0, vz: 0, yaw: 0 });
  const view = {
    mode: 'mission' as const,
    snapshot: s,
    me: p.id,
    yaw: 0,
    pitch: -0.12,
    distance: 4.7,
    fov: 66,
  };
  return { view, scene, hero: [p.x, p.y + 1.42, p.z] as V };
}

void test('every battlefield has an opening sweep that never crosses a wall', () => {
  for (const { name, map, mode } of places)
    for (const seat of [0, 1, 2, 3])
      for (const [w, h] of sizes) {
        const { view, scene, hero } = arrival(map, mode, seat);
        const c = new Director();
        c.update({ ...view, arrival: 0 }, w, h, 1 / 60);
        const label = `${name} seat ${seat} at ${w}`;
        assert.ok(c.arriving, label);
        const opening = c.eye;
        assert.ok(hypot(...sub(opening, hero)) > (scene.indoor ? 4 : 16), label + ' starts wide');
        const live = new Director();
        live.update(view, w, h, 1 / 60);
        let last = opening,
          seen = 0;
        for (let i = 1; i <= 120; i++) {
          c.update({ ...view, arrival: i / 120 }, w, h, 1 / 60);
          const eye = c.eye;
          if (hypot(...sub(eye, last)) > 0.001) {
            const point = ([x, y, z]: V) => ({ x, y, z });
            assert.ok(live.lineOfSight(point(last), point(eye)), label + ' hits a wall at ' + i);
          }
          assert.ok(Math.abs(eye[0]) < scene.bounds && Math.abs(eye[2]) < scene.bounds, label + ' leaves');
          if (i > 60 && c.project(...hero).visible) seen++;
          last = eye;
        }
        assert.ok(seen >= 57, label + ' keeps the hero in frame for ' + seen);
      }
});

void test('the sweep comes to rest on the live camera and hands over without a cut', () => {
  const { view } = arrival(0, ModeId.Campaign);
  const c = new Director(),
    live = new Director();
  live.update(view, 1280, 720, 1 / 60);
  c.update({ ...view, arrival: 1 }, 1280, 720, 1 / 60);
  assert.ok(hypot(...sub(c.eye, live.eye)) < 1e-6);
  assert.ok(hypot(...sub(c.forward, live.forward)) < 1e-6);
  assert.ok(Math.abs(c.fov - live.fov) < 1e-9);
  assert.deepEqual(c.fireAim(), { yaw: 0, pitch: -0.12 });
  c.update(view, 1280, 720, 1 / 60);
  assert.equal(c.arriving, false);
  assert.equal(glide(0), 0);
  assert.equal(glide(1), 1);
  let past = 0;
  for (let i = 1; i <= 100; i++) {
    const now = glide(i / 100);
    assert.ok(now > past && now - past < 0.03);
    past = now;
  }
});
