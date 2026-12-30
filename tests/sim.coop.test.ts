import assert from 'node:assert/strict';
import test from 'node:test';
import { improveCost, initPhysics, Mission, repairCost, sellValue } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

function party() {
  const game = new Mission(config());
  game.join('builder', 'Holly', [basicHero()]);
  game.join('ally', 'Nora', [basicHero(3)]);
  const arena = (game as unknown as { a: Arena }).a;
  const send = commands(game);
  assert.equal(send('builder', { type: 'place', x: 5, y: 0, z: 19, yaw: 0, slot: 0 }), null);
  const structure = arena.structures[0];
  const [builder, ally] = arena.world.players;
  return { game, send, builder, ally, structure, tower: structure.view, id: structure.view.id };
}

void test('allies can repair and manage a tower while the builder is away, preserving its stats and credit', () => {
  const { game, send, builder, ally, structure, tower, id } = party();
  try {
    const hero = tower.hero,
      owner = structure.owner;
    const before = builder.mana;
    const initial = ally.mana;
    game.disconnect('builder');
    tower.damage = 52;
    tower.kills = 2;
    tower.hp = Math.floor(tower.hp / 2);
    const cost = repairCost(tower, ally);
    assert.ok(cost > 0);
    const repair = { type: 'repair', id, requestId: 'repair-once' } as const;
    assert.equal(game.action('ally', repair), null);
    assert.equal(game.action('ally', repair), null);
    assert.match(send('ally', { type: 'repair', id })!, /full health/);
    assert.equal(ally.mana, initial - cost);
    assert.equal(tower.hp, tower.maxHp);
    assert.equal(send('ally', { type: 'target', id, priority: 2 }), null);
    assert.equal(send('ally', { type: 'move', id, x: 5.5, y: 0, z: 19, yaw: 1 }), null);
    assert.equal(tower.priority, 2);
    assert.equal(tower.x, 5.5);
    assert.equal(tower.yaw, 1);
    assert.equal(tower.damage, 52);
    assert.equal(tower.kills, 2);
    assert.equal(tower.owner, 'builder');
    assert.equal(tower.hero, hero);
    assert.equal(structure.owner, owner);
    assert.equal(builder.mana, before);
    assert.match(send('ally', { type: 'sell', id })!, /builder/);
    assert.match(send('stranger', { type: 'target', id, priority: 3 })!, /Reconnect/);
    assert.match(send('builder', { type: 'sell', id })!, /Reconnect/);
    game.leave('builder');
    assert.equal(game.snapshot().towers[0].ownerName, 'Holly');
    assert.equal(send('ally', { type: 'target', id, priority: 3 }), null);
    assert.match(send('ally', { type: 'sell', id })!, /builder/);
  } finally {
    game.dispose();
  }
});

void test('a contested upgrade charges only its successful payer once and never exceeds tier five', () => {
  const { game, send, builder, ally, tower, id } = party();
  try {
    const before = builder.mana,
      spent = tower.spent;
    ally.mana = improveCost(tower) - 1;
    assert.match(send('ally', { type: 'upgrade', id, tier: 1 })!, /mana/);
    assert.equal(ally.mana, improveCost(tower) - 1);
    const initial = (ally.mana = 600);
    let contribution = 0;
    for (let tier = 1; tier <= 4; tier++) {
      const quote = game.roomSnapshot().upgrades![id];
      const expected = quote.choices[tier === 2 || tier === 4 ? 1 : 0];
      contribution += improveCost(tower);
      const upgrade = { type: 'upgrade', id, tier, branch: 1, requestId: 'upgrade-' + tier } as const;
      assert.equal(game.action('ally', upgrade), null);
      assert.equal(game.action('ally', upgrade), null);
      assert.match(send('builder', { type: 'upgrade', id, tier, branch: 0 })!, /tier changed/);
      assert.equal(tower.tier, tier + 1);
      assert.equal(tower.maxHp, expected.maxHp);
      assert.equal(tower.range, expected.range);
      if (tier < 4) assert.deepEqual(game.roomSnapshot().upgrades![id].current, expected);
      assert.equal(tower.spent, spent + contribution);
      assert.equal(ally.mana, initial - contribution);
      assert.equal(builder.mana, before);
    }
    assert.ok(send('ally', { type: 'upgrade', id, tier: 5 }));
    assert.equal(tower.tier, 5);
    assert.equal(tower.branch, 1);
    assert.equal(tower.evolution, 1);
    assert.equal(tower.owner, 'builder');
    assert.equal(sellValue(tower), Math.floor(0.8 * spent));
    game.disconnect('ally');
    assert.equal(send('builder', { type: 'sell', id }), null);
    game.reconnect('ally');
    assert.ok(send('builder', { type: 'sell', id }));
    assert.equal(builder.mana, before + Math.floor(0.8 * spent));
    assert.equal(ally.mana, initial - contribution + Math.floor(0.8 * contribution));
  } finally {
    game.dispose();
  }
});

void test('cooperation still respects summons, recovery, reach and movement restrictions', () => {
  const { game, send, ally, tower, id } = party();
  try {
    tower.temporary = true;
    assert.match(send('ally', { type: 'target', id, priority: 1 })!, /Summoned/);
    tower.temporary = false;
    ally.state = 'down';
    assert.match(send('ally', { type: 'target', id, priority: 1 })!, /Recover/);
    ally.state = 'alive';
    assert.equal(send('builder', { type: 'ready', wave: 1, choice: true }), null);
    assert.equal(send('ally', { type: 'ready', wave: 1, choice: true }), null);
    game.step();
    assert.match(send('ally', { type: 'target', id, priority: 1 })!, /within/);
    Object.assign(ally, { x: 6, y: 0, z: 19 });
    assert.equal(send('ally', { type: 'target', id, priority: 1 }), null);
    assert.match(send('ally', { type: 'move', id, x: -15, y: 0, z: 19, yaw: 0 })!, /within/);
  } finally {
    game.dispose();
  }
});
