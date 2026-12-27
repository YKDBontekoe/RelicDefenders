import { enchantment } from './effects';
import { continent, landmark } from './atlas';
import { drawEnemy } from './bestiary';
import { drawTower } from './fortifications';
import { exhibitEnemy, exhibitTower } from './exhibits';
import { defenses, enemies, maps } from '../../../packages/content';
import { campScene, turntable, rosette } from './sanctuary';
import { contact, band } from './ambient';
import type { View } from './api';
import type { Environment, Stage } from './pipeline';
import { type Director } from './camera';
import { T, PI } from './sculpt';
import { actor } from './actors';
import { drawWeapon } from './weapons';
import { drawPet } from './companions';
import { decorate, showRune } from './decorations';
type Camp = Extract<View, { mode: 'camp' }>;
type World = Extract<View, { mode: 'world' }>;
type Inspect = Extract<View, { mode: 'hero' | 'inspect' }>;
export function showCamp(stage: Stage, view: Camp, e: Environment, camera: Director) {
  const t = e.time;
  campScene(stage, e, camera);
  for (const [i, p] of camera.campSlots.entries()) {
    const hero = view.heroes[i];
    if (!hero) continue;
    stage.draw(
      'camp-seat',
      (s) => {
        rosette(s, 0.539, 22, 0x514b57, 0xc99661, 3);
      },
      T(p[0], 0.012, p[2]),
    );
    if (i === view.selected) band(stage, [p[0], 0.016, p[2]], 0.537, 0xf8af4e, 0.68);
    if (hero) contact(stage, [p[0], 0.018, p[2]], 0.575, 0.744, 0.363);
    if (hero) enchantment(stage, camera, hero, p, t, e.low);
    if (hero)
      actor(stage, T(p[0], 0.011, p[2], PI + p[0] * (!camera.solo && i < 2 ? -0.126 : 0.15)), hero, {
        time: t + i * 0.96,
        detail: e.low ? 0 : 1,
      });
    if (hero?.pet) {
      const side = p[0] < 0 ? -1 : 1;
      const left = hero.classId === 0 || hero.classId === 4;
      const x = camera.solo ? p[0] - 0.762 : p[0] + (i >= 2 ? -side * 0.19 : left ? 0.087 : side * 0.357);
      drawPet(stage, camera, e, [x, 0.018, p[2] - 0.671], PI + p[0] * 0.198, hero.pet, {
        scale: camera.solo ? 0.683 : 0.576,
        hover: 0.48,
        phase: 1.381 * i,
      });
    }
  }
}
export function showWorld(stage: Stage, view: World, e: Environment, camera: Director) {
  continent(stage, camera, e, view.selected);
}
export function showHero(stage: Stage, view: Inspect, e: Environment, camera: Director) {
  turntable(stage, e, camera);
  const yaw = PI + (view.yaw ?? 0) - 0.171;
  if (view.mode === 'inspect') {
    const { kind, id } = view;
    if (kind === 'rune') {
      showRune(stage, camera, e, id, view.variant ?? (id ? id - 1 : 6), yaw);
      return;
    }
    if (kind === 'decor') {
      const scale =
        [1.104, 0.731, 0.636, 0.656, 0.921, 1.37, 1.78, 1.077, 1.097, 0.882, 0.872, 0.682][id] ?? 1;
      decorate(stage, camera, e, id, view.variant ?? 0, [0, 0.011, 0], yaw, { scale, inspect: true });
      return;
    }
    if (kind === 'pet') {
      const spec = { kind: id, stage: view.stage, rare: view.rare, accessory: view.variant };
      const scale =
        id === 8 ? 1.69 : [0, 1, 4, 10, 13, 14].includes(id) ? 1.485 : id === 9 || id === 5 ? 2.36 : 2.022;
      drawPet(stage, camera, e, [0, 0.029, 0], yaw, spec, { scale, hover: 0.153, detail: e.low ? 1 : 2 });
      return;
    }
    if (kind === 'map') {
      stage.draw(
        'landmark/' + id,
        (s) => landmark(s, id),
        T(0, 0.468, 0, yaw - PI, 0, 0, 0.993),
        0xffffff,
        1,
        'opaque',
        undefined,
        e.low ? 0 : 1,
      );
      return;
    }
    if (kind === 'defense') {
      const tower = exhibitTower(id, yaw, view.tier, view.variant, view.element);
      const scale = Math.min(1.069, 1.08 / (defenses[id]?.radius ?? 1));
      drawTower(stage, tower, e, camera, { inspect: true, scale });
      return;
    }
    if (kind === 'enemy' || kind === 'boss') {
      const boss = kind === 'boss';
      const mob = exhibitEnemy(id, boss, yaw);
      const template = boss ? maps[id] : enemies[id];
      drawEnemy(stage, mob, e, camera, {
        inspect: true,
        scale: Math.min(1.355, 1.877 / (template?.height ?? 1.8)),
      });
      return;
    }
    if (kind === 'weapon') {
      const gun = id < 7 || id === 14;
      const tall = id === 7 || id === 11 || id === 9;
      const angle = gun ? PI / 2 : 0;
      drawWeapon(
        stage,
        T(
          gun ? 0.228 : 0,
          tall ? 0.728 : 1,
          0,
          yaw + angle,
          gun ? -0.25 : 0,
          gun ? 0 : -0.398,
          gun ? 1.237 : tall ? 0.983 : 1.168,
        ),
        id,
        view.element,
        view.variant,
      );
      return;
    }
  }
  const hero = view.hero ?? { classId: 0 };
  const worn =
    view.mode === 'inspect' && view.kind === 'armor'
      ? { ...hero, appearance: { ...hero.appearance, armor: view.id } }
      : hero;
  if (view.mode === 'hero' && view.closeup) {
    const pose = actor(stage, T(0, 0, 0, yaw), worn, { time: e.time * 0.841, detail: 2 });
    const h = pose.head[1];
    stage.light([0.593, h + 0.099, -0.988], 0xffe6d9, 2.184, 0.479);
    stage.light([-0.36, h + 0.561, 0.402], 0xb0bbff, 1.547, 0.717);
    return;
  }
  enchantment(stage, camera, worn, [0, 0, 0], e.time, e.low, true);
  actor(stage, T(0, 0, 0, yaw), worn, {
    time: e.time,
    detail: e.low ? 0 : 2,
    celebrate: view.mode === 'hero' && view.celebrate,
  });
  if (worn.pet)
    drawPet(stage, camera, e, [0.619, 0.019, -0.267], yaw + 0.357, worn.pet, { scale: 0.733, hover: 0.399 });
}

/** The title is another angle on the live camp. Keep the left half clear for
 * the logotype and entry controls, then reuse the same instanced props in camp. */
export function showTitle(stage: Stage, e: Environment, lens: Director) {
  campScene(stage, e, lens, true);
  const lineup = [
    [1, -0.971, 0.484, -0.217],
    [0, -0.079, -0.384, -0.196],
    [3, 0.78, 0.887, 0.189],
  ];
  for (const [id, x, z, yaw] of lineup) {
    contact(stage, [x, 0.007, z], 0.581, 0.843, 0.338);
    actor(
      stage,
      T(x, 0.001, z, PI + yaw),
      { classId: id },
      { time: e.time + 0.683 * id, detail: e.low ? 0 : 1 },
    );
  }
  drawPet(
    stage,
    lens,
    e,
    [0.593, 0.011, -0.659],
    PI + 0.294,
    { kind: 2, stage: 1 },
    { scale: 0.773, phase: 0.679 },
  );
}
