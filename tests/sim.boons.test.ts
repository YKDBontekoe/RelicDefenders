import assert from 'node:assert/strict';
import test from 'node:test';
import { BoonId, boonRules, boons, BossId, defenses, DefenseId, maps, ModeId } from '../packages/content';
import { HZ, initPhysics, Mission, type HeroBuild } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { hit, originAttack } from '../packages/sim/damage';
import { useControl } from '../packages/sim/encounters';
import { hurt } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { prepare, resolveWave } from '../packages/sim/waves';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

function rift(overrides: Parameters<typeof config>[0] = {}, deck: HeroBuild[] = [basicHero()]) {
  const game = new Mission(config({ mode: ModeId.EndlessRift, ...overrides }));
  game.join('ash', 'Ash', deck);
  const a = (game as unknown as { a: Arena }).a;
  return { game, a, m: a.members.get('ash')!, send: commands(game) };
}
/** Close the current wave as if its last enemy had just fallen. */
function clear(a: Arena) {
  a.world.phase = 'combat';
  a.queue.length = 0;
  a.world.toSpawn = 0;
  resolveWave(a);
}
function reach(a: Arena, wave: number) {
  while (a.world.wave < wave) clear(a);
}
/** Put one specific boon on offer, then take it through the public command. */
function take(setup: ReturnType<typeof rift>, boon: number) {
  setup.m.data.boonOffer = [boon];
  setup.m.boonsOwed = 1;
  assert.equal(setup.send('ash', { type: 'boon', boon }), null);
}

void test('every fifth Rift wave opens one private draft that survives a skipped wave and a reconnect', () => {
  const { game, a, send } = rift();
  try {
    game.join('oak', 'Oak', [basicHero(3)]);
    reach(a, 5);
    assert.equal(game.privateState('ash').boonOffer, undefined);
    assert.match(send('ash', { type: 'boon', boon: 0 })!, /no longer on offer/);
    clear(a);
    const mine = game.privateState('ash').boonOffer!;
    assert.equal(new Set(mine).size, 3);
    assert.equal(game.privateState('oak').boonOffer?.length, 3);
    assert.ok(!JSON.stringify(game.roomSnapshot()).includes('boonOffer'));

    a.world.phase = 'combat';
    assert.match(send('ash', { type: 'boon', boon: mine[0] })!, /between waves/);
    clear(a);
    game.disconnect('ash');
    game.reconnect('ash');
    assert.deepEqual(game.privateState('ash').boonOffer, mine);

    const missing = boons.findIndex((_, id) => !mine.includes(id));
    assert.match(send('ash', { type: 'boon', boon: missing })!, /no longer on offer/);
    const command = { type: 'boon', boon: mine[1], requestId: 'pick' } as const;
    assert.equal(game.action('ash', command), null);
    assert.equal(game.action('ash', command), null, 'A retry replays the first result');
    assert.deepEqual(game.privateState('ash').boons, [mine[1]]);
    assert.equal(game.privateState('ash').boonOffer, undefined);
    assert.equal(game.privateState('oak').boons, undefined);
  } finally {
    game.dispose();
  }
});

void test('unanswered drafts queue, never repeat a held boon and stop when the pool is empty', () => {
  // This Engineer has no trap, so Double Trigger must never appear.
  const { game, a, m, send } = rift();
  try {
    assert.ok(!m.build[0].defenses.some((t) => defenses[t.id].trap));
    reach(a, 61);
    let picks = 0;
    for (let offer; (offer = m.data.boonOffer); picks++) {
      assert.ok(offer.every((id) => !m.data.boons?.includes(id) && id !== BoonId.DoubleTrigger));
      assert.equal(send('ash', { type: 'boon', boon: offer[0] }), null);
    }
    assert.equal(picks, boons.filter((b) => !b.journey).length - 1);
    assert.equal(m.boonsOwed, 0);
    reach(a, 66);
    assert.equal(m.data.boonOffer, undefined);
  } finally {
    game.dispose();
  }
});

void test('other activities and late arrivals receive no retroactive draft', () => {
  const survival = rift({ mode: ModeId.Survival });
  const late = rift();
  try {
    reach(survival.a, 11);
    assert.equal(survival.m.data.boonOffer, undefined);
    reach(late.a, 8);
    late.game.join('oak', 'Oak', [basicHero(3)]);
    assert.equal(late.game.privateState('oak').boonOffer, undefined);
    reach(late.a, 11);
    assert.equal(late.game.privateState('oak').boonOffer?.length, 3);
  } finally {
    survival.game.dispose();
    late.game.dispose();
  }
});

void test('a stat boon reaches the whole deck, standing defenses and their upgrade quotes', () => {
  const setup = rift({}, [basicHero(2, 'one'), basicHero(3, 'two')]);
  const { game, a, m, send } = setup;
  try {
    assert.equal(send('ash', { type: 'place', x: 5, y: 0, z: 19, yaw: 0, slot: 0 }), null);
    const tower = a.structures[0];
    const quote = () => game.roomSnapshot().upgrades![tower.view.id].current.ticks;
    const before = quote();
    take(setup, BoonId.QuickWinding);
    assert.equal(tower.stats.towerSpeed, 20);
    assert.equal(quote(), Math.round(defenses[tower.view.kind].interval / 1.2));
    assert.ok(quote() < before);
    for (const hero of m.build) assert.equal(hero.stats?.towerSpeed, 20);
  } finally {
    game.dispose();
  }
});

void test('Double Trigger raises trap prices only and repeats the strike at reduced damage', () => {
  const hero = basicHero();
  hero.defenses = [DefenseId.SpikeTrench, DefenseId.BoltTurret, 0, 4].map((id) => ({ id }));
  const damage = (chosen: boolean) => {
    const setup = rift({}, [hero]);
    const { game, a, m, send } = setup;
    try {
      const [trap, turret] = m.data.costs;
      if (chosen) {
        take(setup, BoonId.DoubleTrigger);
        assert.equal(m.data.costs[0], Math.ceil(trap * (1 + boonRules.trapPrice / 100)));
        assert.equal(m.data.costs[1], turret);
      }
      assert.equal(send('ash', { type: 'place', x: 5, y: 0, z: 19, yaw: 0, slot: 0 }), null);
      a.world.phase = 'combat';
      a.queue.length = 0;
      a.streams.combat = () => 0.99;
      const foe = spawn(a, 0, 0, -1, false, { x: 5, y: 0, z: 19 });
      foe.view.hp = foe.view.maxHp = 1e6;
      foe.stunned = 1e6;
      a.structures[0].due = a.tick;
      for (let i = 0; i < boonRules.trapDelay * HZ + 3; i++) game.step();
      return 1e6 - foe.view.hp;
    } finally {
      game.dispose();
    }
  };
  const once = damage(false);
  assert.ok(once > 0);
  assert.ok(Math.abs(damage(true) / once - 1 - boonRules.trapRepeat) < 0.05);
});

void test('Live Wire discharges the nearest own defense once per second on weapon criticals', () => {
  const setup = rift();
  const { game, a, m, send } = setup;
  try {
    game.join('oak', 'Oak', [basicHero()]);
    assert.equal(send('ash', { type: 'place', x: 5, y: 0, z: 19, yaw: 0, slot: 0 }), null);
    assert.equal(send('oak', { type: 'place', x: 5, y: 0, z: 22, yaw: 0, slot: 0 }), null);
    take(setup, BoonId.LiveWire);
    a.world.phase = 'combat';
    a.streams.combat = () => 0;
    const [own, ally] = a.structures;
    Object.assign(m.view, { x: 5, y: 0, z: 16 });
    const foe = spawn(a, 0, 0, -1, false, { x: 5, y: 0, z: 10 });
    foe.view.hp = foe.view.maxHp = 1e6;
    const strike = (source: 'weapon' | 'spell') => {
      own.due = ally.due = a.tick + 50;
      hit(a, originAttack(m, source, m.build[0].weapons[0], 0, m.view), foe, 10);
      assert.equal(ally.due, a.tick + 50);
      return own.due === a.tick;
    };
    assert.equal(strike('spell'), false);
    assert.equal(strike('weapon'), true);
    assert.equal(strike('weapon'), false);
    a.world.tick += boonRules.wireCooldown * HZ;
    own.view.disabled = 30;
    assert.equal(strike('weapon'), false);
    own.view.disabled = 0;
    assert.equal(strike('weapon'), true);
  } finally {
    game.dispose();
  }
});

void test('Battle Rhythm, Second Wind and Compound Interest each work within their stated limits', () => {
  const setup = rift();
  const { game, a, m, send } = setup;
  try {
    for (const id of [BoonId.BattleRhythm, BoonId.SecondWind, BoonId.CompoundInterest]) take(setup, id);
    const hero = m.view.deck[0];
    a.world.phase = 'combat';
    hero.ammo[hero.weapon] = 0;
    hero.reload = 40;
    hero.resource = 100;
    assert.equal(send('ash', { type: 'cast', slot: 0 }), null);
    assert.equal(hero.ammo[hero.weapon], hero.capacity[hero.weapon]);
    assert.equal(hero.reload, 0);
    assert.equal(m.power, boonRules.rhythm * HZ);

    const lethal = () => {
      m.invuln = m.guard = 0;
      hurt(a, m, 1e6, { x: 0, y: 0, z: 0 });
    };
    lethal();
    assert.equal(m.view.state, 'alive');
    assert.equal(hero.hp, Math.ceil(0.55 * hero.maxHp));
    assert.equal(m.data.report.deaths, 0);
    lethal();
    assert.equal(m.view.state, 'down');

    m.view.mana = 500;
    clear(a);
    assert.equal(m.view.mana, 500 + 100 + 80);
    m.view.mana = 5000;
    clear(a);
    assert.equal(m.view.mana, 5000 + boonRules.interestCap + 80);
    a.world.phase = 'combat';
    lethal();
    assert.equal(m.view.state, 'alive', 'Second Wind returns on the next wave');
  } finally {
    game.dispose();
  }
});

void test('Rift bosses open locally, then visit every region once in a stable seeded order', () => {
  const order = (seed: number) => {
    const { game, a } = rift({ seed, map: 3 });
    try {
      const seen: number[] = [];
      for (let wave = 5; wave <= 55; wave += 5) {
        reach(a, wave);
        const queued = () => a.queue.filter((q) => q.boss >= 0).map((q) => q.boss);
        const [boss] = queued();
        assert.equal(a.world.waveBoss, boss === 3 ? undefined : boss);
        prepare(a);
        assert.deepEqual(queued(), [boss], 'Rebuilding a forecast keeps its boss');
        seen.push(boss);
        reach(a, wave + 1);
        assert.equal(a.world.waveBoss, undefined);
      }
      return seen;
    } finally {
      game.dispose();
    }
  };
  const first = order(256);
  assert.equal(first[0], 3);
  assert.equal(new Set(first.slice(0, maps.length)).size, maps.length);
  assert.equal(first[10], 3);
  assert.deepEqual(order(256), first);
  assert.notDeepEqual(order(42), first);
});

for (const [map, region] of maps.entries())
  void test('every visiting boss fights and falls at ' + region.name, () => {
    for (const boss of maps.keys()) {
      const { game, a, m } = rift({ map });
      try {
        a.world.wave = 10;
        a.world.phase = 'combat';
        a.queue.length = 0;
        const foe = spawn(a, -1, 0, boss);
        const attack = () => originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view);
        let countered = false;
        for (let tick = 0; tick < 60 * HZ && foe.view.hp > 0; tick++) {
          m.invuln = 90;
          for (const o of a.world.objectives) o.hp = o.maxHp;
          for (const e of a.foes) if (e !== foe) e.view.hp = 0;
          game.step();
          if (boss === BossId.MoltenColossus && foe.view.phase === 2 && !countered) {
            // Without a switch its cooled shell would leave only 9% damage.
            useControl(a, m, 0);
            countered = foe.exposed > 0;
          } else if (tick % (3 * HZ) === 0) hit(a, attack(), foe, foe.view.maxHp);
        }
        const label = region.boss + ' region, boss ' + maps[boss].boss;
        assert.ok(foe.view.hp <= 0, label);
        if (boss === BossId.MoltenColossus) assert.ok(countered, label);
      } finally {
        game.dispose();
      }
    }
  });
