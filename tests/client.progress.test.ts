import assert from 'node:assert/strict';
import test from 'node:test';
import { levels, masteryProgress, newSteps, progressGains } from '../apps/client/ui/results/progress';
import { applyReward, masteryRequired, proficiencyXP, runeXP, xpRequired } from '../packages/progression';
import { weapons } from '../packages/content';
import { fixture, reward } from './progress.fixture';

void test('Results animate level crossings and report only trained tools and socketed runes', () => {
  const { p, h, ctx } = fixture();
  p.items[0].sockets[0] = p.runes[0].id;
  p.pets[0].xp = 100;
  const prior = structuredClone(p);
  applyReward(p, reward(p, { xp: 625, weapons: { 0: 710 }, defenses: { 8: 459 } }), ctx);

  const hero = levels(prior.heroes[0], h);
  assert.deepEqual(hero.at(0), { level: 1, xp: 0, goal: 100 });
  assert.deepEqual(hero.at(100 / 625), { level: 2, xp: 0, goal: 120 });
  assert.deepEqual(hero.at(1), { level: 5, xp: 105, goal: 180 });
  assert.equal(hero.earned, 625);

  // The receiving inventory can be reordered, with fresh runes in the same category.
  p.runes.unshift({ ...p.runes[0], id: ctx.uuid(), xp: 0, level: 1 });
  const { tools, companions, runes } = progressGains(prior, p);
  assert.deepEqual(
    tools.map(({ sheet, id, progress }) => [sheet, id, progress.earned, progress.at(1)]),
    [
      ['equipment', 0, 710, { level: 6, xp: 134, goal: 208 }],
      ['defenses', 8, 459, { level: 5, xp: 59, goal: 176 }],
    ],
  );
  assert.equal(runes.length, 1);
  assert.equal(runes[0].id, prior.runes[0].id);
  assert.equal(runes[0].progress.earned, 157);
  assert.deepEqual(runes[0].progress.at(1), { level: 2, xp: 57, goal: 120 });
  assert.deepEqual(companions[0].progress.at(1), { level: 1, xp: 25, goal: 2900 });
  assert.equal(companions[0].progress.earned, 625);
});

void test('Results track practice and announce every mastery step once', () => {
  const { p, ctx } = fixture();
  const at = (from: number, earned: number) => {
    p.practice = weapons.map((_, id) => (id === 3 ? from : 0));
    const prior = structuredClone(p);
    applyReward(p, reward(p, { practice: { 3: earned } }), ctx);
    const [move] = progressGains(prior, p).moves;
    return [newSteps(prior, p).map(({ weapon, rank }) => [weapon, rank]), move?.progress.at(1)];
  };
  assert.deepEqual(at(100, 100), [[], { level: 0, xp: 200, goal: 400 }]);
  assert.deepEqual(at(300, 100), [[[3, 1]], { level: 1, xp: 0, goal: 800 }]);
  assert.deepEqual(at(390, 900)[0], [
    [3, 1],
    [3, 2],
  ]);
  assert.deepEqual(at(9950, 100), [[[3, 5]], { level: 5, xp: 0, goal: undefined }]);
  assert.deepEqual(at(10000, 100), [[], undefined]);

  // Saves from before the moves have no practice yet.
  delete p.practice;
  const prior = structuredClone(p);
  applyReward(p, reward(p, { practice: { 0: 80 } }), ctx);
  assert.equal(p.practice![0], 80);
  assert.equal(progressGains(prior, p).moves[0].progress.earned, 80);
});

void test('A capped hero credits the remainder to mastery and capped tracks never advance past maximum', () => {
  const { p, h, ctx } = fixture();
  h.level = 99;
  h.xp = xpRequired(99) - 25;
  p.masteryXp = masteryRequired - 100;
  p.items[0].sockets[0] = p.runes[0].id;
  p.runes[0].level = 9;
  p.runes[0].xp = runeXP(9) - 4;
  p.weapons[0] = proficiencyXP(50) - 15;
  p.pets[0].xp = 3500;
  p.pets[0].stage = 1;
  const prior = structuredClone(p);
  applyReward(p, reward(p, { xp: 625 }), ctx);
  const hero = levels(prior.heroes[0], h);
  assert.equal(hero.earned, 25);
  assert.deepEqual(hero.at(1), { level: 100, xp: 0, goal: undefined });
  const mastery = masteryProgress(prior, p);
  assert.equal(mastery.earned, 600);
  assert.deepEqual(mastery.at(1), { level: 1, xp: 500, goal: masteryRequired });

  const { tools, companions, runes } = progressGains(prior, p);
  assert.equal(tools[0].progress.earned, 15);
  assert.equal(runes[0].progress.earned, 4);
  assert.equal(companions[0].progress.earned, 625);
  for (const track of [tools[0], companions[0], runes[0]]) {
    assert.equal(track.progress.at(1).goal, undefined);
  }
  assert.deepEqual(progressGains(p, p), { moves: [], tools: [], companions: [], runes: [] });
});
