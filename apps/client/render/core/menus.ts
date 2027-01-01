import { equipment } from '../actors/equipment';
import { SlotId, gearFinish } from '../../../../packages/progression/catalog';
import { showSeal } from './seals';
import { flying } from '../companions/companion-kit';
import { CompanionId, ClassId, WeaponId } from '../../../../packages/content/ids';
import { enchantment } from './effects';
import { continent, landmark } from './atlas';
import { drawEnemy } from '../bestiary/bestiary';
import { demonstration } from '../defenses/defense-motion';
import { drawTower } from '../defenses/fortifications';
import { exhibitEnemy, exhibitTower } from '../world/exhibits';
import { classes, defenses, enemyById, maps, weapons } from '../../../../packages/content';
import { campScene, turntable, rosette } from '../world/sanctuary';
import { contact, band } from '../world/ambient';
import type { View } from './api';
import type { Environment, Stage } from './pipeline';
import { type Director } from './camera';
import { T, PI, clamp, mix, color, type V, multiply } from './sculpt';
import { actor } from '../actors/actors';
import { drawWeapon, shield, iron, brass, elements } from '../actors/weapons';
import { drawPet } from '../companions/companions';
import { decorate, showRune } from '../world/decorations';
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
    const light = camera.showcase.weight(i);
    const accent = color(classes[hero.classId]?.color);
    if (light > 0.01) {
      const wake = camera.showcase.greeting;
      band(stage, [p[0], 0.017, p[2]], 0.537, 0xffd883, light * 0.85);
      if (!camera.solo) stage.light([p[0] - 0.29, 1.936, p[2] - 0.752], 0xffeddb, 1.851, light * 0.741);
      if (wake > 0) band(stage, [p[0], 0.02, p[2]], 0.518 - wake * 0.047, accent, light * wake * 0.78);
    }
    contact(stage, [p[0], 0.018, p[2]], 0.575, 0.744, 0.363);
    enchantment(stage, camera, hero, p, t, e.low, false, 0, PI, e.still);
    const side = p[0] < 0 ? -1 : 1;
    const left = hero.classId === ClassId.Vanguard || hero.classId === ClassId.Reaper;
    const offset = camera.solo ? -0.812 : i >= 2 ? -side * 0.19 : left ? 0.087 : side * 0.357;
    const time = t + i * 0.96;
    const gesture = camera.showcase.gesture(hero.classId, time, hero.pet ? Math.sign(offset) : 0, light);
    actor(stage, T(p[0], 0.011, p[2], PI + p[0] * (!camera.solo && i < 2 ? -0.126 : 0.15)), hero, {
      time,
      detail: e.low ? 0 : 1,
      gesture,
    });
    if (hero.pet)
      drawPet(stage, camera, e, [p[0] + offset, 0.018, p[2] - 0.671], PI + p[0] * 0.198, hero.pet, {
        scale: camera.solo ? 0.683 : 0.576,
        hover: 0.48,
        phase: 1.381 * i,
        attention: Math.sign(offset) * gesture.answer,
      });
  }
}
export function showWorld(stage: Stage, view: World, e: Environment, camera: Director) {
  continent(stage, camera, e, view.selected);
}
function showWeapon(stage: Stage, view: Extract<View, { mode: 'inspect' }>, e: Environment, yaw: number) {
  const id = view.id;
  const finish = gearFinish(view.tier);
  const element = view.element ?? weapons[id]?.element ?? 0;
  drawWeapon(stage, exhibitWeapon(id, yaw), id, element, view.variant, 1, e.low ? 0 : 2, undefined, finish);
  if (id === WeaponId.DualDaggers)
    drawWeapon(
      stage,
      exhibitWeapon(id, yaw, -1),
      id,
      element,
      view.variant,
      1,
      e.low ? 0 : 2,
      undefined,
      finish,
    );
  if (id === WeaponId.SwordAndShield) {
    const hue = elements[element] ?? elements[0];
    stage.draw(
      'codex/shield/' + hue + '/' + finish,
      (s) => shield(s, iron, brass, hue, 1.16, false, finish),
      multiply(T(0, 1.18, 0, yaw), T(-0.233, -0.014, 0.197, 0.194, -0.08, -0.126)),
    );
  }
}
function petScale(id: number) {
  return id === CompanionId.MossStag
    ? 1.69
    : flying(id)
      ? 1.485
      : id === CompanionId.ClockworkBeetle || id === CompanionId.Slime
        ? 2.36
        : 2.022;
}
function showEquipment(stage: Stage, view: Extract<View, { mode: 'inspect' }>, e: Environment, yaw: number) {
  const id = view.id;
  const finish = gearFinish(view.tier);
  // Expand the small casting of a ring to occupy the same study area
  // as a pair of pauldrons. Keep the hero's costume preview separate.
  const size = id === SlotId.LeftRing ? 2.98 : id === SlotId.Chest || id === SlotId.Boots ? 1.94 : 2.31;
  stage.draw(
    'codex/equipment/' + id + '/' + finish,
    (s) => equipment(s, id, -1, finish),
    T(0, 1.18, 0, yaw, 0, 0, size),
    0xffffff,
    1,
    'opaque',
    undefined,
    e.low ? 0 : 2,
  );
}

function showExhibit(
  stage: Stage,
  view: Extract<View, { mode: 'inspect' }>,
  e: Environment,
  camera: Director,
  yaw: number,
) {
  const { kind, id } = view;
  if (kind === 'seal' && view.seal) return showSeal(stage, camera, e, view.seal, yaw);
  if (kind === 'rune') {
    showRune(stage, camera, e, id, view.variant ?? (id ? id - 1 : 6), yaw);
    return;
  }
  if (kind === 'decor') {
    const scale = [1.104, 0.731, 0.636, 0.656, 0.921, 1.37, 1.78, 1.077, 1.097, 0.882, 0.872, 0.682][id] ?? 1;
    decorate(stage, camera, e, id, view.variant ?? 0, [0, 0.011, 0], yaw, { scale, inspect: true });
    return;
  }
  if (kind === 'pet') {
    const spec = { kind: id, stage: view.stage, rare: view.rare, accessory: view.variant, form: view.form };
    const scale = petScale(id);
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
    drawTower(stage, tower, e, camera, {
      inspect: true,
      scale,
      attack: demonstration(id, e.time, camera.showcase.replayAge),
    });
    return;
  }
  if (kind === 'enemy' || kind === 'boss') {
    const boss = kind === 'boss';
    const mob = exhibitEnemy(id, boss, yaw);
    const template = boss ? maps[id] : enemyById[id];
    drawEnemy(stage, mob, e, camera, {
      inspect: true,
      scale: Math.min(1.355, 1.877 / (template?.height ?? 1.8)),
    });
    return;
  }
  if (kind === 'weapon') showWeapon(stage, view, e, yaw);
  if (kind === 'equipment') showEquipment(stage, view, e, yaw);
}
export function showHero(stage: Stage, view: Inspect, e: Environment, camera: Director) {
  turntable(stage, e, camera);
  const yaw = PI + (view.yaw ?? 0) - 0.171;
  if (view.mode === 'inspect' && view.kind !== 'armor' && view.kind !== 'hero')
    return showExhibit(stage, view, e, camera, yaw);
  const hero = view.hero ?? { classId: 0 };
  const worn =
    view.mode === 'inspect' && view.kind === 'armor'
      ? { ...hero, appearance: { ...hero.appearance, armor: view.id } }
      : hero;
  const id = worn.classId;
  const weapon = worn.weapon ?? classes[id]?.weapons[0] ?? 0;
  // Keep the companion away from the muzzle and within the central gap at 4:3.
  const side = worn.pet
    ? weapon < WeaponId.Bow || weapon === WeaponId.Crossbow || weapon === WeaponId.GrenadeLauncher
      ? -1
      : 1
    : 0;
  const compact = clamp((1.786 - camera.width / camera.height) / 0.44);
  const close = camera.showcase.portrait;
  const entry = camera.showcase.entrance;
  const gesture = camera.showcase.gesture(id, e.time, side, 1, mix(0.65, 1, compact));
  const balance =
    weapon === WeaponId.RocketLauncher
      ? -0.093 * compact
      : weapon === WeaponId.Scythe
        ? 0.065
        : weapon === WeaponId.Staff
          ? -0.014
          : -side * mix(0.081, 0.055, compact);
  const center: V = [balance * (1 - close), 0, 0];
  const pose = actor(stage, T(...center, yaw + (1 - close) * entry * mix(0.156, 0.067, compact)), worn, {
    time: e.time,
    detail: e.low && close < 0.6 ? 0 : 2,
    gesture,
    celebrate: view.mode === 'hero' && view.celebrate && close < 0.5,
  });
  if (view.mode === 'hero') camera.followFace(pose.head, e.still ? 1 : e.dt);
  if (close > 0) {
    const h = pose.head[1];
    stage.light([0.593, h + 0.099, -0.988], 0xffe6d9, 2.184, 0.479 * close);
    stage.light([-0.36, h + 0.561, 0.402], 0xb0bbff, 1.547, 0.717 * close);
  }
  if (close < 0.995) {
    enchantment(stage, camera, worn, center, e.time, e.low, true, 0, yaw, e.still);
    if (worn.pet)
      drawPet(
        stage,
        camera,
        e,
        [side * mix(0.616, 0.469, compact), 0.019, -0.186],
        yaw + side * 0.39,
        worn.pet,
        {
          scale: mix(0.59, 0.403, compact),
          hover: 0.446,
          attention: side * gesture.answer,
        },
      );
  }
}

// Bind-space centers (Y, Z) and scale. The displayed object rotates around
// this point rather than sweeping its muzzle through adjacent panels.
const weaponFrames: Record<number, [number, number, number]> = {
  2: [0.105, 0.385, 1.13],
  5: [0, 0.045, 1.071],
  6: [0.105, 0.29, 1.18],
  7: [0.207, 0, 0.875],
  8: [0.15, 0, 1.58],
  9: [0.54, 0, 1.19],
  10: [0.15, 0, 1.657],
  11: [0.15, 0.265, 0.925],
  12: [0.276, 0, 1.26],
  13: [0.378, 0, 1.26],
  14: [0.105, 0.151, 1.26],
};
const weaponAngles: Record<number, number> = {
  [WeaponId.Shotgun]: 1.073,
  [WeaponId.Minigun]: 0.982,
  [WeaponId.RocketLauncher]: 1.241,
  [WeaponId.Bow]: PI / 2,
  [WeaponId.Crossbow]: PI / 2,
  [WeaponId.Scythe]: 1.121,
  [WeaponId.Hammer]: 1.275,
  [WeaponId.GrenadeLauncher]: 1.193,
};
function exhibitWeapon(id: number, yaw: number, hand = 1) {
  const horizontal = id < WeaponId.Staff || id === WeaponId.GrenadeLauncher;
  const [y, z, size] = weaponFrames[id] ?? [0.105, 0.241, 1.26];
  // Angle the receivers toward the viewer so paired bores and the open
  // cylinder read clearly. Present the broad faces of the polearms.
  const turn = weaponAngles[id] ?? (horizontal ? 1.372 : 0);
  const roll = id === WeaponId.Crossbow ? -1.237 : horizontal ? 0 : -0.372 * hand;
  const offset = id === WeaponId.DualDaggers ? 0.154 * hand : id === WeaponId.SwordAndShield ? 0.283 : 0;
  const root = T(0, 1.18, 0, yaw);
  const local = T(
    offset,
    0,
    id === WeaponId.DualDaggers ? 0.116 * hand : 0,
    turn,
    horizontal ? -0.246 : 0,
    roll,
    size,
  );
  return multiply(root, multiply(local, T(0, -y, -z)));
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
  const lead = lens.showcase.gesture(0, e.time, 1, 0);
  for (const [id, x, z, yaw] of lineup) {
    contact(stage, [x, 0.007, z], 0.581, 0.843, 0.338);
    actor(
      stage,
      T(x, 0.001, z, PI + yaw),
      { classId: id },
      {
        time: e.time + 0.683 * id,
        detail: e.low ? 0 : 1,
        gesture: id === 0 ? lead : lens.showcase.gesture(id, e.time + 0.683 * id, 0, 0),
      },
    );
  }
  drawPet(
    stage,
    lens,
    e,
    [0.593, 0.011, -0.659],
    PI + 0.294,
    { kind: 2, stage: 1 },
    { scale: 0.773, phase: 0.679, attention: lead.answer },
  );
}
