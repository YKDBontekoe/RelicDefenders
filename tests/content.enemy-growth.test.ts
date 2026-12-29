import assert from 'node:assert/strict';
import test from 'node:test';
import { enemies, enemyById, EnemyId, enemyShape, maps, validateContent } from '../packages/content';
import { impactOf, maxEnemyKind, packImpact, type Impact } from '../packages/content/impact';
import ids from './golden.ids.json' with { type: 'json' };

// Only this test process sees the added row. Build the forecast and codex after registration.
assert.match(process.env.NODE_TEST_CONTEXT ?? '', /^child-/, 'Run with node --import tsx --test');
const kind = Math.max(...Object.values(EnemyId)) + 1;
const scout = { ...enemies[0], kind, name: 'Test scout', height: 1.97, speed: 3.12 };
Object.assign(EnemyId, { TestScout: kind });
Object.assign(enemies, { [enemies.length]: scout });
Object.assign(enemyById, { [kind]: scout });
maps[0].roster.fill(kind);
const { codex } = await import('../packages/progression/collection');
const { initPhysics } = await import('../packages/sim');
const { actionSchema } = await import('../packages/sim/schemas');
const { Arena } = await import('../packages/sim/arena');
const { prepare } = await import('../packages/sim/waves');
const { spawn } = await import('../packages/sim/spawn');
const { config } = await import('./sim.fixture');

void test('enemy growth keeps released bestiary keys and training targets distinct', () => {
  validateContent();
  for (const [index, name] of ids.enemies.entries()) {
    const id = index < EnemyId.TrainingDummy ? index : index + 1;
    assert.equal(enemyById[id].name, name);
  }
  assert.equal(enemyById[EnemyId.TrainingDummy], undefined);
  const discovery = codex.find((d) => d.id === 'Bestiary-' + kind);
  assert.equal(discovery?.name, scout.name);
  assert.equal(discovery?.map, 0);
  const accepts = (id: number) =>
    actionSchema.safeParse({ type: 'train', requestId: 'target', kind: id }).success;
  assert.ok(accepts(kind));
  assert.ok(accepts(EnemyId.TrainingDummy));
  assert.ok(!accepts(kind + 1));
});

void test('a forecast and spawned body use the new kind beyond the dummy', async () => {
  await initPhysics();
  const a = new Arena(config());
  try {
    prepare(a);
    const count = a.queue.filter((entry) => entry.kind === kind).length;
    assert.ok(count > 0);
    assert.equal(a.world.forecast[kind], count);
    assert.equal(a.world.forecast[EnemyId.TrainingDummy], 0);
    const foe = spawn(a, kind);
    const dummy = spawn(a, EnemyId.TrainingDummy);
    assert.equal(foe.speed, scout.speed);
    assert.equal(enemyShape(foe.view).height, scout.height);
    assert.equal(enemyShape(dummy.view).height, 1.8);
    assert.equal(dummy.view.hp, 999999);
  } finally {
    a.dispose();
  }
});

void test('extended hit families preserve every original enemy, dummy and boss code', () => {
  const hit: Impact = {
    kind: -1,
    boss: -1,
    source: 'spell',
    weapon: -1,
    yaw: 0,
    pitch: 0,
    guard: true,
    weak: true,
    broken: true,
    interrupt: true,
    lethal: true,
  };
  const base = (63 << 8) | (16 << 20) | (31 << 25);
  for (const boss of maps.keys()) {
    const impact = packImpact({ ...hit, boss });
    assert.equal(impact, base | ((21 + boss) << 15));
    assert.equal(impactOf({ impact })?.boss, boss);
    assert.equal(impactOf({ impact })?.kind, -1);
  }
  for (let id = 0; id <= maxEnemyKind; id++) {
    const original = { ...hit, kind: id };
    const impact = packImpact(original);
    if (id <= EnemyId.TrainingDummy) assert.equal(impact, base | (id << 15));
    assert.deepEqual(impactOf({ impact }), { ...original, surface: 'shield' });
  }
  assert.throws(() => packImpact({ ...hit, kind: maxEnemyKind + 1 }), RangeError);
});
