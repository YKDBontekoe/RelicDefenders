import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { CompanionId, CoreBonusId, DefenseId, FormId, TwistId, novaGrade } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { active } from '../packages/sim/arena';
import { spawn } from '../packages/sim/spawn';
import { originAttack } from '../packages/sim/damage';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { fieldConfig, found, homestead, land, piece } from './frontier.fixture';

await initPhysics();
const start = { type: 'siege' as const, difficulty: 0, risks: [], confirm: true as const };

void test('a fitted castle turret damages on impact and reloads wheel progress without actor links', (t) => {
  const { world, p, id, order, action, seconds, castle } = homestead(2);
  t.after(() => world.dispose());
  action(found);
  const kind = DefenseId.BoltTurret;
  const rolls = [CoreBonusId.Sturdy, CoreBonusId.Potent, CoreBonusId.Steady].map((kind) => ({
    kind,
    quality: 100,
  }));
  p.cores = {
    list: [{ id: 'wheel', twist: TwistId.BreakerWheel, grade: novaGrade, rolls }],
    fitted: { [kind]: 'wheel' },
    shards: 0,
  };
  order({ ...piece('defense', -4, 0), defense: { hero: p.heroes[0].id, kind, surface: 'ground' } });
  seconds(110);
  const imprint = castle().parts[0].imprint!;
  assert.equal(imprint.twist?.perfect, true);
  assert.equal(imprint.twist?.potent, 20);
  delete p.cores;
  action(start);
  const s = world.sieges.owners.get(id)!;
  const tower = s.a.structures[0];
  assert.deepEqual(tower.twist, imprint.twist);
  assert.equal(tower.view.hp, castle().parts[0].maxHp);
  const target = spawn(s.a, 0, 0, -1, false, { ...tower.view, z: tower.view.z + 7 });
  target.view.hp = target.view.maxHp = 100000;
  target.stunned = 60;
  for (let n = 0; n < 10 && !tower.tally; n++) seconds(1 / 30);
  const shot = s.a.world.effects.find((f) => f.kind === 'shot' && f.tower === tower.view.id);
  assert.ok(shot && shot.end > s.a.tick);
  assert.equal(target.view.hp, target.view.maxHp);
  while (s.a.tick < shot.end) seconds(1 / 30);
  assert.ok(target.view.hp < target.view.maxHp);
  const m = s.a.members.get(id)!;
  const attack = originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view);
  target.chained = { foes: [target], until: s.a.tick + 10, attack };
  target.step = { x: 0.21, z: 0.04 };
  target.aimId = tower.view.id;
  s.a.addShot({
    view: {
      id: s.a.uid(),
      x: -4,
      y: 1.2,
      z: 6,
      vx: 0,
      vy: 0,
      vz: -11,
      element: 0,
      hostile: true,
      kind: 'shell',
    },
    age: 7,
    duration: 60,
    damage: 42,
    radius: 2,
    bounces: 0,
    remote: false,
  });
  tower.focus = target.view.id;
  tower.soaked = new WeakMap([[target, 4]]);
  const next = new FrontierWorld(land, fieldConfig.runId);
  t.after(() => next.dispose());
  next.field.world.tick = 1000;
  for (let i = 0; i < 10; i++) next.field.uid();
  next.load(JSON.parse(JSON.stringify(s.capture())));
  const restored = next.sieges.owners.get(id)!.a;
  const weapon = restored.structures[0];
  const foe = restored.foes.find((e) => e.serial === target.serial)!;
  assert.deepEqual(weapon.twist, imprint.twist);
  assert.equal(weapon.tally, tower.tally);
  assert.equal(weapon.spunAt! - restored.tick, tower.spunAt! - s.a.tick);
  assert.equal(weapon.due - restored.tick, tower.due - s.a.tick);
  assert.equal(weapon.focus, foe.view.id);
  assert.equal(weapon.soaked?.get(foe), 4);
  assert.notEqual(weapon.view.id, tower.view.id);
  assert.equal(foe.aimId, weapon.view.id);
  assert.equal(restored.shells.length, 1);
  assert.equal(restored.shells[0].age, 7);
  assert.equal(restored.shells[0].view.vz, -11);
  assert.equal(foe.chained, undefined);
  assert.deepEqual(foe.step, target.step);
});

void test('rangers act in both arenas, recall at transitions and keep cooldowns across recovery', (t) => {
  const { world, id, action, seconds } = homestead();
  t.after(() => world.dispose());
  action(found);
  const field = world.explorers.get(id)!.member;
  const pet = { id: CompanionId.SpiritFox, stage: 2, rare: false, accessory: 0, form: FormId.Ranger };
  field.build[0].pet = pet;
  Object.assign(active(field), { pet: pet.id, stage: pet.stage, form: pet.form });
  const send = () => world.action(id, { type: 'cast', slot: 5, requestId: randomUUID() });
  assert.equal(send(), null);
  const post = world.field.posts[0];
  for (let n = 0; n < 15; n++) seconds(1 / 30);
  assert.ok(post.due > world.tick);
  field.petCasts = 2;
  field.petReady = world.tick + 60;
  action(start);
  const s = world.sieges.owners.get(id)!;
  const m = s.a.members.get(id)!;
  assert.equal(world.field.posts.length, 0);
  assert.equal(m.view.petPost, undefined);
  assert.equal(m.petReady, field.petReady);
  assert.equal(send(), 'Recharging.');
  active(m).cooldowns[5] = 0;
  assert.equal(send(), null);
  for (let n = 0; n < 15; n++) seconds(1 / 30);
  assert.ok(s.a.posts[0].due > world.tick);
  const next = new FrontierWorld(land, fieldConfig.runId);
  t.after(() => next.dispose());
  next.load(JSON.parse(JSON.stringify(s.capture())));
  const restored = next.sieges.owners.get(id)!.a;
  const resumed = restored.members.get(id)!;
  assert.equal(resumed.view.petPost, undefined);
  assert.equal(resumed.petCasts, m.petCasts);
  assert.equal(resumed.petReady - restored.tick, m.petReady - world.tick);
  assert.equal(active(resumed).cooldowns[5], active(m).cooldowns[5]);
  world.connect(id, false);
  assert.equal(s.a.posts.length, 0);
  assert.equal(m.view.petPost, undefined);
});
