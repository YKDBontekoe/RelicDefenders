import test from 'node:test';
import assert from 'node:assert/strict';
import { castle } from '../packages/content/castle';
import { facilities, FacilityId, npcs } from '../packages/content';
import { layout } from '../packages/content/layout';
import { initPhysics, Mission, actionSchema, type Input } from '../packages/sim';
import { config, basicHero, commands } from './sim.fixture';

await initPhysics();
const scene = layout(10);

void test('invalid loadouts cannot join or replace an active hero and conversation cancels a held charge', () => {
  const game = new Mission(config({ map: 10, mode: 7 }));
  try {
    const hero = basicHero(3);
    hero.weapons[0] = { id: 5 };
    assert.throws(() => game.join('p', 'Athena', [hero, hero]), /one deck slot/);
    const invalid = basicHero();
    invalid.abilities[0] = invalid.ultimate;
    assert.throws(() => game.join('p', 'Athena', [invalid]), /loadout/);
    game.join('p', 'Athena', [hero]);
    assert.throws(() => game.updateDeck('p', [{ ...hero, level: NaN }]), /loadout/);
    assert.throws(
      () => game.updateDeck('p', [{ ...hero, pet: { id: 99, stage: 0, rare: false, accessory: 0 } }]),
      /loadout/,
    );
    const send = commands(game);
    assert.equal(send('p', { type: 'visit', facility: 1 }), null);
    for (let i = 1; i <= 3; i++) {
      assert.ok(game.input('p', { seq: i, x: 0, z: 0, pitch: 0, yaw: 0, fire: i < 3, interact: i === 3 }));
      game.step();
      assert.equal(game.snapshot().players[0].deck[0].draw, i === 3 ? 0 : i);
    }
    assert.equal(game.talkingTo('p'), 1);
    assert.equal(send('p', { type: 'dismiss' }), null);
    game.step();
    assert.equal(game.snapshot().projectiles.length, 0);
  } finally {
    game.dispose();
  }
});

function headquarters() {
  const game = new Mission(config({ map: 10, mode: 7 }));
  game.join('p', 'Athena', [basicHero()]);
  game.join('q', 'Sotir', [basicHero(3)]);
  const send = commands(game);
  let seq = 0;
  const hero = () => game.snapshot().players[0];
  const frame = (patch: Partial<Input> = {}) => {
    assert.ok(game.input('p', { seq: ++seq, x: 0, z: 0, pitch: 0, yaw: hero().yaw, ...patch }));
    game.step();
  };
  return { game, send, hero, frame };
}

void test('walk from the plaza into the castle, cross both galleries to the Armory roof and return on foot', () => {
  const { game, hero, frame } = headquarters();
  // Drive the real mission exclusively through walking input. No spawn
  // overrides, jumps or fast travel, including on the descending grades.
  const walk = (axis: 'x' | 'z', target: number, level = 0) => {
    const sign = Math.sign(target - hero()[axis]);
    for (let i = 0; i < 320 && (target - hero()[axis]) * sign > 0.09; i++) {
      frame({ [axis]: sign, yaw: 0 });
      assert.ok(hero().grounded);
    }
    const p = hero();
    assert.ok(
      Math.abs(p[axis] - target) < 0.3,
      `Blocked at ${p.x},${p.y},${p.z} heading to ${axis}=${target}`,
    );
    assert.ok(Math.abs(p.y - level) < 0.01);
  };
  try {
    walk('z', 45);
    assert.equal(game.privateState('p').prompt, '');
    walk('z', 48, 0.516);
    assert.equal(game.privateState('p').prompt, 'Plan an indoor siege');
    assert.equal(game.privateState('q').prompt, '');
    frame({ interact: true });
    assert.equal(game.talkingTo('p'), undefined);
    assert.equal(game.snapshot().phase, 'fortress');
    walk('z', scene.spawn.z);
    walk('z', 44);
    assert.equal(game.privateState('p').prompt, '');
    for (const side of [-1, 1]) {
      const x = side * (castle.halfWidth - castle.stairWidth / 2);
      walk('x', side * 1.82);
      walk('z', 49.4, 0.516);
      walk('x', x);
      walk('z', 35, castle.gallery);
      walk('x', 0, castle.gallery);
      walk('z', 20, castle.gallery);
      walk('z', 35, castle.gallery);
      walk('x', x, castle.gallery);
      walk('z', 49.4);
      walk('x', side * 1.82, 0.516);
      walk('z', 44);
      walk('x', 0);
    }
    walk('z', scene.spawn.z);
  } finally {
    game.dispose();
  }
});

void test('Rowan and Vaelor share the Portal Chamber and answer on their own side of the doorway', () => {
  const { game, send, hero, frame } = headquarters();
  const portal = FacilityId.PortalChamber,
    rowan = FacilityId.Outskirts;
  const keeper = scene.npcs[portal],
    guide = scene.npcs[rowan];
  try {
    assert.equal(guide.z, keeper.z);
    assert.equal(guide.yaw, keeper.yaw);
    assert.ok(keeper.x - guide.x > 2 && keeper.x - guide.x < 4);
    const sharedRoof = scene.solids.find(
      (s) =>
        s.kind === 'roof' &&
        [keeper, guide, scene.visits[portal], scene.visits[rowan]].every(
          (p) => Math.abs(p.x - s.x) < s.w / 2 && Math.abs(p.z - s.z) < s.d / 2,
        ),
    );
    assert.ok(sharedRoof);
    for (const [id, direction] of [
      [rowan, 1],
      [portal, -1],
    ]) {
      assert.equal(send('p', { type: 'visit', facility: id }), null);
      assert.equal(game.privateState('p').promptResident, id);
      const start = hero().x;
      for (let i = 0; i < 10 && Math.abs(hero().x - start) < 0.9; i++) frame({ x: direction });
      for (const npc of [keeper, guide]) assert.ok(Math.hypot(npc.x - hero().x, npc.z - hero().z) < 3.2);
      assert.equal(game.privateState('p').promptResident, id);
      frame({ interact: true });
      assert.equal(game.talkingTo('p'), id);
      assert.equal(send('p', { type: 'dismiss' }), null);
      frame();
    }
  } finally {
    game.dispose();
  }
});

void test('all fourteen stewards offer private conversations with facing arrivals, local prompts and walkable doorways', () => {
  const { game, send, hero, frame } = headquarters();
  try {
    assert.equal(npcs.length, facilities.length);
    assert.equal(scene.npcs.length, npcs.length);
    assert.equal(scene.visits.length, npcs.length);
    assert.equal(npcs[1].role, 'Blacksmith');
    assert.equal(npcs[9].role, 'Merchant');
    for (const [i, npc] of npcs.entries()) {
      const q = scene.visits[i],
        steward = scene.npcs[i];
      assert.equal(send('p', { type: 'visit', facility: i }), null);
      const p = hero();
      assert.deepEqual([p.x, p.y, p.z, p.yaw, p.pitch, p.grounded], [q.x, q.y, q.z, q.yaw, 0, true]);
      assert.ok(Math.abs(steward.x - q.x - Math.sin(p.yaw) * 2.2) < 1e-6);
      assert.ok(Math.abs(steward.z - q.z - Math.cos(p.yaw) * 2.2) < 1e-6);
      assert.ok(Math.cos(steward.yaw - p.yaw) < -0.999);
      assert.equal(game.talkingTo('p'), undefined);
      const prompt = 'Talk to ' + npc.name + ' · ' + npc.role;
      assert.equal(game.privateState('p').prompt, prompt);
      assert.match(send('p', { type: 'place', x: q.x, y: q.y, z: q.z, yaw: q.yaw, slot: 0 })!, /steward/);
      frame({ interact: true });
      assert.equal(game.talkingTo('p'), i);
      assert.equal(game.privateState('p').talkingTo, i);
      assert.equal(game.talkingTo('q'), undefined);
      assert.equal(game.privateState('q').talkingTo, undefined);
      assert.ok(!('talkingTo' in hero()));
      assert.equal(send('p', { type: 'dismiss' }), null);
      assert.equal(game.privateState('p').prompt, prompt);
      frame({ interact: true });
      assert.equal(game.talkingTo('p'), undefined, 'A held key cannot reopen a dismissed conversation');
      frame();
      frame({ interact: true });
      assert.equal(game.talkingTo('p'), i);
      for (let step = 0; step < 18; step++) frame({ z: -1 });
      assert.equal(game.talkingTo('p'), undefined);
      assert.equal(game.privateState('p').talkingTo, undefined);
      assert.equal(game.privateState('p').prompt, '');
    }
  } finally {
    game.dispose();
  }
});

void test('walk to the smith without a shortcut and revoke service on travel, disconnect, leave and disposal', () => {
  const { game, send, hero, frame } = headquarters();
  try {
    frame({ interact: true });
    assert.equal(game.talkingTo('p'), undefined);
    for (let i = 0; i < 60; i++) frame({ z: 1, yaw: Math.PI });
    assert.match(game.privateState('p').prompt, /Brann Copperhand/);
    frame({ interact: true });
    assert.equal(game.talkingTo('p'), 1);
    const ack = hero().ack;
    for (let i = 1; i <= 5; i++)
      assert.ok(game.input('p', { seq: ack + i, x: 1, z: 0, pitch: 0, yaw: 0, interact: true }));
    assert.equal(send('p', { type: 'visit', facility: 9 }), null);
    assert.equal(game.talkingTo('p'), undefined);
    for (let i = 0; i < 8; i++) game.step();
    const p = hero();
    assert.equal(p.ack, ack + 5);
    assert.equal(p.x, scene.visits[9].x);
    assert.equal(p.z, scene.visits[9].z);
    assert.equal(
      game.talkingTo('p'),
      undefined,
      'Queued input from the old location must not authorize service',
    );
    frame({ seq: ack + 6, interact: true });
    assert.equal(game.talkingTo('p'), 9);
    game.disconnect('p');
    assert.equal(game.talkingTo('p'), undefined);
    assert.equal(game.privateState('p').talkingTo, undefined);
    game.reconnect('p');
    assert.equal(game.talkingTo('p'), undefined);
    frame();
    frame({ interact: true });
    assert.equal(game.talkingTo('p'), 9);
    game.leave('p');
    assert.equal(game.talkingTo('p'), undefined);
    assert.equal(send('q', { type: 'visit', facility: 0 }), null);
    assert.ok(game.input('q', { seq: 1, x: 0, z: 0, yaw: 0, pitch: 0, interact: true }));
    game.step();
    assert.equal(game.talkingTo('q'), 0);
  } finally {
    game.dispose();
  }
  assert.equal(game.talkingTo('q'), undefined);
});

void test('steward commands reject forged dialogue, arbitrary travel destinations and non-fortress visits', () => {
  const requestId = 'visit-attempt';
  for (const payload of [
    { type: 'talk', facility: 9 },
    { type: 'visit', facility: facilities.length },
    { type: 'visit', facility: -1 },
    { type: 'visit', facility: 1, x: 21, z: 4 },
    { type: 'dismiss', talkingTo: 9 },
  ])
    assert.ok(!actionSchema.safeParse({ ...payload, requestId }).success);
  const game = new Mission(config());
  try {
    game.join('p', 'Athena', [basicHero()]);
    const send = commands(game),
      before = game.snapshot();
    assert.match(send('p', { type: 'visit', facility: 1 })!, /headquarters/);
    assert.match(send('p', { type: 'dismiss' })!, /headquarters/);
    assert.equal(game.talkingTo('p'), undefined);
    assert.deepEqual(game.snapshot(), before);
  } finally {
    game.dispose();
  }
});
