import assert from 'node:assert/strict';
import test from 'node:test';
import { abilities, classes, validateContent, weapons } from '../packages/content';
import { effects } from '../packages/progression/catalog';
import ids from './golden.ids.json' with { type: 'json' };

// Only this test file's process may change the catalogs. Derived tables, parsers and
// the skill web must see the expanded data on their first import.
assert.match(process.env.NODE_TEST_CONTEXT ?? '', /^child-/, 'Run with node --import tsx --test');
const weapon = weapons.length;
const ability = abilities.length;
const effect = effects.length;
weapons.push({ ...weapons[0], name: 'Test carbine' });
abilities.push({ ...abilities[0], name: 'Test dash' });
effects.push({ ...effects[2], name: 'Test infusion' });

const { catalogIds } = await import('./golden.ids');
const { fixture } = await import('./progress.fixture');
const { parseAction, parseSocial } = await import('../packages/db/validation');
const { layoutSkills } = await import('../apps/client/ui/skillPaths');
const { impactOf, packImpact } = await import('../packages/content/impact');
const {
  RuleError,
  previewCraft,
  rollItem,
  skillPoints,
  skillPreview,
  skillRoute,
  skillTree,
  skillWeb,
  toLoadout,
  unlocked,
  validateProgression,
} = await import('../packages/progression');

void test('catalog growth preserves the meaning of every existing saved skill and effect ID', () => {
  const expanded = catalogIds();
  for (const key of ['weapons', 'abilities', 'effects', 'skills'] as const) {
    for (const [id, identity] of ids[key].entries()) {
      assert.equal(expanded[key][id], identity, key + ' ID ' + id);
    }
  }
  validateContent();
  validateProgression();
  // The original outer ring wraps here. Growing its inner ring can silently
  // rewire the prerequisites even when each node still has the same ID.
  const { parents } = skillWeb({ classId: 2, skills: [] });
  assert.deepEqual(parents(skillTree[610]), [960, 291]); // Shield rush
  assert.deepEqual(parents(skillTree[1246]), [960, 291]); // Volatile mine
});

void test('every class can reach and display the added weapon and ordinary ability', () => {
  const added = skillTree.filter(
    (n) => n.weapon === weapon || (n.tree === 'ability' && n.subject === ability),
  );
  const spell = added.filter((n) => n.tree === 'ability');
  assert.ok(added.some((n) => n.weapon === weapon));
  assert.ok(spell[0]?.unlock);
  const original = skillTree.filter((n) => n.tree === 'ability' && n.subject === 0);
  assert.deepEqual(spell[1].stats, original[1].stats);
  assert.ok(spell[1].stats.resource);
  for (const classId of classes.keys()) {
    const { h, p } = fixture(classId);
    h.level = 100;
    const { stars } = layoutSkills(classId);
    for (const node of added) {
      const star = stars.get(node.id);
      assert.ok(star && Number.isFinite(star.x) && Number.isFinite(star.y), node.branch);
      assert.equal(star.branch.focus, node.tree === 'ability' ? 'Ability' : 'Weapon');
      const path = skillRoute(h, [], node);
      assert.ok(path.length > 1, 'New branches need a connection to the existing web');
      assert.equal(skillPreview(h, path, skillPoints(p, h)), '');
    }
  }
});

void test('a learned ordinary ability and purchased weapon survive a loadout change', () => {
  const { h, p, act } = fixture(2);
  h.level = 100;
  const root = skillTree.find((n) => n.tree === 'ability' && n.subject === ability && n.unlock);
  assert.ok(root);
  assert.ok(skillPreview(h, [root.id], skillPoints(p, h)));
  assert.equal(unlocked(h, 'ability', ability), false);
  act({ type: 'skills', hero: h.id, skills: skillRoute(h, [], root) });
  act(parseAction({ type: 'tool', kind: 'ability', id: ability, hero: h.id, slot: 0 }));
  assert.equal(unlocked(h, 'ultimate', ability), false);
  act(parseAction({ type: 'buy', kind: 'weapon', id: weapon }));
  const item = p.items.find((i) => i.weapon === weapon);
  assert.ok(item);
  act({ type: 'equip', hero: h.id, slot: 0, item: item.id });
  act({ type: 'loadout', hero: h.id, op: 'save', index: 0 });
  act({ type: 'equip', hero: h.id, slot: 0, item: null });
  act({ type: 'skills', hero: h.id, skills: [] });
  assert.ok(!h.abilities.includes(ability));
  act({ type: 'loadout', hero: h.id, op: 'apply', index: 0 });
  const [hero] = toLoadout(p);
  assert.equal(hero.weapons[0].id, weapon);
  assert.equal(hero.abilities[0].id, ability);
  const order = { type: 'order', order: { kind: 'weapon', id: weapon }, price: 25 };
  assert.deepEqual(parseSocial(order), order);
});

void test('mission admission accepts the extra ability only in an ordinary slot', async () => {
  const { initPhysics, Mission } = await import('../packages/sim');
  const { config } = await import('./sim.fixture');
  await initPhysics();
  const mission = new Mission(config(), 20800);
  try {
    const { p } = fixture();
    const deck = toLoadout(p);
    deck[0].abilities[0].id = ability;
    deck[0].weapons[0].id = weapon;
    mission.join(p.id, p.name, deck);
    deck[0].ultimate.id = ability;
    assert.throws(() => mission.join('second', 'Second', deck), /loadout/i);
  } finally {
    mission.dispose();
  }
});

void test('weapon impacts remain distinct from all four non-weapon sources', () => {
  const contact = {
    kind: 0,
    boss: -1,
    yaw: 0,
    pitch: 0,
    guard: false,
    weak: false,
    broken: false,
    interrupt: false,
    lethal: false,
  };
  for (const id of weapons.keys()) {
    const hit = impactOf({ impact: packImpact({ ...contact, source: 'weapon', weapon: id }) });
    assert.equal(hit?.source, 'weapon');
    assert.equal(hit.weapon, id);
  }
  for (const source of ['defense', 'spell', 'pet', 'environment'] as const) {
    const hit = impactOf({ impact: packImpact({ ...contact, source, weapon: -1 }) });
    assert.equal(hit?.source, source);
    assert.equal(hit.weapon, -1);
  }
});

void test('an appended ordinary effect can roll, be extracted and be imprinted', () => {
  const { ctx, p, act } = fixture();
  // Choose the last and first eligible effects on single-effect Legendary weapons.
  const source = rollItem(ctx.uuid(), () => 1 - Number.EPSILON, 0, weapon, 4, 1, 0);
  const target = rollItem(ctx.uuid(), () => 0, 0, weapon, 4, 1, 0);
  assert.deepEqual(source.effects, [effect]);
  p.items.push(source, target);
  act(parseAction({ type: 'craft', item: source.id, op: 'extract', option: 0 }));
  assert.equal(p.effects[effect], 1);
  act(parseAction({ type: 'craft', item: target.id, op: 'imprint', option: effect, replace: 0 }));
  assert.deepEqual(target.effects, [effect]);
  assert.equal(p.effects[effect], 0);
});

void test('existing bosses keep their reserved signature IDs and forge protections', () => {
  const { ctx, p } = fixture();
  // IDs 12–21 were assigned before ordinary effects could grow past the signatures.
  for (let boss = 0; boss < 10; boss++) {
    const item = rollItem(ctx.uuid(), ctx.rand, 0, 0, 4, 1, boss, boss);
    assert.equal(item.name, ids.uniques[boss]);
    assert.deepEqual(item.effects, [12 + boss]);
    p.items.push(item);
    assert.throws(
      () => previewCraft(p, { type: 'craft', op: 'extract', item: item.id, option: 0 }),
      RuleError,
    );
    assert.throws(
      () => previewCraft(p, { type: 'craft', op: 'imprint', item: item.id, option: effect }),
      RuleError,
    );
  }
});
