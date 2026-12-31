import assert from 'node:assert/strict';
import test from 'node:test';
import { routeArrows } from '../apps/client/play/tacticalMarkers';
import { ModeId, EnemyId } from '../packages/content/ids';
import { Director } from '../apps/client/render/core/camera';
import { allyStatus, lowHealth } from '../apps/client/play/ally';
import { bearing, compass } from '../apps/client/play/compass';
import { focusDrop, gearChanges, pickupPreview } from '../apps/client/play/pickups';
import { aimAngles, aimCenter, selectTarget, lockable } from '../apps/client/play/targeting';
import { previewLoot, rollItem } from '../packages/progression';
import { combatState, target } from './client.fixture';
import { dropDistance, mapItems, markerFor, toggleTrack, visibleGear } from '../apps/client/play/lootMap';
import { fixture, drop } from './progress.fixture';
import {
  LabelSpace,
  miniLayout,
  combineHit,
  targetLabel,
  attentionOrder,
  type FloatHit,
} from '../apps/client/play/labelSpace';

void test('A player standing over the core cannot hide its tactical health meter', () => {
  const space = new LabelSpace();
  for (const y of [360, 384]) {
    space.reset(1024, 656);
    space.reserve(512, y, 17, 17);
    const meter = space.objective(512, 384, 0.81, true);
    assert.ok(meter != null && Math.abs(meter - 384) <= 30);
    assert.ok(Math.abs(meter - y) > 21);
    assert.equal(space.place(512, meter, 6, 6), undefined);
  }
});

void test('Loot labels can contract to a high-tier glyph without obscuring a pickup or a hero', () => {
  const space = new LabelSpace();
  space.reset(640, 480);
  space.reserve(300, 240, 110, 211);
  space.reserve(394, 218, 30, 30);
  const full = { width: 108, height: 24 },
    mark = { width: 28, height: 24 };
  // The label's lower edge rests eight pixels below the requested height.
  assert.equal(space.loot(394, 218, 1, full, mark), undefined);
  assert.equal(space.loot(195, 220, 1, full), undefined);
  assert.deepEqual(space.loot(195, 220, 1, full, mark), { y: 216, compact: true });
  assert.deepEqual(space.loot(87, 220, 1, full, mark), { y: 216, compact: false });
  assert.deepEqual(space.loot(195, 144, 1, full, mark), { y: 140, compact: true });
  assert.equal(space.loot(216, 144, 1, full, mark), undefined);
});

void test('a Heartstone name slides over the crystal when the wave panel covers its usual place', () => {
  const space = new LabelSpace();
  const size = { width: 150, height: 34 };
  space.reset(390, 844);
  assert.equal(space.objective(195, 400, 1, false, size), 394);
  space.reset(390, 844);
  space.reserve(195, 109, 390, 218);
  const y = space.objective(195, 222, 1, false, size);
  assert.ok(y != null && y - size.height / 2 > 218 && y - 222 <= size.height * 1.1);
});

void test('tactical arrows leave switch labels and allies clear without shifting the remaining route', () => {
  for (const compact of [false, true]) {
    const space = new LabelSpace();
    space.reset(640, 480);
    const step = compact ? 58 : 86;
    const first = compact ? 25 : 38;
    const corner = first + step;
    const lane = [
      { x: 0, y: 1, z: 120 },
      { x: corner, y: 0, z: 120 },
      { x: corner, y: 0, z: 120 + 3.5 * step },
    ];
    space.reserve(corner, 120, 84, 23);
    space.reserve(corner, 120 + step * 2, 17, 17);
    const arrows: number[][] = [];
    for (let copy = 0; copy < 2; copy++)
      routeArrows(
        lane,
        (p) => ({ x: p.x, y: p.z }),
        compact,
        space,
        (x, y, yaw, down) => arrows.push([x, y, yaw, +down]),
      );
    assert.deepEqual(arrows, [
      [first, 120, Math.PI / 2, 1],
      [corner, 120 + step, Math.PI, 0],
      [corner, 120 + step * 3, Math.PI, 0],
    ]);
  }
});

void test('loot prompt agrees with server interaction order including height, switches and priority revives', () => {
  const { p } = fixture();
  const here = { x: 0, y: 0, z: 0, yaw: 0 };
  const items = [
    { x: 0, y: 4, z: 0, loot: drop(p) },
    { x: 0, y: 0, z: -2, loot: drop(p) },
    { x: 1, y: 0, z: 1, loot: drop(p) },
  ];
  assert.equal(focusDrop(here, items, 'loot'), items[1]);
  assert.equal(focusDrop(here, items, 'revive'), undefined);
  assert.equal(focusDrop(here, items, 'control'), undefined);
  assert.equal(focusDrop(here, items, undefined), undefined);
  items.push({ x: 0, y: 0, z: 5, loot: drop(p) });
  assert.equal(focusDrop(here, items, undefined), items[3]);
  assert.equal(focusDrop({ ...here, yaw: Math.PI }, items, undefined), items[1]);
});

void test('gear preview uses the active weapon, preserves the save and splits hero and tower effects', () => {
  const { p, h, ctx } = fixture();
  p.target = 0;
  let loot = drop(p);
  for (let seed = 1; seed < 100 && previewLoot(p, loot, 0).slot !== 0; seed++) loot = drop(p, { seed });
  const before = structuredClone(p);
  for (const weapon of [0, 1]) {
    const view = pickupPreview(p, { id: h.id, weapon }, { loot, x: 0, y: 0, z: 0 }, 0)!;
    assert.equal(view.slot, weapon);
    assert.deepEqual(view.gear, previewLoot(p, loot, 0));
    assert.equal(view.worn?.id, h.gear[weapon]);
  }
  assert.deepEqual(p, before);
  const oldGear = rollItem(ctx.uuid(), ctx.rand, 12, 0, 1, 1, 0);
  oldGear.affixes = [{ stat: 'health', value: 8, min: 0, max: 10, locked: false, masterwork: 0 }];
  const next = { ...oldGear, level: 3, affixes: [] };
  const changes = gearChanges(p, next, oldGear);
  assert.deepEqual(
    changes.map((r) => [r.stat, r.value, r.defense]),
    [
      ['health', -8, false],
      ['towerDamage', 1, true],
    ],
  );
  assert.deepEqual(gearChanges(p, next, next), []);
});

void test('party vitals flag low HP and distinguish revive, respawn and disconnected states', () => {
  const ally = combatState().players[1];
  const hero = ally.deck[ally.active];
  hero.maxHp = 200;
  hero.hp = 61;
  assert.equal(lowHealth(hero), false);
  hero.hp = 60;
  assert.equal(lowHealth(hero), true);
  assert.equal(allyStatus(ally), '');
  ally.state = 'down';
  ally.timer = 91;
  assert.equal(allyStatus(ally), 'Revive · 4s');
  ally.connected = false;
  assert.equal(allyStatus(ally), 'Away');
  ally.connected = true;
  ally.state = 'dead';
  assert.equal(allyStatus(ally), 'Respawn · 4s');
  ally.timer = -1;
  assert.equal(allyStatus(ally), 'Spectating');
  ally.state = 'extracted';
  assert.equal(allyStatus(ally), 'Extracted');
});

void test('offscreen bearings rotate with the camera, clear UI and prioritize a breached Heartstone', () => {
  const s = combatState(),
    [p, ally] = s.players;
  Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0 });
  Object.assign(ally, { x: 8, z: 0, state: 'down', timer: 119 });
  Object.assign(s.objectives[0], { x: 0, z: -20, hit: 4 });
  const left = bearing({ ...p, yaw: Math.PI / 2 }, { x: 0, z: 20 }, 1280, 720);
  assert.ok(left.x < 0 && Math.abs(left.y) < 0.01);
  const cues = compass(s, p, 1280, 720, 1, () => false);
  assert.equal(cues.length, 2);
  assert.ok(cues[0].y > 0 && cues[0].label === 'Defend');
  assert.ok(cues[1].x > 0 && cues[1].label.includes('4s'));
  s.enemies = [
    target({ z: -5, tell: 7, elite: true }),
    target({ x: -5, z: 0, tell: 2, elite: true, hidden: true }),
  ];
  assert.deepEqual(
    compass(s, p, 1280, 720, 1, () => false),
    cues,
  );
  assert.deepEqual(
    compass(s, p, 1280, 720, 1, () => true),
    [],
  );
});

void test('target lock respects rifle reach, hidden and covered enemies, melee assist, and downed aim', () => {
  const p = combatState().players[0],
    camera = { yaw: 0, pitch: 0 };
  Object.assign(p, { x: 0, y: 0, z: 0 });
  const visible = target({ z: 35 }),
    occluded = target({ z: 12 }),
    hidden = target({ z: 6, hidden: true });
  const clear = (_: unknown, to: { z: number }) => to.z !== 12;
  assert.equal(selectTarget([target({ z: 51 }), visible, occluded, hidden], p, camera, clear), visible);
  assert.equal(lockable(visible, p, clear), true);
  assert.equal(lockable(occluded, p, clear), false);
  assert.equal(lockable(target({ z: 51 }), p, clear), false);
  p.deck[p.active].weapons[0] = 9;
  assert.equal(selectTarget([visible, target({ z: -4 })], p, camera, clear, true), undefined);
  assert.ok(aimAngles({ ...p, state: 'down' }, visible).pitch > aimAngles(p, visible).pitch);
});

void test('both shoulders point the center reticle at the rendered lock, including ultrawide', () => {
  const s = combatState(),
    p = s.players[0];
  const foe = target({ x: p.x + 4, y: p.y + 2, z: p.z + 9 });
  s.enemies = [foe];
  const dest = aimCenter(foe),
    director = new Director();
  for (const w of [1280, 2560])
    for (const shoulder of [-1, 1] as const) {
      director.update(
        { mode: 'mission', snapshot: s, me: p.id, focusEnemy: foe.id, shoulder, ...aimAngles(p, foe) },
        w,
        720,
        1 / 60,
      );
      const aim = director.project(dest.x, dest.y, dest.z);
      assert.ok(aim.visible && Math.abs(aim.x - w / 2) < 0.01 && Math.abs(aim.y - 360) < 0.01);
      assert.equal(director.lineOfSight({ x: p.x, y: 3, z: p.z }, { x: p.x, y: -1, z: p.z }), false);
    }
});

void test('unclaimed loot markers belong to one player and clear when the item disappears', () => {
  const { p } = fixture();
  const s = combatState(),
    hero = s.players[0];
  Object.assign(hero, { x: 0, y: 0, z: 0, yaw: 0 });
  const lower = { x: 4, y: 0, z: 0, loot: drop(p) };
  const upper = { x: 4, y: 3, z: 0, loot: drop(p, { id: 'higher', seed: 123 }) };
  const floor = [lower, upper];
  assert.equal(dropDistance(hero, upper), '5 m · Above');
  assert.equal(dropDistance(upper, lower), '3 m · Below');
  assert.equal(dropDistance(lower, hero), '4 m');
  const options = mapItems(p, floor, s.config.difficulty);
  assert.ok(options[0].gear.tier >= options[1].gear.tier);
  assert.deepEqual(options.map((row) => row.gear.id).sort(), floor.map((v) => v.loot.id).sort());
  toggleTrack(upper.loot.id);
  const marker = markerFor(floor);
  assert.equal(marker, upper);
  const cues = compass(s, hero, 1280, 720, 1, () => false, marker);
  assert.ok(cues.some((c) => c.kind === 'loot' && c.x > 0 && c.label.includes('5 m')));
  assert.equal(markerFor([lower]), undefined);
  assert.ok(!compass(s, hero, 1280, 720, 1, () => true, marker).some((c) => c.kind === 'loot'));
  toggleTrack(upper.loot.id);
  assert.equal(markerFor(floor), undefined);
});

void test('stacked arrivals display one model per floor while every item remains selectable', () => {
  const { p } = fixture();
  const stack = Array.from({ length: 1024 }, (_, i) => ({
    x: 1,
    y: 0,
    z: 3,
    loot: drop(p, { id: 'item-' + i, seed: 95607 * (i + 1) }),
  }));
  const items = mapItems(p, stack, 0);
  const rare = items[0].drop;
  const ordinary = items.at(-1)!.drop;
  assert.ok(items[0].gear.tier > items.at(-1)!.gear.tier);
  const upper = { ...rare, y: 3, loot: { ...rare.loot, id: 'on the bridge' } };
  const floor = [...stack, upper];
  const initial = visibleGear(p, floor, 0);
  assert.equal(initial.length, 2);
  assert.equal(initial.find((d) => d.y === 0)?.loot, rare.loot);
  toggleTrack(ordinary.loot.id);
  try {
    assert.equal(markerFor(visibleGear(p, floor, 0))?.loot, ordinary.loot);
    const chosen = visibleGear(p, floor, 0, rare.loot.id);
    assert.equal(chosen.length, 2);
    assert.equal(chosen.find((d) => d.targeted)?.loot, rare.loot);
    assert.equal(visibleGear(p, floor, 0, rare.loot.id), chosen);
    assert.equal(mapItems(p, floor, 0).length, 1025);
  } finally {
    toggleTrack(ordinary.loot.id);
  }
});

void test('combat labels avoid the reticle, HUD, other labels and both minimap positions', () => {
  const space = new LabelSpace();
  for (const width of [1280, 2560])
    for (const left of [true, false]) {
      const { cx, cy, radius } = miniLayout(width, 720, 1, 1, left, 1600);
      assert.equal(cx < width / 2, left);
      assert.ok(cx + radius < width / 2 + 800 && cx - radius > width / 2 - 800);
      space.reset(width, 720);
      space.reserve(cx, cy, radius * 2 + 16, radius * 2 + 16);
      space.reserve(width / 2, 360, 36, 33);
      space.reserve(width / 2, 60, 540, 120);
      assert.equal(space.place(cx, cy, 70, 18, 30), undefined);
      assert.equal(space.place(width / 2, 360, 30, 18), undefined);
      assert.equal(space.place(width / 2, 99, 48, 10, 200), undefined);
      assert.equal(space.place(width / 2, 241, 80, 14), 241);
      assert.equal(space.place(width / 2 + 5, 241, 80, 14, 20), 224);
      assert.equal(space.place(width / 2 + 5, 241, 80, 14, 20), undefined);
      assert.equal(space.place(width - 2, 241, 10, 10), undefined);
    }
});

void test('distant patrols leave the open horizon clear unless locked or warning', () => {
  const enemy = target({ id: 42 });
  assert.equal(targetLabel(enemy, false, true, 27, true), false);
  assert.equal(targetLabel(enemy, false, true, 26, true), true);
  assert.equal(targetLabel(enemy, false, true, 70, false), true);
  assert.equal(targetLabel(enemy, true, true, 70, true), true);
  assert.equal(targetLabel({ ...enemy, tell: 2 }, false, false, 70, true), true);
  assert.equal(targetLabel({ ...enemy, boss: 0 }, false, false, 54, true), true);
});

void test('locks and attack warnings take precedence over bosses, elites and normal enemies', () => {
  const roster = [
    target({ id: 5 }),
    target({ id: 4, elite: true }),
    target({ id: 3, boss: 1 }),
    target({ id: 2, tell: 3 }),
    target({ id: 1 }),
  ];
  const order = (v: (typeof roster)[number]) =>
    attentionOrder(v, 1, v.id === 1 ? 9500 : 0, v.id === 1 ? 300 : 0);
  assert.deepEqual(
    roster.sort((a, b) => order(a) - order(b)).map((v) => v.id),
    [1, 2, 3, 4, 5],
  );
});

void test('hit feedback combines matching volleys while keeping critical and elemental damage separate', () => {
  const hits: FloatHit[] = [];
  const hit = { x: 400, y: 400, color: 'a', crit: false, age: 0.2, amount: 80 };
  for (const change of [
    {},
    { x: 410, y: 405, amount: 60 },
    { crit: true },
    { color: 'b' },
    { age: 0.65 },
    { x: 470 },
  ])
    combineHit(hits, { ...hit, ...change }, 1);
  assert.deepEqual(
    hits.map((v) => v.amount),
    [140, 80, 80, 80, 80],
  );
  for (let n = 0; n < 40; n++) combineHit(hits, { ...hit, x: n * 100 }, 1);
  assert.equal(hits.length, 16);
});

void test('the gate and bridge hide a courtyard health bar until the actual target comes into view', () => {
  const snapshot = combatState(),
    actor = snapshot.players[0];
  const camera = new Director();
  const foe = target({ x: 0, y: 3, z: -5, kind: EnemyId.TrainingDummy });
  Object.assign(actor, { x: 0, y: 3, z: -22 });
  Object.assign(snapshot.config, { mode: ModeId.Frontier, seed: 1301 });
  function refresh(door: boolean, raised: boolean) {
    const piece = { x: 0, y: 0, yaw: Math.PI, hp: 470, maxHp: 470, tier: 1 };
    snapshot.frontier = {
      land: { version: 1, seed: 1301 },
      sites: [],
      group: [],
      geometry: 1,
      assaults: [],
      now: 1,
      holdings: [
        {
          id: 'gate',
          owner: 'me',
          name: 'Gate',
          level: 3,
          hp: 4800,
          maxHp: 4800,
          geometry: Number(door) * 2 + Number(raised),
          x: 0,
          y: 3,
          z: 5,
          parts: [
            { ...piece, id: 1, z: -15, kind: 'gatehouse', open: door || undefined },
            { ...piece, id: 2, z: -21, kind: 'drawbridge', open: raised || undefined },
          ],
        },
      ],
    };
    camera.update({ mode: 'mission', snapshot, me: actor.id, yaw: 0, pitch: 0 }, 1200, 690, 1 / 60);
  }
  const visible = (e: typeof foe) => camera.lineOfSight(camera.ray().origin, aimCenter(e));
  refresh(false, false);
  assert.equal(visible(foe), false);
  assert.equal(targetLabel(foe, false, true, 19, true, visible), false);
  assert.equal(targetLabel({ ...foe, tell: 4 }, false, true, 19, true, visible), true);
  assert.equal(targetLabel(foe, true, true, 19, true, visible), true);
  assert.equal(targetLabel(foe, false, true, 19, false, visible), true);
  refresh(true, true);
  assert.equal(targetLabel(foe, false, true, 19, true, visible), false);
  refresh(true, false);
  assert.equal(visible(foe), true);
  assert.equal(targetLabel(foe, false, true, 19, true, visible), true);
  // A line through the left pier is blocked. Beyond that four-metre half-width
  // the ray is clear because this fixture has no outer curtain wall.
  assert.equal(targetLabel({ ...foe, x: -4.25 }, false, true, 19, true, visible), false);
  assert.equal(targetLabel({ ...foe, x: -8 }, false, true, 19, true, visible), true);
});
