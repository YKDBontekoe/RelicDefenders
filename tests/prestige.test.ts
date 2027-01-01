import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attributeCap,
  attributeChoices,
  AttributeId,
  attributes,
  buildHero,
  inspection,
  wisdomXp,
  xpRequired,
  applyReward,
  type Hero,
} from '../packages/progression';
import { parseAction } from '../packages/db/validation';
import { initPhysics, Mission } from '../packages/sim';
import { ascents } from '../apps/client/play/ascents';
import { crest, crestCount, numeral } from '../apps/client/play/crests';
import { fixture, reward } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const veteran = (h: Hero, prestige: number, picks?: number[]) =>
  Object.assign(h, { level: 100, xp: 0, prestige, ...(picks && { attributes: picks }) });

void test('a prestige keeps one chosen attribute for good', () => {
  const { p, act, h } = fixture();
  assert.throws(
    () => act({ type: 'prestige', hero: h.id, confirm: true, attribute: AttributeId.Strength }),
    /level 100/,
  );
  h.level = 100;
  const plain = buildHero(p, h).stats!;
  act({ type: 'prestige', hero: h.id, confirm: true, attribute: AttributeId.Strength });
  assert.deepEqual([h.level, h.prestige, h.attributes], [1, 1, [AttributeId.Strength]]);
  const build = buildHero(p, h);
  assert.equal(build.prestige, 1);
  assert.equal(build.stats!.damage! - plain.damage!, attributes[AttributeId.Strength].stats.damage);
  // Resetting skills or leveling up again never touches it.
  act({ type: 'skills', hero: h.id, skills: [] });
  assert.deepEqual(h.attributes, [AttributeId.Strength]);
  assert.throws(() => act({ type: 'attribute', hero: h.id, attribute: 1 }), /Prestige to choose/);
});

void test('a hero from before attributes can claim one for every rank', () => {
  const { act, h } = fixture();
  h.prestige = 3;
  assert.equal(attributeChoices(h), 3);
  for (const attribute of [1, 1, 7]) act({ type: 'attribute', hero: h.id, attribute });
  assert.equal(attributeChoices(h), 0);
  assert.throws(() => act({ type: 'attribute', hero: h.id, attribute: 0 }), /Prestige to choose/);
  // A prestige without a choice leaves it open.
  h.level = 100;
  act({ type: 'prestige', hero: h.id, confirm: true });
  assert.equal(attributeChoices(h), 1);
});

void test('attributes stop at their highest rank and never block a later prestige', () => {
  const { p, act, h } = fixture();
  veteran(h, 3, [0, 0, 0]);
  assert.throws(() => act({ type: 'prestige', hero: h.id, confirm: true, attribute: 0 }), /highest rank/);
  const all = attributes.flatMap((_, id) => Array<number>(attributeCap).fill(id));
  veteran(h, all.length, all);
  const before = buildHero(p, h).stats;
  act({ type: 'prestige', hero: h.id, confirm: true });
  assert.equal(h.prestige, all.length + 1);
  assert.equal(attributeChoices(h), 0);
  assert.deepEqual(buildHero(p, h).stats, before);
});

void test('requests can only name a real attribute', () => {
  const { h } = fixture();
  const prestige = { type: 'prestige', hero: h.id, confirm: true };
  assert.deepEqual(parseAction(prestige), prestige);
  assert.deepEqual(parseAction({ ...prestige, attribute: 7 }), { ...prestige, attribute: 7 });
  for (const attribute of [-1, 1.5, attributes.length, '1', null])
    for (const type of ['prestige', 'attribute'])
      assert.throws(() => parseAction({ ...prestige, type, attribute }));
});

void test('Wisdom speeds up leveling without adding account mastery', () => {
  const { p, h, ctx } = fixture();
  h.attributes = [AttributeId.Wisdom, AttributeId.Wisdom];
  h.prestige = 2;
  h.level = 50;
  applyReward(p, reward(p, { xp: 200 }), ctx);
  assert.equal(h.xp, 200 * (1 + (2 * wisdomXp) / 100));
  assert.ok(h.xp < xpRequired(50));
  veteran(h, 2);
  applyReward(p, reward(p, { key: 'second', xp: 200, loot: [] }), ctx);
  assert.equal(p.masteryXp, 200);
});

void test('the party sees the rank, and nobody else sees which attributes were chosen', () => {
  const { p, h } = fixture();
  veteran(h, 4, [0, 1, 2]);
  const view = inspection(p);
  assert.equal(view.deck[0].prestige, 4);
  assert.equal('attributes' in view.deck[0], false);
  const mission = new Mission(config());
  try {
    mission.join('a', 'Ann', [{ ...basicHero(), prestige: 4 }]);
    mission.join('b', 'Bo', [basicHero()]);
    const [ann, bo] = mission.snapshot().players;
    assert.equal(ann.deck[0].prestige, 4);
    assert.equal('prestige' in bo.deck[0], false);
  } finally {
    mission.dispose();
  }
});

void test('a new rank is announced once, and arrivals or deck changes are not', () => {
  const mission = new Mission(config({ mode: 7, map: 10 }));
  try {
    mission.join('a', 'Ann', [{ ...basicHero(), prestige: 1 }]);
    const before = structuredClone(mission.snapshot());
    mission.updateDeck('a', [{ ...basicHero(), prestige: 2 }]);
    const after = structuredClone(mission.snapshot());
    assert.deepEqual(
      ascents(before, after).map(({ name, rank }) => [name, rank]),
      [['Ann', 2]],
    );
    assert.deepEqual(ascents(after, structuredClone(after)), []);
    assert.deepEqual(ascents(undefined, after), []);
    mission.updateDeck('a', [{ ...basicHero(), id: 'other', prestige: 9 }]);
    assert.deepEqual(ascents(after, structuredClone(mission.snapshot())), []);
    mission.join('b', 'Bo', [{ ...basicHero(), prestige: 5 }]);
    assert.deepEqual(ascents(after, structuredClone(mission.snapshot())), []);
  } finally {
    mission.dispose();
  }
});

void test('every rank has a crest, also far beyond the last design', () => {
  assert.equal(new Set(Array.from({ length: crestCount }, (_, i) => crest(i + 1).name)).size, crestCount);
  assert.equal(crest(60), crest(crestCount));
  assert.deepEqual([1, 4, 9, 14, 39, 40].map(numeral), ['I', 'IV', 'IX', 'XIV', 'XXXIX', '40']);
});
