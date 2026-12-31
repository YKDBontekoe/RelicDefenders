import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RealmWheel } from '../apps/client/play/realms';
import { realms } from '../apps/client/render/core/realms';

function local(start: string | null = null) {
  const saved = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => saved.get(key) ?? start,
    setItem(key: string, value: string) {
      saved.set(key, value);
    },
  });
  return { saved, storage };
}
const bell = [{ x: 470, y: 430, radius: 32 }];

await test('A horizontal sweep follows a single pointer, commits on release and eases for 760 ms', () => {
  const { storage, saved } = local();
  const wheel = new RealmWheel(storage);
  assert.ok(wheel.start(1, 500, 450, 1000, 0));
  assert.equal(wheel.start(2, 450, 450, 1000, 5), false);
  wheel.move(2, 100, 480);
  assert.equal(wheel.frame(12, false).slide, 0);
  wheel.move(1, 470, 445);
  const first = wheel.frame(16, false).slide;
  assert.ok(first > 0 && first < 0.1);
  wheel.move(1, 300, 455);
  const next = wheel.frame(26, false);
  assert.ok(next.slide > first && next.slide < 1);
  assert.equal(next.index, 0);
  assert.equal(saved.size, 0);
  assert.equal(wheel.stop(2, 300, 455, 39, bell), undefined);
  assert.deepEqual(wheel.stop(1, 300, 455, 46, bell), {
    kind: 'travel',
    index: 1,
    notice: 'A new perspective...',
  });
  assert.equal(new RealmWheel(storage).selected, 1);
  assert.equal(wheel.frame(46, false).slide, next.slide);
  assert.equal(wheel.start(1, 500, 450, 1000, 200), false);
  const midpoint = wheel.frame(426, false);
  assert.equal(midpoint.index, 0);
  assert.ok(Math.abs(midpoint.slide - (next.slide + 1) * 0.5) < 1e-6);
  assert.ok(wheel.frame(805, false).slide > 0.999);
  const resting = wheel.frame(806, false);
  assert.equal(resting.slide, 0);
  assert.equal(resting.index, 1);
});

await test('Vertical scroll, a short tug over a secret, and pointer cancellation never count as discovery', () => {
  const { storage, saved } = local();
  const wheel = new RealmWheel(storage);
  assert.ok(wheel.start(3, 350, 230, 1000, 0));
  wheel.move(3, 353, 300);
  wheel.move(3, 800, 285);
  assert.equal(wheel.frame(40, false).slide, 0);
  assert.equal(wheel.stop(3, 800, 285, 80, bell), undefined);
  assert.ok(wheel.start(4, 430, 430, 1000, 90));
  assert.equal(wheel.stop(4, 473, 430, 120, bell), undefined);
  const drag = wheel.frame(120, false).slide;
  assert.ok(drag < 0);
  const returning = wheel.frame(280, false);
  assert.ok(drag < returning.slide && returning.slide < 0);
  assert.equal(returning.reaction, undefined);
  assert.equal(wheel.frame(480, false).slide, 0);
  assert.ok(wheel.start(5, 766, 410, 1000, 482));
  wheel.move(5, 200, 405);
  wheel.cancel(500, 6);
  assert.ok(wheel.frame(510, false).slide > 0.5);
  wheel.cancel(515, 5);
  assert.equal(wheel.stop(5, 200, 410, 528, bell), undefined);
  assert.equal(wheel.frame(890, false).slide, 0);
  assert.equal(wheel.selected, 0);
  assert.equal(saved.size, 0);
});

await test('Scenery picks respect the projected radius, cooldown and expiry even with reduced motion', () => {
  const wheel = new RealmWheel(local().storage);
  const targets = [...bell, { x: 560, y: 430, radius: 20 }];
  const tap = (x: number, t: number) => {
    assert.ok(wheel.start(4, x, 430, 740, t));
    return wheel.stop(4, x, 430, t + 1, targets);
  };
  assert.equal(tap(533, 100), undefined);
  assert.deepEqual(tap(547, 200), { kind: 'secret', index: 0 });
  assert.deepEqual(wheel.frame(451, false).reaction, { age: 0.25, target: 1 });
  assert.equal(tap(470, 500), undefined);
  assert.deepEqual(tap(470, 1200), { kind: 'secret', index: 0 });
  wheel.hover(3, -2);
  assert.equal(wheel.frame(1240, false).x, 1);
  const still = wheel.frame(1240, true);
  assert.equal(still.x, 0);
  assert.equal(still.y, 0);
  assert.equal(still.reaction?.target, 0);
  assert.equal(wheel.frame(5201, true).reaction, undefined);
  assert.ok(wheel.start(1, 200, 200, 390, 5500));
  wheel.move(1, 143, 199);
  assert.equal(wheel.frame(5550, true).slide, 0);
  assert.equal(wheel.stop(1, 143, 199, 5600, [])?.index, 1);
  const changed = wheel.frame(5600, true);
  assert.equal(changed.index, 1);
  assert.equal(changed.slide, 0);
});

await test('Trackpad inertia cannot trigger another crossing, including after the animation', () => {
  const wheel = new RealmWheel(local().storage);
  assert.equal(wheel.scroll(-3, 260, 5), undefined);
  assert.equal(wheel.scroll(-40, -5, 20), undefined);
  assert.equal(wheel.scroll(-35, 3, 200), undefined);
  assert.equal(wheel.scroll(-34, 3, 220)?.index, 5);
  for (let t = 235; t < 1500; t += 30) assert.equal(wheel.scroll(-33, 0, t), undefined);
  assert.equal(wheel.selected, 5);
  assert.equal(wheel.scroll(62, 3, 1800)?.index, 0);
  assert.equal(wheel.selected, 0);
});

await test('overlapping touch radii on a small landscape screen preserve every cap centre', () => {
  const wheel = new RealmWheel(local().storage);
  const caps = [130, 148, 166].map((x) => ({ x, y: 76, radius: 20 }));
  for (const [i, cap] of caps.entries()) {
    const time = i * 1200;
    assert.ok(wheel.start(1, cap.x, cap.y, 320, time));
    assert.equal(wheel.stop(1, cap.x, cap.y, time + 24, caps)?.kind, 'secret');
    assert.equal(wheel.frame(time + 42, false).reaction?.target, i);
  }
});

await test('Six discoveries and the selected index survive reload, in either direction, without repeat notices', () => {
  const { storage, saved } = local();
  for (const sign of [-1, 1]) {
    saved.clear();
    const notices: string[] = [];
    for (let i = 1; i <= realms.length * 4; i++) {
      const wheel = new RealmWheel(storage);
      assert.ok(wheel.start(7, 220, 70, 410, 0));
      const change = wheel.stop(7, 220 - sign * 147, 80, 100, []);
      assert.equal(change?.index, (i * sign + 24) % realms.length);
      if (change?.notice) notices.push(change.notice);
    }
    assert.deepEqual(notices, ['A new perspective...', "You've seen every realm."]);
    assert.equal(saved.size, 1);
    assert.deepEqual(JSON.parse(saved.get('relic.realms.v1')!), { index: 0, mask: 63 });
  }
});

await test('Missing or corrupted local storage leaves in-memory cycling and discovery intact', () => {
  for (const value of [
    'null',
    '{',
    '{"index":6,"mask":1}',
    '{"index":2,"mask":100}',
    '{"index":"2","mask":1}',
  ])
    assert.equal(new RealmWheel(local(value).storage).selected, 0);
  const wheel = new RealmWheel(() => {
    throw Error('Storage disabled');
  });
  assert.equal(wheel.selected, 0);
  assert.equal(wheel.scroll(110, 1, 1)?.notice, 'A new perspective...');
  assert.equal(wheel.scroll(110, 1, 1091)?.index, 2);
});
