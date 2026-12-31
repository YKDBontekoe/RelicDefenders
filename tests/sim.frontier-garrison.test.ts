import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initPhysics, HZ } from '../packages/sim';
import { active } from '../packages/sim/arena';
import { finishSiege } from '../packages/sim/frontier/stakes';
import { estateAccount } from '../packages/progression/estate';
import { waveGold, siegeRules } from '../packages/content/frontier/siege';
import { invested } from '../packages/content/frontier/economy';
import { fixture } from './progress.fixture';
import { keepBattle } from './frontier.fort';

await initPhysics();

void test('the furnished keep survives ten complete waves including two bosses and can cash out with damage', (t) => {
  const { world, battle: s, me, settings } = keepBattle();
  t.after(() => world.dispose());
  const { p } = fixture();
  p.id = me;
  const owner = estateAccount(p);
  const revision = () => world.estates.get(me)!.estate.revision;
  const ten = siegeRules.majorEvery;
  const atRisk = invested(s.c);
  assert.equal(s.b.startingInvestment, atRisk);
  let gold = 0;
  const plan = world.estates.get(me)!.estate.beforeSiege!;
  assert.equal(new Set(plan.pieces.map((q) => q.defense?.hero).filter(Boolean)).size, 4);
  assert.equal(plan.pieces.filter((q) => q.defense).length, 20);
  for (let wave = 1; wave <= ten; wave++) {
    if (wave > 1) {
      const command = {
        request: randomUUID(),
        revision: revision(),
        action: { type: 'advance' as const, wave: wave - 1 },
      };
      const next = world.change(settings.runId, me, command, owner, world.now).save;
      next.estate.revision++;
      world.load(next);
    }
    assert.equal(s.b.wave, wave);
    assert.equal(s.b.combat, true);
    const started = world.tick;
    let chief = false;
    while (s.b.combat && !s.lost && world.tick - started < 180 * HZ) {
      world.step(world.now + 1000 / HZ);
      if (!chief && s.a.foes.some((e) => e.view.boss >= 0)) {
        const leader = world.frame(me, settings).frontier!.assaults[0].leader;
        assert.equal(leader?.boss, s.b.scouting.boss);
        chief = true;
      }
    }
    assert.ok(!s.lost, 'lost wave ' + wave);
    assert.equal(s.b.combat, false, 'unfinished wave ' + wave);
    assert.equal(chief, wave % siegeRules.restoreEvery === 0);
    assert.equal(s.b.spawned, s.b.count);
    assert.equal(s.a.foes.length, 0);
    assert.equal(s.b.remaining, siegeRules.interval * HZ);
    gold += waveGold(wave, 1);
    assert.equal(world.privateState(me).frontier!.spoils?.gold, gold);
  }
  const result = world.sieges.secure(settings.runId, me, revision(), ten, world.now);
  assert.equal(result.grants[0].reward.gold, gold);
  assert.equal(result.record.bosses, 2);
  assert.ok(result.record.defeated >= 300);
  assert.ok(result.record.destroyed > 0);
  assert.ok(result.record.destroyedValue! > 0);
  assert.equal(result.record.destroyedValue, atRisk - invested(result.save.estate.castle!));
  assert.ok(result.save.estate.castle!.hp < result.save.estate.castle!.maxHp);
  assert.ok(result.save.estate.castle!.discount);
  assert.equal(result.save.estate.beforeSiege!.pieces.length, plan.pieces.length);
  assert.equal(result.save.estate.castle!.parts.length + result.record.destroyed, plan.pieces.length);
});

void test('cash-out returns the selected hero, weapon and matching private tools to the field', (t) => {
  const { world, battle: s, me, settings } = keepBattle();
  t.after(() => world.dispose());
  assert.equal(world.action(me, { type: 'switch', slot: 1, requestId: randomUUID() }), null);
  assert.equal(world.action(me, { type: 'weapon', slot: 1, requestId: randomUUID() }), null);
  const selected = active(world.explorers.get(me)!.member).id;
  const before = world.privateState(me);
  for (let i = 0; i < 180 * HZ && s.b.combat; i++) world.step(world.now + 1000 / HZ);
  assert.ok(!s.b.combat && !s.lost);
  const { save } = world.sieges.secure(
    settings.runId,
    me,
    world.estates.get(me)!.estate.revision,
    1,
    world.now,
  );
  save.estate.revision++;
  world.load(save);
  const current = world.explorers.get(me)!;
  assert.equal(current.arena, world.field);
  assert.equal(active(current.member).id, selected);
  assert.equal(active(current.member).weapon, 1);
  const after = world.privateState(me, before);
  assert.deepEqual(after.costs, before.costs);
  assert.deepEqual(after.placement, before.placement);
  assert.deepEqual(after.weaponReload, before.weaponReload);
});

void test('after defeat an edited deck restores surviving hero IDs with current gear or picks the first available hero', (t) => {
  for (const remove of [false, true]) {
    const { world, battle: s, me, settings } = keepBattle();
    t.after(() => world.dispose());
    assert.equal(world.action(me, { type: 'switch', slot: 1, requestId: randomUUID() }), null);
    assert.equal(world.action(me, { type: 'weapon', slot: 1, requestId: randomUUID() }), null);
    const original = world.explorers.get(me)!;
    const selected = active(original.member).id;
    const deck = structuredClone(original.deck)
      .reverse()
      .filter((q) => !remove || q.id !== selected);
    const next = remove ? deck[0] : deck.find((q) => q.id === selected)!;
    next.weapons[1].stats = { reload: 13 };
    world.leave(settings.runId, me);
    world.join(settings.runId, me, 'Hazel', deck, []);
    const defender = world.explorers.get(me)!;
    assert.equal(active(defender.member).id, selected, 'the battle keeps its frozen deck');
    assert.notEqual(world.privateState(me).weaponReload?.[1], 13);
    s.c.hp = 0;
    const { save } = finishSiege(settings.seed, s.capture(), world.now, true);
    save.estate.revision++;
    world.load(save);
    const field = world.explorers.get(me)!;
    assert.equal(field.arena, world.field);
    assert.equal(active(field.member).id, next.id);
    assert.equal(active(field.member).weapon, remove ? 0 : 1);
    assert.equal(world.privateState(me).weaponReload?.[1], 13);
  }
});
