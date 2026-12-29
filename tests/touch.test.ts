import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TouchContacts, thumbstick, swipeScale, touchMapFrame, touchMini } from '../apps/client/play/touch';
import { gateBadgeDiameter, desktopMapFrame, LabelSpace, radarFrame } from '../apps/client/play/labelSpace';
import { castle } from '../packages/content/castle';
import { Director } from '../apps/client/render/core/camera';
import { indoorMaps, indoorSiege, maps } from '../packages/content';
import { layout } from '../packages/content/layout';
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

await test('The radar fits the castle, room corners and gates without covering a breach with north', () => {
  const home = layout(10);
  const rooms = indoorMaps.map((_, map) => layout(map, 0, 0, indoorSiege));
  for (let radius = 32; radius <= 165; radius++) {
    const { centerZ, scale, crownZ, icon, north, badge } = radarFrame(radius, 10, home, 2);
    assert.ok(crownZ > castle.hall && crownZ < castle.foot);
    assert.ok(north - (crownZ - centerZ) * scale >= 6 * icon + badge);
    assert.ok(north + badge + 0.5 < radius + 16);
    assert.ok(Math.hypot(castle.court, castle.court + centerZ) * scale < radius);
    assert.ok(Math.hypot(castle.halfWidth, castle.north - centerZ) * scale < radius);
    for (const [map, field] of rooms.entries()) {
      const dial = radarFrame(radius, map, field, 2);
      const { halfWidth, halfDepth } = indoorMaps[map];
      assert.ok(Math.hypot(halfWidth, halfDepth) * dial.scale < radius);
      for (const [gate] of field.lanes) {
        const gap = Math.hypot(gate.x * dial.scale, dial.north - gate.z * dial.scale);
        const outer = (gate.y > 0 ? 5.8 : 3.8) * dial.mark;
        assert.ok(gap > dial.badge + outer, 'north vs. gate ' + map + ' at radius ' + radius);
      }
    }
  }
});

await test('Desktop tactical gates, labels and placement rays fit between both measured side panels', () => {
  const snapshot = combatState();
  const camera = new Director();
  // Viewport width, viewport height, measured gap, HUD scale.
  const screens = [
    [1024, 656, 498, 1],
    [940, 768, 466, 1.25],
    [1280, 720, 660, 1],
    [1440, 900, 824, 1],
    [1920, 1080, 1100, 0.8],
    [3440, 1440, 570, 1.25],
  ];
  for (const [map, mode] of [
    ...maps.map((_, i) => [i, 0]),
    ...indoorMaps.map((_, i) => [i, indoorSiege]),
    [10, 7],
  ]) {
    snapshot.map = snapshot.config.map = map;
    snapshot.config.mode = mode;
    const view = { mode: 'mission' as const, snapshot, me: snapshot.players[0].id, overhead: true };
    for (const [width, height, gap, hud] of screens) {
      const frame = desktopMapFrame(width, height, gap, hud)!;
      camera.update({ ...view, mapFrame: frame }, width, height, 1 / 60);
      checkGateCaptions(camera, frame, hud);
      const points = [
        ...camera.layout.lanes.map((lane) => lane[0]),
        ...camera.layout.switches,
        ...camera.layout.npcs,
      ];
      assert.ok(points.length);
      for (const q of points) {
        const p = camera.project(q.x, q.y + 0.5, q.z);
        const info = [map, mode, width, height, p.x, p.y].join(' ');
        assert.ok(p.visible && Math.abs(p.x - width / 2) <= gap / 2 - frame.labelPadding + 0.1, info);
        const { origin, direction } = camera.ray(p.x, p.y);
        const t = (q.y + 0.5 - origin.y) / direction.y;
        assert.ok(Math.abs(origin.x + t * direction.x - q.x) < 1e-5, info);
        assert.ok(Math.abs(origin.z + t * direction.z - q.z) < 1e-5, info);
      }
    }
  }
});

// Check full names as well as the compact marks used for nearby gates.
function checkGateCaptions(camera: Director, frame: { y: number; height: number }, hud: number) {
  const { width, height } = camera;
  const space = new LabelSpace();
  space.reset(width, height);
  const gates = camera.layout.lanes;
  const size = Math.max(12, 14 * Math.max(0.81, Math.min(1.5, height / 880)) * hud);
  const pins = gates.map(([gate]) => camera.project(gate.x, gate.y + 0.5, gate.z));
  const diameter = gateBadgeDiameter(pins, size);
  const h = diameter || size * 1.9;
  for (const [i, [gate, next]] of gates.entries()) {
    const { x, y } = pins[i];
    const w = diameter || size * (gate.y > 0 ? 8 : 5.6);
    const pos = space.gate(
      Math.max(w / 2 + 6, Math.min(x, width - w / 2 - 6)),
      y,
      w,
      h,
      next.z > gate.z,
      frame,
    );
    const info = [width, height, hud, gate.x, gate.z, y, pos].join(' ');
    assert.ok(pos != null && pos - h / 2 >= frame.y && pos + h / 2 <= frame.y + frame.height, info);
    assert.ok(Math.abs(pos - y) >= h / 2 + 10, 'spawn marker under gate label ' + info);
  }
}

await test('nearby portals use Scout numbers that still fit at the largest HUD setting', () => {
  const pair = [
    { x: 124, y: 89 },
    { x: 149, y: 90 },
  ];
  const diameter = gateBadgeDiameter(pair, 14.2);
  assert.ok(diameter >= 21 && diameter <= 22);
  assert.equal(gateBadgeDiameter([pair[0], { x: 307, y: 89 }], 14.2), 0);
});

await test('The mobile tactical camera keeps every gate under its own ray and clear of the toolbars', () => {
  const snapshot = combatState();
  const camera = new Director();
  for (const [map, mode] of [
    ...maps.map((_, i) => [i, 0]),
    [10, 7],
    ...indoorMaps.map((_, i) => [i, indoorSiege]),
  ]) {
    snapshot.map = snapshot.config.map = map;
    snapshot.config.mode = mode;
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
        for (const hud of [0.8, 1, 1.25]) checkGateCaptions(camera, frame, hud);
        const points = [
          ...camera.layout.lanes.map((lane) => lane[0]),
          ...camera.layout.npcs,
          ...camera.layout.solids.filter((q) => q.castle === 'throne' || q.castle === 'stair'),
          ...camera.layout.switches,
        ];
        assert.ok(points.length);
        for (const point of points) {
          const p = camera.project(point.x, point.y, point.z);
          const diagnostic = [map, mode, width, height, building, p.x, p.y].join(' ');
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

await test('Tactical floors and gates remain between the WebGPU clip planes on tall and very wide displays', () => {
  const snapshot = combatState();
  const camera = new Director();
  let beyondNormalView = false;
  for (const [map, mode] of [
    ...maps.map((_, i) => [i, 0]),
    ...indoorMaps.map((_, i) => [i, indoorSiege]),
    [10, 7],
  ]) {
    snapshot.map = snapshot.config.map = map;
    snapshot.config.mode = mode;
    const view = { mode: 'mission' as const, snapshot, me: snapshot.players[0].id };
    const frames = viewports.flatMap((screen) =>
      [true, false].map((placing) => ({
        ...screen,
        frame: touchMapFrame(screen.width, screen.height, screen, placing),
      })),
    );
    for (const { width, height, frame } of [
      ...frames,
      {
        width: 3440,
        height: 1440,
        frame: desktopMapFrame(3440, 1440, 570, 1.25)!,
      },
    ]) {
      camera.update({ ...view, overhead: true, mapFrame: frame }, width, height, 1 / 60);
      const scene = camera.layout;
      for (const q of [scene.spawn, ...scene.lanes.flat(), ...scene.objectives, ...scene.switches]) {
        const { depth } = camera.project(q.x, q.y, q.z);
        beyondNormalView ||= depth > 480;
        assert.ok(
          depth > camera.nearPlane + 2 && depth < camera.farPlane - 2,
          [map, mode, width, height, depth].join(' '),
        );
      }
    }
    camera.update(view, 1280, 720, 1 / 60);
    assert.equal(camera.nearPlane, 0.045);
    assert.equal(camera.farPlane, 480);
  }
  assert.ok(beyondNormalView, 'Include a field that would be clipped by the normal far plane');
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
