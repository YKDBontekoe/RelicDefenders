import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classes, weapons } from '../packages/content';
import { canonicalSlots } from '../packages/progression/catalog';
import { starterPets } from '../packages/progression/profile';
import { Director } from '../apps/client/render/core/camera';
import { J } from '../apps/client/render/actors/costumes';
import { showHero } from '../apps/client/render/core/menus';
import { NIGHT } from '../apps/client/render/world/regions';
import { at, build, type Geometry, type M, type V } from '../apps/client/render/core/sculpt';
import type { View } from '../apps/client/render/core/api';
import type { Stage } from '../apps/client/render/core/pipeline';

type Display = Extract<View, { mode: 'hero' | 'inspect' }>;
const dt = 1 / 60;
function frame(camera: Director, view: Display, time: number, draw: Stage['draw']) {
  showHero(
    { light() {}, draw },
    view,
    { camera, dt, time, low: false, still: view.reducedMotion, mood: NIGHT, resolution: 1 },
    camera,
  );
}

await test('A portrait dolly reverses in place, settles at different refresh rates and skips motion when requested', () => {
  const view = { mode: 'hero', hero: { classId: 2 } } as const;
  for (const hz of [30, 60, 90, 120, 144]) {
    const c = new Director();
    function step(closeup: boolean, reducedMotion = false) {
      c.update({ ...view, closeup, reducedMotion }, 1280, 720, 1 / hz);
      return c.showcase.portrait;
    }
    assert.equal(step(false), 0);
    for (let i = 0; i < Math.floor(hz * 0.2); i++) step(true);
    const mid = c.showcase.portrait;
    assert.ok(mid > 0.42 && mid < 0.55);
    const reverse = step(false);
    assert.ok(reverse < mid && reverse > mid - 0.15);
    for (let i = 0; i < Math.ceil(0.4 * hz); i++) step(true);
    assert.equal(step(true), 1);
    assert.equal(step(false, true), 0);
    assert.equal(step(true, true), 1);
    assert.equal(c.showcase.entrance, 0);
    assert.equal(c.showcase.greeting, 0);
  }
});

await test('Switching camp focus fades between real party slots and the companion answers after the glance', () => {
  const c = new Director();
  const camp = { mode: 'camp' as const, heroes: [{ classId: 0 }, { classId: 1 }] };
  const select = (selected: number, reducedMotion = false) =>
    c.update({ ...camp, selected, reducedMotion }, 1280, 720, dt);
  select(0);
  assert.equal(c.showcase.weight(0), 1);
  select(1);
  assert.ok(c.showcase.weight(0) > 0 && c.showcase.weight(1) > 0);
  for (let i = 0; i < 20; i++) select(1);
  assert.ok(c.showcase.weight(1) > 0.96);
  const a = c.showcase.gesture(0, 4.52, 1);
  const b = c.showcase.gesture(0, 5.17, 1);
  assert.ok(a.look < 0 && a.answer === 0 && b.answer > 0.8);
  assert.equal(c.showcase.gesture(0, 5.17, 0).answer, 0);
  select(0, true);
  assert.equal(c.showcase.weight(1), 0);
  const frozen = c.showcase.gesture(0, 5.17, 1);
  assert.ok([frozen.look, frozen.dip, frozen.answer, frozen.lift, frozen.nod].every((value) => value === 0));
});

await test('Camp opens wide, moves toward the chosen slot and resets on return or solo play', () => {
  const heroes = [{ classId: 2 }, { classId: 2 }, null, null];
  for (const hz of [30, 60, 120]) {
    const c = new Director();
    const select = (selected: number, reducedMotion = false) => {
      c.update({ mode: 'camp', heroes, selected, reducedMotion }, 1280, 720, 1 / hz);
      const [x, , z] = c.campSlots[1];
      return c.project(x, 0, z).y - c.project(x, 2, z).y;
    };
    const wide = select(0);
    assert.equal(select(0), wide);
    const first = select(1);
    for (let i = 1; i < hz / 2; i++) select(1);
    const close = select(1);
    assert.ok(wide < first && first < close && close > wide * 1.08 && close < wide * 1.15);
    assert.ok(c.eye[0] > 0);
    const switching = select(0);
    assert.ok(wide < switching && switching < close && c.eye[0] > 0);
    const still = select(0, true);
    assert.ok(still >= close && c.eye[0] < 0);
    assert.equal(select(0, true), still);
    assert.equal(select(1, true), still);
    assert.ok(c.eye[0] > 0);
    assert.equal(select(3), wide);
    select(1, true);
    c.update({ mode: 'title' }, 1280, 720, dt);
    assert.equal(select(1), wide);
    select(0, true);
    const solo = { mode: 'camp' as const, heroes: [heroes[0]] };
    c.update({ ...solo, selected: 0 }, 1280, 720, dt);
    const eye = c.eye;
    c.update(solo, 1280, 720, dt);
    assert.deepEqual(c.eye, eye);
  }
});

/** Inspect the same bind vertices and joint matrices submitted to the GPU.
 * A screen-space rectangle around the pivot would miss a blade or wing tip. */
function bounds() {
  const shapes = new Map<string, Geometry>();
  return (
    key: string,
    model: Parameters<Stage['draw']>[1],
    root: M,
    joints: (M | undefined)[] | undefined,
    detail: number,
    visit: (p: V, joint: number) => void,
  ) => {
    const id = key + '/' + detail;
    let mesh = shapes.get(id);
    if (!mesh) {
      mesh = typeof model === 'function' ? build(model, detail) : model;
      shapes.set(id, mesh);
    }
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 8) {
      const joint = v[i + 7];
      visit(at(joints?.[joint] ?? root, [v[i], v[i + 1], v[i + 2]]), joint);
    }
  };
}

await test('Every starter weapon and companion fits the creation panels at 4:3 and 16:9', () => {
  const visit = bounds();
  for (const [w, h, left, right] of [
    [1024, 768, 328, 695],
    [1280, 720, 374, 906],
  ]) {
    for (const [classId, hero] of classes.entries()) {
      const c = new Director();
      const view: Display = { mode: 'hero', hero: { classId, pet: { kind: starterPets[classId] } } };
      c.update(view, w, h, 1);
      const seen = new Set<string>();
      for (let time = 0; time < 12.8; time += 0.67) {
        frame(c, view, time, (key, model, root, _color, _opacity, _layer, joints, detail = 1) => {
          const type = key.split('/')[0];
          if (type !== 'weapon' && type !== 'pet') return;
          seen.add(type);
          let minX = Infinity,
            maxX = -Infinity,
            top = Infinity;
          visit(key, model, root!, joints, detail, (p) => {
            const { x, y } = c.project(...p);
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            top = Math.min(top, y);
          });
          assert.ok(
            minX >= left && maxX < right && top > h * 0.069,
            hero.name + ' ' + key + ' at ' + w + ': ' + [minX, maxX, top].join(', '),
          );
        });
      }
      assert.equal(seen.size, 2);
    }
  }
});

await test('The Arcanist portrait stays clear of the orbiting crystals throughout the idle cycle', () => {
  const visit = bounds();
  for (const reducedMotion of [true, false]) {
    const c = new Director();
    const view: Display = { mode: 'hero', hero: { classId: 1 }, closeup: true, reducedMotion };
    for (let i = 0; i < 36; i++) {
      c.update(view, 1280, 720, dt);
      frame(
        c,
        view,
        reducedMotion ? 0 : i * 0.174,
        (key, model, root, _color, _opacity, _layer, joints, detail = 1) => {
          if (!key.startsWith('hero')) return;
          const face = c.project(...at(joints![J.head]!, [0, 0, 0.085]));
          assert.ok(face.x > 510 && face.x < 770 && face.y > 202 && face.y < 385);
          let distance = Infinity;
          visit(key, model, root!, joints, detail, (p, joint) => {
            if (joint !== J.device) return;
            const gem = c.project(...p);
            distance = Math.min(distance, Math.hypot((gem.x - face.x) / 91, (gem.y - face.y) / 106));
          });
          assert.ok(Number.isFinite(distance) && distance > 1, 'A crystal crossed the face');
        },
      );
    }
  }
});

await test('All Codex weapons clear the plinth, retain their element and show the complete set', () => {
  const visit = bounds();
  const c = new Director();
  for (const [id, spec] of weapons.entries()) {
    for (const yaw of [0, 1.37, Math.PI, 4.9]) {
      const view: Display = { mode: 'inspect', kind: 'weapon', id, yaw, reducedMotion: true };
      c.update(view, 1280, 720, dt);
      let count = 0;
      frame(c, view, 0, (key, model, root, _color, _opacity, _layer, joints, detail = 1) => {
        if (!key.startsWith('weapon/') && !key.startsWith('codex/shield/')) return;
        if (key.startsWith('weapon/')) assert.equal(key, 'weapon/' + id + '/' + spec.element + '/0');
        count++;
        let bottom = Infinity,
          top = -Infinity;
        visit(key, model, root!, joints, detail, ([, y]) => {
          bottom = Math.min(bottom, y);
          top = Math.max(top, y);
        });
        assert.ok(bottom > 0.08 && top < 2.51, spec.name + ' vertical bounds ' + bottom + ' .. ' + top);
      });
      assert.equal(count, id === 10 || id === 13 ? 2 : 1);
    }
  }
});

await test('ornamented Codex pieces fit a compact gallery and ultrawide preview through a full turn', () => {
  const visit = bounds();
  const cases = [
    ...weapons.map((_, id) => ({ kind: 'weapon' as const, id })),
    ...canonicalSlots.slice(1).map((id) => ({ kind: 'equipment' as const, id })),
  ];
  for (const [w, h, preview] of [
    [320, 568, { x: 8, y: 48, width: 304, height: 211 }],
    [844, 390, { x: 8, y: 47, width: 316, height: 329 }],
    [2560, 1080, { x: 827, y: 98, width: 891, height: 851 }],
  ] as const) {
    const c = new Director();
    for (const entry of cases) {
      for (let step = 0; step < 12; step++) {
        const yaw = (step * Math.PI) / 6;
        const view: Display = { mode: 'inspect', ...entry, yaw, tier: 7, preview, reducedMotion: true };
        c.update(view, w, h, dt);
        let parts = 0;
        frame(c, view, 0, (key, model, root, _color, _opacity, _layer, joints, detail = 1) => {
          if (!key.startsWith('weapon/') && !key.startsWith('codex/')) return;
          parts++;
          let margin = Infinity;
          visit(key, model, root!, joints, detail, (p) => {
            const { x, y } = c.project(...p);
            margin = Math.min(
              margin,
              x - preview.x,
              y - preview.y,
              preview.x + preview.width - x,
              preview.y + preview.height - y,
            );
          });
          assert.ok(margin >= 4, key + ' at ' + w + ' yaw ' + yaw + ' margin ' + margin);
        });
        assert.ok(parts > 0);
      }
    }
  }
});
