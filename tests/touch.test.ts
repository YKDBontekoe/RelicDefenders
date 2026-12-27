import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TouchContacts, thumbstick, swipeScale, touchMapFrame, touchMini } from '../apps/client/play/touch';
import { Director } from '../apps/client/render/camera';
import { maps } from '../packages/content';
import { combatState } from './client.fixture';

const viewports = [
  { width: 844, height: 390, left: 47, right: 47, top: 0, bottom: 21 },
  { width: 390, height: 844, left: 0, right: 0, top: 47, bottom: 34 },
  { width: 568, height: 320, left: 0, right: 0, top: 0, bottom: 0 },
  { width: 320, height: 568, left: 0, right: 0, top: 0, bottom: 0 },
  { width: 1024, height: 768, left: 0, right: 0, top: 22, bottom: 12 },
  { width: 768, height: 1024, left: 0, right: 0, top: 22, bottom: 12 },
];

await test('The stick has a resting zone, a walking range and a bounded sprint ring in every direction', () => {
  for (const radius of [26, 34, 42]) {
    const rest = thumbstick(2, 1, radius);
    assert.equal(Math.hypot(rest.x, rest.z), 0);
    const walk = thumbstick(0, -0.5 * radius, radius);
    assert.ok(walk.z > 0 && walk.z < 1 && !walk.sprint);
    const run = thumbstick(-500, 500, radius);
    assert.ok(run.sprint && run.x < 0 && run.z < 0);
    assert.ok(Math.abs(Math.hypot(run.x, run.z) - 1) < 1e-8);
    assert.ok(Math.abs(Math.hypot(run.left, run.top) - radius) < 1e-8);
  }
  assert.equal(swipeScale(390, 844), swipeScale(844, 390));
});

await test('Concurrent walk, fire and camera drags keep their owners until lifted or cancelled', () => {
  const input = new TouchContacts();
  assert.ok(input.begin(10, 'move', 60, 200));
  assert.ok(input.begin(20, 'fire', 630, 225));
  assert.ok(input.begin(30, 'look', 375, 130));
  assert.equal(input.begin(20, 'jump', 600, 240), false);
  assert.equal(input.begin(40, 'move', 600, 240), false);
  input.move(10, 60, 148, 34);
  assert.equal(input.stick.z, 1);
  assert.ok(input.stick.sprint);
  assert.equal(input.move(20, 632, 226, 34), undefined, 'minor drift must preserve lock');
  assert.deepEqual(input.move(20, 642, 210, 34), { role: 'fire', dx: 12, dy: -15 });
  assert.deepEqual(input.move(30, 353, 133, 34), { role: 'look', dx: -22, dy: 3 });
  input.advance();
  assert.ok(input.active('fire'));
  assert.equal(input.end(20, true), 'fire');
  assert.equal(input.active('fire'), false);
  assert.equal(input.stick.z, 1);
  assert.equal(input.end(20, false), undefined);
  assert.equal(input.move(20, 644, 212, 34), undefined);
  input.clear();
  assert.equal(input.stick.z, 0);
  assert.equal(input.stick.sprint, false);
  assert.equal(input.end(30, false), undefined);
  assert.ok(input.begin(10, 'move', 0, 0));
});

await test('A sub-tick tap survives exactly one frame, cancellation drops it, and revive holds remain continuous', () => {
  const input = new TouchContacts();
  input.begin(1, 'jump', 80, 90);
  input.end(1, false);
  assert.ok(input.active('jump'));
  input.advance();
  assert.ok(!input.active('jump'));
  input.begin(2, 'alt', 80, 90);
  input.end(2, true);
  assert.equal(input.active('alt'), false);
  input.begin(3, 'use', 80, 90);
  for (let i = 0; i < 120; i++) {
    input.advance();
    assert.ok(input.active('use'));
  }
  input.end(3, false);
  assert.equal(input.active('use'), false);
  input.begin(4, 'fire', 80, 90);
  input.clear();
  assert.ok(!input.active('fire') && !input.pending);
});

await test('Both minimap sides clear the safe area after rotation', () => {
  for (const screen of viewports) {
    for (const left of [false, true]) {
      const { cx, cy, radius } = touchMini(screen.width, screen.height, left, screen);
      assert.ok(cx - radius >= screen.left && cx + radius <= screen.width - screen.right);
      assert.ok(cy - radius >= screen.top && cy + radius <= screen.height - screen.bottom);
    }
  }
});

await test('The mobile tactical camera keeps every gate under its own ray and clear of the toolbars', () => {
  const snapshot = combatState();
  const camera = new Director();
  for (let map = 0; map <= maps.length; map++) {
    snapshot.map = map;
    for (const screen of viewports)
      for (const building of [false, true]) {
        const { width, height } = screen;
        const frame = touchMapFrame(width, height, screen, building);
        camera.update(
          {
            mode: 'mission',
            snapshot,
            me: snapshot.players[0].id,
            overhead: true,
            building,
            mapFrame: frame,
          },
          width,
          height,
          1 / 60,
        );
        const points = [
          ...camera.layout.lanes.map((lane) => lane[0]),
          ...camera.layout.npcs,
          ...camera.layout.switches,
        ];
        assert.ok(points.length);
        for (const point of points) {
          const p = camera.project(point.x, point.y, point.z);
          const diagnostic = [map, width, height, building, p.x, p.y].join(' ');
          assert.ok(
            p.visible &&
              p.x >= frame.x &&
              p.x <= frame.x + frame.width &&
              p.y >= frame.y &&
              p.y <= frame.y + frame.height,
            diagnostic,
          );
          const { origin, direction } = camera.ray(p.x, p.y);
          const distance = (point.y - origin.y) / direction.y;
          assert.ok(Math.abs(origin.x + distance * direction.x - point.x) < 1e-5, diagnostic);
          assert.ok(Math.abs(origin.z + distance * direction.z - point.z) < 1e-5, diagnostic);
        }
      }
  }
});

await test('Either shoulder stays in view on a phone when aiming and after a turn', () => {
  const snapshot = combatState(),
    p = snapshot.players[0];
  const camera = new Director();
  for (const shoulder of [-1, 1] as const)
    for (const aiming of [false, true])
      for (const yaw of [0, 1.25, 3.8]) {
        camera.update(
          {
            mode: 'mission',
            snapshot,
            me: p.id,
            fov: 66,
            distance: 4.7,
            yaw,
            aiming,
            shoulder,
            smoothing: 0,
          },
          390,
          844,
          1 / 60,
        );
        const head = camera.project(p.x, p.y + 1.62, p.z);
        assert.ok(head.visible && head.x > 58 && head.x < 332);
        assert.equal(Math.sign(195 - head.x), shoulder);
      }
});
