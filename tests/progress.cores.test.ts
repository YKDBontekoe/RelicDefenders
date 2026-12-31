import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coreBonuses,
  CoreBonusId,
  coreQuality,
  coreRolls,
  defenses,
  FacilityId,
  perfectQuality,
  TwistId,
} from '../packages/content';
import { DefenseId, ModeId, RegionId } from '../packages/content/ids';
import {
  applyReward,
  buildHero,
  coreGains,
  coreVault,
  economy,
  grantCores,
  isPerfect,
  mergeCores,
  rerollCost,
  type Core,
} from '../packages/progression';
import { parseAction } from '../packages/db/validation';
import { validateStation } from '../apps/server/stations';
import { fixture, reward } from './progress.fixture';

const scorched = (id: string, grade = 5, qualities?: number[]): Core => ({
  id,
  twist: TwistId.ScorchedEarth,
  grade,
  ...(qualities && { rolls: qualities.map((quality, kind) => ({ kind, quality })) }),
});
const ids = [
  '0e6f6c5e-5b1c-4f0e-9d4d-1c8f5b0a7a01',
  '0e6f6c5e-5b1c-4f0e-9d4d-1c8f5b0a7a02',
  '0e6f6c5e-5b1c-4f0e-9d4d-1c8f5b0a7a03',
];

void test('a grant banks sealed cores and shards once, and an ordinary run leaves the save alone', () => {
  const { p, ctx } = fixture();
  applyReward(p, reward(p), ctx);
  assert.equal(p.cores, undefined);
  const prior = structuredClone(p);
  const cores = [{ twist: TwistId.Harpoon, grade: 4 }];
  applyReward(p, reward(p, { key: 'core', result: 'pickup', loot: [], cores, shattered: [3, 1] }), ctx);
  const [core] = coreGains(prior, p);
  assert.deepEqual([core.twist, core.grade, core.rolls], [TwistId.Harpoon, 4, undefined]);
  assert.equal(p.cores!.shards, economy.cores.shatter[2] + economy.cores.shatter[0]);
  const practice = reward(p, { cores });
  practice.config = { ...practice.config, map: RegionId.Headquarters, mode: ModeId.Headquarters };
  applyReward(p, practice, ctx);
  assert.equal(p.cores!.list.length, 1);
});
void test('opening rolls different bonuses inside the range of the grade, once', () => {
  for (const grade of [1, 2, 3, 4, 5]) {
    const { p, act } = fixture();
    p.cores = { list: [scorched(ids[0], grade)], fitted: {}, shards: 0 };
    act({ type: 'openCore', id: ids[0] });
    const { rolls } = p.cores.list[0];
    const [low, high] = coreQuality[grade - 1];
    assert.equal(rolls!.length, coreRolls[grade - 1]);
    assert.equal(new Set(rolls!.map((r) => r.kind)).size, rolls!.length);
    for (const { kind, quality } of rolls!)
      assert.ok(coreBonuses[kind] && quality >= low && quality <= high, 'grade ' + grade);
    assert.throws(() => act({ type: 'openCore', id: ids[0] }), /already open/);
  }
});
void test('a reroll keeps the better roll, costs shards and stops at the best of its grade', () => {
  const { p, act } = fixture();
  p.cores = { list: [scorched(ids[0], 3, [60, 25])], fitted: {}, shards: 0 };
  const [core] = p.cores.list;
  assert.throws(() => act({ type: 'rerollCore', id: core.id, roll: 1 }), /Not enough core shards/);
  p.cores.shards = 1000;
  let last = 25;
  for (let i = 0; i < 5; i++) {
    act({ type: 'rerollCore', id: core.id, roll: 1 });
    assert.ok(core.rolls![1].quality >= last);
    last = core.rolls![1].quality;
  }
  assert.equal(p.cores.shards, 1000 - 5 * rerollCost(core));
  assert.equal(core.rolls![0].quality, 60);
  core.rolls![1].quality = coreQuality[2][1];
  assert.throws(() => act({ type: 'rerollCore', id: core.id, roll: 1 }), /already at its best/);
  assert.throws(() => act({ type: 'rerollCore', id: core.id, roll: 2 }), /Open this core first/);
});
void test('only an opened core of the right defense can be equipped, and it serves every hero', () => {
  const { p, act } = fixture();
  p.cores = { list: [scorched(ids[0]), scorched(ids[1], 5, [100, 100, 50])], fitted: {}, shards: 0 };
  const fit = (id: string | null, defense: number = DefenseId.Mortar) =>
    act({ type: 'fitCore', defense, id });
  assert.throws(() => fit(ids[0]), /Open this core first/);
  assert.throws(() => fit(ids[1], DefenseId.Decoy), /another defense/);
  assert.throws(() => fit(ids[2]), /no longer have/);
  const tool = () => buildHero(p, p.heroes[0]).defenses.find((d) => d.id === DefenseId.Mortar)!;
  const plain = tool().stats!;
  fit(ids[1]);
  assert.deepEqual(tool().twist, { id: TwistId.ScorchedEarth, grade: 5, steady: 40, potent: 20 });
  assert.equal(tool().stats!.towerHealth, (plain.towerHealth ?? 0) + 13);
  assert.equal(tool().stats!.towerDamage, plain.towerDamage);
  fit(null);
  assert.deepEqual(tool().stats, plain);
  assert.equal(tool().twist, undefined);
});
void test('a perfect core is a Nova whose every bonus is close to its best', () => {
  const fine = Array(3).fill(perfectQuality);
  assert.ok(isPerfect(scorched('a', 5, fine)));
  assert.ok(!isPerfect(scorched('a', 4, fine)));
  assert.ok(!isPerfect(scorched('a', 5, [perfectQuality, perfectQuality - 1, 100])));
  assert.ok(!isPerfect(scorched('a')));
  assert.equal(CoreBonusId.Mending, coreBonuses.length - 1);
});
void test('breaking down pays shards, refuses an equipped core and changes nothing on a bad list', () => {
  const { p, act } = fixture();
  const list = [scorched(ids[0], 1, [5]), scorched(ids[1], 5, [60, 60, 60])];
  p.cores = { list, fitted: { [DefenseId.Mortar]: ids[1] }, shards: 0 };
  assert.throws(() => act({ type: 'breakCores', ids: [ids[0], ids[1]] }), /Remove this core/);
  assert.throws(() => act({ type: 'breakCores', ids: [ids[0], ids[2]] }), /no longer have/);
  assert.equal(coreVault(p).list.length, 2);
  act({ type: 'breakCores', ids: [ids[0]] });
  assert.deepEqual([p.cores.shards, p.cores.list.length], [economy.cores.scrap[0], 1]);
});
void test('a full shelf breaks its worst spare and never the equipped core', () => {
  const { p } = fixture();
  const { limit, scrap } = economy.cores;
  p.cores = {
    list: Array.from({ length: limit }, (_, i) => scorched('core-' + i, i ? 3 : 1, i ? [50, 50] : [1])),
    fitted: { [DefenseId.Mortar]: 'core-0' },
    shards: 0,
  };
  grantCores(p, [{ twist: 3, grade: 2 }], [], () => 'new');
  assert.equal(p.cores.list.length, limit);
  assert.equal(p.cores.shards, scrap[1]);
  assert.ok(p.cores.list.some((c) => c.id === 'core-0'));
  assert.ok(!p.cores.list.some((c) => c.id === 'new'));
});
void test('core work needs the Defense Workshop, equipping works anywhere, and requests are bounded', () => {
  const [id] = ids;
  for (const a of [
    { type: 'openCore', id },
    { type: 'rerollCore', id, roll: 2 },
    { type: 'breakCores', ids: [id] },
  ]) {
    assert.deepEqual(parseAction(a), a);
    for (const station of [undefined, FacilityId.Blacksmith])
      assert.throws(() => validateStation(station, 'act', a), /Defense Workshop/);
    validateStation(FacilityId.DefenseWorkshop, 'act', a);
  }
  const fit = { type: 'fitCore', defense: 0, id: null };
  assert.deepEqual(parseAction(fit), fit);
  validateStation(undefined, 'act', fit);
  for (const bad of [
    { type: 'openCore', id: 'core' },
    { type: 'rerollCore', id, roll: 3 },
    { type: 'breakCores', ids: [] },
    { type: 'breakCores', ids: [id, id] },
    { type: 'fitCore', defense: defenses.length, id },
  ])
    assert.throws(() => parseAction(bad));
});
void test('a season ends with every core and shard in Eternal, keeping its equipped choices', () => {
  const { p } = fixture();
  const season = structuredClone(p);
  mergeCores(p, season);
  assert.equal(p.cores, undefined);
  p.cores = { list: [scorched('a')], fitted: { 10: 'a' }, shards: 4 };
  season.cores = { list: [scorched('b'), scorched('c')], fitted: { 10: 'b', 12: 'c' }, shards: 6 };
  mergeCores(p, season);
  assert.deepEqual(
    p.cores.list.map((c) => c.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual([p.cores.fitted, p.cores.shards], [{ 10: 'a', 12: 'c' }, 10]);
});
void test('a named core is owned once: a second copy becomes shards and no list can break it down', () => {
  const { p, ctx, act } = fixture();
  const found = { twist: TwistId.LastStar, grade: 5 };
  applyReward(p, reward(p, { key: 'one', result: 'pickup', loot: [], cores: [found] }), ctx);
  applyReward(p, reward(p, { key: 'two', result: 'pickup', loot: [], cores: [found] }), ctx);
  assert.equal(p.cores!.list.length, 1);
  assert.equal(p.cores!.shards, economy.cores.echo);
  const [star] = p.cores!.list;
  assert.throws(() => act({ type: 'breakCores', ids: [star.id] }), /named core/);
  act({ type: 'openCore', id: star.id });
  assert.equal(star.rolls!.length, coreRolls[4]);
  act({ type: 'fitCore', defense: DefenseId.Ballista, id: star.id });
  assert.equal(p.cores!.fitted[DefenseId.Ballista], star.id);
  // A full shelf never gives it up either.
  act({ type: 'fitCore', defense: DefenseId.Ballista, id: null });
  const flood = Array.from({ length: economy.cores.limit + 5 }, () => ({ twist: TwistId.Harpoon, grade: 5 }));
  grantCores(p, flood, [], ctx.uuid);
  assert.equal(p.cores!.list.length, economy.cores.limit);
  assert.ok(p.cores!.list.includes(star));
});
void test('a season brings its named cores home without a second copy', () => {
  const { p } = fixture();
  const unique = (id: string, rolls = true): Core => ({
    ...scorched(id, 5, rolls ? [70, 70, 70] : undefined),
    twist: TwistId.LastStar,
  });
  for (const opened of [true, false]) {
    const season = structuredClone(p);
    const own = structuredClone(p);
    own.cores = { list: [unique(ids[0], opened)], fitted: {}, shards: 1 };
    season.cores = {
      list: [unique(ids[1]), scorched(ids[2])],
      fitted: { [DefenseId.Ballista]: ids[1] },
      shards: 2,
    };
    mergeCores(own, season);
    assert.deepEqual(
      own.cores.list.map((c) => c.id),
      [ids[0], ids[2]],
    );
    assert.equal(own.cores.shards, 3 + economy.cores.echo);
    // The copy that stays takes the slot, unless it still has to be opened.
    assert.equal(own.cores.fitted[DefenseId.Ballista], opened ? ids[0] : undefined);
  }
});
