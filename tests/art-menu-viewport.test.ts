import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director, atlas } from '../apps/client/render/core/camera';
import type { Lens, View } from '../apps/client/render/core/api';
import { at, build, ID, type Geometry, type V } from '../apps/client/render/core/sculpt';
import { showHero } from '../apps/client/render/core/menus';
import { NIGHT } from '../apps/client/render/world/regions';
import { defenses, indoorMaps, indoorSiege, maps } from '../packages/content';
import { cycleTicks } from '../apps/client/render/defenses/defense-motion';

// The unobstructed rectangles include a notched phone in either orientation,
// a small landscape screen, a portrait tablet and an off-center safe area.
const windows = [
  [390, 844, 8, 105, 374, 260],
  [844, 390, 34, 50, 397, 284],
  [568, 320, 11, 50, 246, 232],
  [768, 1024, 15, 68, 738, 350],
  [932, 430, 54, 51, 434, 312],
];
const dt = 1 / 60;

function fit(camera: Director, { x, y, width, height }: NonNullable<Lens['preview']>, position: V) {
  const p = camera.project(...position);
  assert.ok(
    p.visible && p.x >= x && p.x <= x + width && p.y >= y && p.y <= y + height,
    JSON.stringify({ canvas: [camera.width, camera.height], position, p }),
  );
}

await test('Compact previews keep all camp heroes visible on rotation and restore the desktop shot', () => {
  const c = new Director();
  const view: View = { mode: 'hero', hero: { classId: 2 }, reducedMotion: true };
  c.update(view, 1280, 720, dt);
  const reference = c.project(0, 1.65, 0);
  for (const [w, h, x, y, width, height] of windows) {
    const preview = { x, y, width, height };
    c.update({ ...view, preview }, w, h, dt);
    fit(c, preview, [0, 0, 0]);
    fit(c, preview, [0, 2.08, 0]);
    const pivot = c.project(0, 1.07, 0);
    assert.ok(Math.abs(pivot.x - x - width / 2) < 0.001 && Math.abs(pivot.y - y - height / 2) < 0.001);
    for (let n = 1; n <= 4; n++) {
      const heroes = Array.from({ length: n }, (_, classId) => ({ classId }));
      for (let selected = -1; selected < n; selected++) {
        c.update({ mode: 'camp', heroes, preview, selected, reducedMotion: true }, w, h, dt);
        for (const [cx, , cz] of c.campSlots.slice(0, n)) {
          fit(c, preview, [cx, 0, cz]);
          fit(c, preview, [cx, 2, cz]);
          fit(c, preview, [cx, 2.19, cz]);
        }
      }
    }
  }
  c.update(view, 1280, 720, dt);
  assert.deepEqual(c.project(0, 1.65, 0), reference);
});

await test('World pins stay over the open globe through a full turn in both orientations', () => {
  const c = new Director();
  for (const [w, h, x, y, width, height] of windows) {
    const preview = { x, y, width, height };
    for (let i = 0; i < 36; i++) {
      c.update({ mode: 'world', selected: 0, yaw: (2 * Math.PI * i) / 36, preview }, w, h, dt);
      for (const [px, py, pz] of atlas) fit(c, preview, [px, py + 0.31, pz]);
    }
  }
});

await test('Each scout gate stays over its portal and inside the available space during orbit', () => {
  const c = new Director();
  for (const [w, h, x, y, width, height] of [[1280, 720, 263, 55, 575, 575], ...windows]) {
    const preview = { x, y, width, height };
    for (const [activity, sites] of [
      [0, maps],
      [indoorSiege, indoorMaps],
    ] as const)
      for (const [selected, map] of sites.entries()) {
        for (let i = 0; i < 24; i++) {
          const yaw = (i * Math.PI) / 12;
          for (const pitch of [-0.55, 0, 0.47]) {
            c.update(
              {
                mode: 'world',
                selected,
                scout: { activity, gate: 0, state: 0, survival: false },
                preview,
                pitch,
                yaw,
              },
              w,
              h,
              dt,
            );
            const pins = c.worldPins();
            assert.equal(pins.length, map.gates);
            for (const [i, [p]] of c.layout.lanes.entries()) {
              const k = c.tableScale;
              const pos: V = [p.x * k, (p.y + 5.25) * k, p.z * k];
              assert.deepEqual(pins[i], c.project(...pos));
              fit(c, preview, pos);
            }
            for (const p of c.layout.objectives)
              fit(c, preview, [p.x * c.tableScale, p.y * c.tableScale, p.z * c.tableScale]);
          }
        }
      }
  }
  c.update({ mode: 'world', selected: 0 }, 1280, 720, dt);
  assert.equal(c.worldPins().length, atlas.length);
});

await test('The Codex firing cycle keeps moving defense parts clear of the header, side panels and replay bar', () => {
  const c = new Director();
  const bounds = [[1280, 720, 390, 62, 485, 545], ...windows];
  const geometry = new Map<string, Geometry>();
  for (const [id, spec] of defenses.entries()) {
    for (const [w, h, x, y, width, height] of bounds) {
      const preview = { x, y, width, height };
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity;
      for (const variant of [0, 7])
        for (const yaw of [0, 1.5, 3.8, 4.71])
          for (const phase of [0, 0.28]) {
            const v = { mode: 'inspect', kind: 'defense', id, tier: 5, variant, yaw, preview } as const;
            c.update(v, w, h, dt);
            const time = 1.08 + (phase * cycleTicks[id]) / 30;
            showHero(
              {
                light() {},
                draw(key, model, root = ID, _color, _alpha, _layer, joints) {
                  if (!key.startsWith('tower/')) return;
                  if (!geometry.has(key))
                    geometry.set(key, typeof model === 'function' ? build(model) : model);
                  const p = geometry.get(key)!.vertices;
                  for (let i = 0; i < p.length; i += 8) {
                    const pos = c.project(...at(joints?.[p[i + 7]] ?? root, [p[i], p[i + 1], p[i + 2]]));
                    left = Math.min(left, pos.x);
                    right = Math.max(right, pos.x);
                    top = Math.min(top, pos.y);
                    bottom = Math.max(bottom, pos.y);
                  }
                },
              },
              v,
              { camera: c, dt, time, low: false, mood: NIGHT, resolution: 1 },
              c,
            );
          }
      const label = spec.name + ' ' + w + 'px ' + [left, top, right, bottom].map(Math.round).join(' ');
      assert.ok(
        left < right && top < bottom && left >= x && right <= x + width && top >= y && bottom <= y + height,
        label,
      );
    }
  }
});
