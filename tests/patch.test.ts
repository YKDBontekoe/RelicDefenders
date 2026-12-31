import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode } from '@msgpack/msgpack';
import {
  applyDelta,
  applyPrivateDelta,
  delta,
  gridEnemies,
  privateDelta,
  type Patch,
} from '../packages/contracts/patch';
import { random } from '../packages/content/random';
import { impactOf } from '../packages/content/impact';
import { displayHero } from '../apps/client/render/actors/actors';
import { ModeId, RegionId } from '../packages/content/ids';
import { basicHero, commands, config } from './sim.fixture';
import { canTrade, previewLoot, toLoadout } from '../packages/progression';
import { initPhysics, Mission, type PrivateState, type Snapshot } from '../packages/sim';
import { at } from '../packages/sim/arena';
import { rollLoot, settle } from '../packages/sim/rewards';
import { spawn } from '../packages/sim/spawn';
import { fixture } from './progress.fixture';
import { type Frame, raidFrames, testRoom } from './patch.fixture';
await initPhysics();

// MessagePack materializes explicit undefined values as null. Compare against
// a full wire frame to preserve that distinction from deleting the field.
const wire = <T>(value: T) => decode(encode(value)) as T;
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) freeze(v);
  }
  return value;
}
function publicStep(before: Snapshot, after: Snapshot, base = wire(before)) {
  const patch = wire(delta(before, after));
  const next = applyDelta(freeze(base), freeze(patch));
  assert.ok(next);
  assert.deepEqual(next, wire(after));
  return next;
}
function privateStep(before: PrivateState, after: PrivateState, base = wire(before)) {
  const patch = privateDelta(before, after);
  const next = patch ? applyPrivateDelta(freeze(base), freeze(wire(patch))) : base;
  assert.deepEqual(next, wire(after));
  return next;
}

void test('weapon finishes follow the equipped slots across updates, swaps and reconnects without exposing gear', () => {
  const { p, h } = fixture();
  const game = new Mission(config({ map: RegionId.Headquarters, mode: ModeId.Headquarters }));
  try {
    game.join(p.id, p.name, toLoadout(p));
    game.join('peer', 'Rune', [basicHero(1)]);
    const snapshot = () => structuredClone(game.snapshot());
    const before = snapshot();
    assert.ok(!('finishes' in before.players[0].deck[0]));
    const one = p.items.find((g) => g.id === h.gear[0])!,
      two = p.items.find((g) => g.id === h.gear[1])!;
    two.tier = 7;
    two.element = 3;
    two.skin = 2;
    const change = () => {
      game.updateDeck(p.id, toLoadout(p));
      game.step();
      return snapshot();
    };
    const first = change();
    const seen = publicStep(before, first);
    assert.deepEqual(seen.players[0].deck[0].finishes, [0, 4]);
    assert.ok(!('finishes' in seen.players[1].deck[0]));
    one.tier = 4;
    const both = change();
    const pair = publicStep(first, both, seen);
    const hero = pair.players[0].deck[0];
    assert.deepEqual(hero.finishes, [1, 4]);
    assert.equal(displayHero(hero).finish, 1);
    for (const gear of p.items) assert.ok(!JSON.stringify(pair).includes(gear.id));
    assert.deepEqual(hero.capacity, before.players[0].deck[0].capacity);
    assert.equal(commands(game)(p.id, { type: 'weapon', slot: 1 }), null);
    game.step();
    const swapped = snapshot();
    const active = displayHero(publicStep(both, swapped, pair).players[0].deck[0]);
    assert.equal(active.weapon, two.weapon);
    assert.equal(active.skin, two.skin);
    assert.equal(active.element, two.element);
    assert.equal(active.finish, 4);
    game.disconnect(p.id);
    game.reconnect(p.id);
    const rejoined = snapshot();
    assert.deepEqual(displayHero(wire(rejoined).players[0].deck[0]), active);
    one.tier = 2;
    two.tier = 3;
    const plain = publicStep(rejoined, change());
    assert.ok(!('finishes' in plain.players[0].deck[0]));
    assert.equal(displayHero(plain.players[0].deck[0]).finish, undefined);
  } finally {
    game.dispose();
  }
});

void test('the final kill and firing sequence survive a wave transition and patch after the target is gone', () => {
  const { game, arena, members } = testRoom(false, 1);
  try {
    const id = members[0].id;
    const player = arena.members.get(id)!.view;
    arena.world.phase = 'combat';
    arena.queue = [];
    Object.assign(player, { x: 0, y: 0, z: -8 });
    arena.fx('warn', player, 3, 240, { hostile: true });
    const target = spawn(arena, 0, 0, -1, false, { x: player.x, y: player.y, z: player.z + 4 });
    target.view.hp = 1;
    const before = game.snapshot();
    assert.ok(game.input(id, { seq: 12, x: 0, z: 0, pitch: -0.03, yaw: 0, fire: true }));
    game.step();
    game.step();
    const fired = game.snapshot();
    const copy = publicStep(before, fired);
    assert.equal(copy.phase, 'prep');
    assert.equal(copy.wave, 2);
    assert.ok(!copy.effects.some((f) => f.hostile));
    assert.ok(copy.effects.some((f) => f.kind === 'shot' && f.weapon === 0));
    assert.ok(!copy.enemies.some((e) => e.id === target.view.id));
    const shot = copy.players[0].lastShot!;
    assert.ok(shot);
    assert.equal(shot.seq, 12);
    assert.equal(shot.tick, before.tick + 1);
    assert.equal(shot.weapon, player.deck[0].weapons[0]);
    const sparks = copy.effects.filter((f) => f.victim === target.view.id);
    assert.deepEqual(
      sparks.map((f) => f.kind),
      ['spark', 'death'],
    );
    for (const effect of sparks) {
      assert.equal(effect.owner, id);
      assert.equal(impactOf(effect)?.kind, 0);
      assert.equal(impactOf(effect)?.weapon, shot.weapon);
      assert.ok(impactOf(effect)?.lethal);
    }
    game.disconnect(id);
    game.reconnect(id);
    const reconnected = publicStep(fired, game.snapshot(), copy);
    assert.ok(!Object.hasOwn(reconnected.players[0], 'lastShot'));
    assert.equal(copy.effects, reconnected.effects);
    for (let i = 0; i < 22; i++) game.step();
    assert.ok(!game.snapshot().effects.some((f) => f.victim === target.view.id));
  } finally {
    game.dispose();
  }
});

void test('a real party of eight with four heroes each preserves untouched objects and refuses stale ticks', () => {
  const { game, members, send } = testRoom();
  try {
    const start = game.snapshot();
    const base = wire(start);
    assert.equal(base.players.length, 8);
    for (const p of base.players) {
      assert.equal(p.deck.length, 4);
      assert.equal(new Set(p.deck.map((h) => h.id)).size, 4);
      assert.ok(p.deck.every((h) => h.appearance && h.cooldowns.length === 6 && h.weapon === 0));
    }
    assert.ok(encode(base).byteLength > 16000);
    const id = members[0].id;
    assert.equal(send(id, { type: 'weapon', slot: 1 }), null);
    game.step();
    const next = game.snapshot();
    const received = publicStep(start, next, base);
    assert.notEqual(received, base);
    assert.notEqual(received.players, base.players);
    assert.notEqual(received.players[0].deck[0], base.players[0].deck[0]);
    assert.equal(received.players[0].deck[0].appearance, base.players[0].deck[0].appearance);
    assert.equal(received.players[0].deck[1], base.players[0].deck[1]);
    assert.equal(received.players[5], base.players[5]);
    assert.equal(received.heat, base.heat);
    assert.equal(received.reports, base.reports);
    const packet = wire(delta(start, next));
    assert.ok(
      encode(packet).byteLength < encode(next).byteLength * 0.1,
      'A weapon swap should not retransmit the party',
    );
    assert.equal(applyDelta(received, packet), null);
    game.step();
    const third = game.snapshot();
    assert.equal(applyDelta(base, wire(delta(next, third))), null);
    // Replacing a missed frame with a keyframe recovers the next patch.
    game.step();
    publicStep(third, game.snapshot(), wire(third));
    const roster = game.snapshot();
    game.rename(id, 'Wren');
    game.disconnect(members[1].id);
    game.rename(members[1].id, 'Bell');
    const changed = game.snapshot();
    const names = publicStep(roster, changed);
    assert.equal(names.players[0].name, 'Wren');
    assert.equal(names.players[1].name, 'Bell');
    assert.equal(names.players[1].connected, false);
    game.reconnect(members[1].id);
    const rejoined = publicStep(changed, game.snapshot(), names);
    assert.equal(rejoined.players[1].name, 'Bell');
    assert.equal(rejoined.players[1].connected, true);
    assert.equal(rejoined.players[1].deck, names.players[1].deck);
    assert.deepEqual(base, wire(start));
  } finally {
    game.dispose();
  }
});

void test('reorders, replacements, deletions and length-only edits preserve the right nested records', () => {
  const { game, members, send } = testRoom(true);
  try {
    const p = members[2];
    const start = game.snapshot(),
      wireStart = wire(start);
    const rotated = [p.deck[1], p.deck[2], p.deck[3], p.deck[0]];
    game.updateDeck(p.id, rotated);
    game.leave(members[1].id);
    game.join('replacement', 'Guest', members[1].deck);
    const after = game.snapshot();
    const got = publicStep(start, after, wireStart);
    assert.equal(got.players[1].id, p.id);
    assert.equal(got.players[1].deck[0], wireStart.players[2].deck[1]);
    assert.equal(got.players[1].deck[3], wireStart.players[2].deck[0]);
    assert.equal(got.players[5], wireStart.players[6]);
    assert.equal(got.players[7].id, 'replacement');
    assert.ok(!Object.hasOwn(got.reports, members[1].id));
    assert.ok(Object.hasOwn(got.reports, 'replacement'));
    assert.equal(
      send(p.id, {
        type: 'draw',
        points: [
          { x: 0, z: 0 },
          { x: 1, z: 2 },
          { x: 1, z: 3 },
        ],
      }),
      null,
    );
    game.step();
    const drawn = game.snapshot();
    const rendered = publicStep(after, drawn, got);
    const change = structuredClone(drawn);
    const h = change.players[1].deck[0];
    delete h.appearance;
    change.players[1].deck[1].appearance = undefined;
    delete change.modifier;
    change.signals[0].points.length = 2;
    change.signals[0].points[1].x = -7.55;
    change.previousMaps = [{ map: 4, state: 1, heat: change.heat.map((_, i) => i) }];
    change.players[1].deck.length = 2;
    change.players[4].deck[3].cooldowns[5] = 77;
    change.enemies.reverse();
    change.enemies[0].hp--;
    const trimmed = publicStep(drawn, change, rendered);
    assert.ok(!Object.hasOwn(trimmed.players[1].deck[0], 'appearance'));
    assert.equal(trimmed.players[1].deck[1].appearance, null);
    assert.equal(trimmed.enemies[1], rendered.enemies.at(-2));
    assert.equal(trimmed.signals[0].points[0], rendered.signals[0].points[0]);
    const restored = publicStep(change, drawn, trimmed);
    assert.deepEqual(restored, rendered);
  } finally {
    game.dispose();
  }
});

void test('the captain at index zero and route false survive private encoding, then disappear on dismissal', () => {
  const { game, members, send } = testRoom(true);
  try {
    const id = members[0].id,
      ally = members[1].id;
    const begin = game.privateState(id),
      other = game.privateState(ally);
    assert.equal(privateDelta(begin, structuredClone(begin)), null);
    assert.equal(send(id, { type: 'visit', facility: 0 }), null);
    assert.ok(game.input(id, { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, interact: true }));
    game.step();
    const open = game.privateState(id);
    const pocket = privateStep(begin, open);
    assert.equal(pocket.talkingTo, 0);
    assert.equal(pocket.prompt, '');
    assert.equal(pocket.promptKind, undefined);
    assert.equal(pocket.promptResident, undefined);
    assert.equal(privateDelta(other, game.privateState(ally)), null);
    assert.equal(send(id, { type: 'dismiss' }), null);
    const closed = game.privateState(id);
    const exit = privateStep(open, closed, pocket);
    assert.ok(!Object.hasOwn(exit, 'talkingTo'));
    assert.match(exit.prompt, /Aveline/);
    assert.equal(exit.promptKind, 'talk');
    assert.equal(exit.promptResident, 0);
    const reopened = privateStep(closed, open, exit);
    assert.ok(!Object.hasOwn(reopened, 'promptKind'));
    assert.ok(!Object.hasOwn(reopened, 'promptResident'));
    const changes = structuredClone(closed);
    changes.burdens = [];
    delete changes.pending;
    delete changes.secured;
    changes.stats.damage = 0;
    changes.report.timeline = [
      [0, 1024],
      [34, 0],
    ];
    const newer = privateStep(closed, changes, exit);
    assert.deepEqual(newer.burdens, []);
    assert.ok(!Object.hasOwn(newer, 'pending'));
    assert.equal(newer.mobility, exit.mobility);
    assert.equal(newer.banked, exit.banked);
    const incoming = structuredClone(closed);
    incoming.pending!.gold += 15;
    const changedGold = wire(privateDelta(closed, incoming)!);
    assert.throws(() => applyPrivateDelta(newer, changedGold), /baseline/i);
    privateStep(changes, closed, newer);
  } finally {
    game.dispose();
  }
});

void test('loot reuse tracks nested drop IDs, protection and the original party through a bank and a member change', () => {
  const { game, arena, members, send } = testRoom();
  try {
    const id = members[0].id,
      other = members[1].id,
      leaver = members[2].id;
    const pc = arena.members.get(id)!;
    const first = rollLoot(arena, pc, 9),
      second = rollLoot(arena, pc),
      third = rollLoot(arena, pc, 6);
    const before = game.privateState(id);
    const publicBefore = game.snapshot();
    const otherBefore = game.privateState(other);
    pc.data.drops.push(...[first, second, third].map((loot) => ({ ...at(pc.view), loot })));
    const withLoot = game.privateState(id);
    const receiver = privateStep(before, withLoot);
    assert.deepEqual(game.snapshot(), publicBefore);
    assert.equal(privateDelta(otherBefore, game.privateState(other)), null);
    assert.ok(!JSON.stringify(game.snapshot()).includes(first.id));
    assert.ok(!JSON.stringify(game.privateState(other)).includes(first.id));
    assert.ok(send(other, { type: 'claim', id: first.id }));
    assert.equal(send(id, { type: 'claim', id: second.id }), null);
    assert.equal(send(id, { type: 'protect', id: second.id }), null);
    const claimed = game.privateState(id);
    const pending = privateStep(withLoot, claimed, receiver);
    assert.equal(pending.drops[1], receiver.drops[2]);
    assert.equal(pending.risk[0].id, second.id);
    assert.equal(pending.protectedId, second.id);
    game.leave(leaver);
    const next = rollLoot(arena, pc, 9);
    pc.data.drops.unshift({ ...at(pc.view), loot: next });
    const rotated = game.privateState(id);
    const reordered = privateStep(claimed, rotated, pending);
    assert.equal(reordered.drops[1], pending.drops[0]);
    assert.ok(reordered.drops[1].loot.party.includes(leaver));
    assert.ok(!reordered.drops[0].loot.party.includes(leaver));
    settle(arena, pc, 'checkpoint');
    const checkpoint = game.privateState(id);
    assert.deepEqual(
      checkpoint.drops.map((d) => d.loot.id),
      [next.id, first.id, third.id],
    );
    assert.deepEqual(
      checkpoint.banked.map((l) => l.id),
      [second.id],
    );
    for (const { loot } of checkpoint.drops) assert.equal(send(id, { type: 'claim', id: loot.id }), null);
    settle(arena, pc, 'checkpoint');
    const secured = game.privateState(id);
    const banked = privateStep(rotated, secured, reordered);
    assert.deepEqual(
      [banked.drops.length, banked.risk.length, banked.banked.length, banked.secured?.count],
      [0, 0, 4, 4],
    );
    assert.equal(banked.protectedId, '');
    const { p } = fixture();
    for (const loot of banked.banked) {
      // Force the party-restricted tier without depending on a random Divine roll.
      const restricted = { ...previewLoot(p, loot, 2), tier: 7 };
      assert.ok(canTrade(restricted, other));
      assert.equal(canTrade(restricted, leaver), loot.id !== next.id);
      assert.equal(canTrade(restricted, 'outside'), false);
    }
    assert.equal(game.privateState(other).banked.length, 0);
  } finally {
    game.dispose();
  }
});

void test('rolling 96-receipt windows retain item identity and patch one changed party list in place', () => {
  const { game, arena, members } = testRoom();
  try {
    const owner = arena.members.get(members[0].id)!;
    const initial = game.privateState(owner.view.id);
    initial.banked = Array.from({ length: 96 }, () => rollLoot(arena, owner, 4));
    const wireInitial = wire(initial),
      after = structuredClone(initial);
    after.banked.shift();
    after.banked.push(rollLoot(arena, owner, 8));
    after.banked[15].party.splice(2, 1);
    after.banked[21].party.reverse();
    after.banked[39].bonus = 54.25;
    const merged = privateStep(initial, after, wireInitial);
    assert.equal(merged.banked[14], wireInitial.banked[15]);
    assert.notEqual(merged.banked[15], wireInitial.banked[16]);
    assert.equal(merged.banked[39].party, wireInitial.banked[40].party);
    const packet = privateDelta(initial, after)!;
    assert.ok(
      encode(packet).length < encode(after).length * 0.1,
      'Rolling one receipt cannot resend 96 rolls',
    );
    const shortened = structuredClone(after);
    shortened.banked.length = 1;
    privateStep(after, shortened, merged);
  } finally {
    game.dispose();
  }
});

void test('seeded entity churn survives consecutive sparse updates including empty arrays and optional values', () => {
  const { game } = testRoom(true);
  const roll = random(91521);
  const index = (n: number) => Math.floor(n * roll());
  try {
    let before = game.snapshot();
    let client = wire(before);
    for (let turn = 1; turn <= 150; turn++) {
      const current = structuredClone(before);
      current.tick += 2;
      const p = current.players[index(current.players.length)];
      p.deck.reverse();
      p.deck[index(p.deck.length)].ammo[0] = index(40);
      current.players.push(...current.players.splice(0, index(current.players.length)));
      current.effects.splice(0, index(6));
      if (turn % 23 === 0) current.effects.length = 0;
      if (turn % 4 === 0) current.effects.reverse();
      const added = index(5);
      for (let j = 0; j < added; j++) {
        const q = { x: roll() * 32, y: roll() * 4, z: roll() * 18 };
        current.effects.splice(index(current.effects.length + 1), 0, {
          id: 50000 + turn * 10 + j,
          ...q,
          kind: 'spark',
          radius: 0.65,
          element: 2,
          start: turn * 2,
          end: turn * 2 + 10,
          hostile: false,
          to: turn % 2 === 0 ? q : undefined,
          crit: !!index(2),
          amount: index(500),
        });
      }
      if (current.effects.length) {
        const effect = current.effects[index(current.effects.length)];
        if (index(2)) delete effect.to;
        else effect.text = 'Interrupt ' + turn + ' ✶';
      }
      const report = current.reports[p.id];
      report.timeline.push([turn, turn * 25]);
      if (report.timeline.length > 6) report.timeline.shift();
      const cell = index(256);
      current.heat[cell] += turn;
      if (turn % 9 === 1) delete current.journey;
      if (turn % 9 === 3)
        current.journey = { stops: [], path: [index(4), index(4)], log: [], votes: { [p.id]: index(4) } };
      client = publicStep(before, current, client);
      before = current;
    }
  } finally {
    game.dispose();
  }
});

void test('live raid patches reconstruct every public frame and each active private pocket across a reconnect', () => {
  let previous: Frame | undefined;
  let client: Snapshot | undefined;
  let pockets = new Map<string, PrivateState>();
  let beforeBytes = 0,
    afterBytes = 0,
    privateBytes = 0,
    privateSent = 0,
    baselines = 0,
    frames = 0;
  for (const frame of raidFrames(120, 80, 8, 2)) {
    if (client && previous) {
      const update = delta(previous.world, frame.world);
      const packet = encode(update);
      afterBytes += packet.length;
      beforeBytes += encode(frame.world).length;
      const copy = applyDelta(client, decode(packet) as typeof update);
      assert.ok(copy);
      assert.deepEqual(copy, wire(frame.world), 'public tick ' + frame.world.tick);
      client = copy;
    } else client = wire(frame.world);
    const next = new Map<string, PrivateState>();
    for (const [id, state] of frame.pockets) {
      const prior = pockets.get(id);
      if (!prior) {
        next.set(id, wire(state));
        baselines++;
        continue;
      }
      const change = privateDelta(previous!.pockets.get(id)!, state);
      privateBytes += encode(state).length;
      if (change) privateSent += encode(change).length;
      const got = change ? applyPrivateDelta(prior, wire(change)) : prior;
      assert.deepEqual(got, wire(state), id + ' tick ' + frame.world.tick);
      next.set(id, got);
    }
    previous = frame;
    pockets = next;
    frames++;
  }
  assert.equal(frames, 121);
  assert.equal(baselines, 9);
  assert.ok(afterBytes < beforeBytes / 2, 'Public updates should save at least half the full-frame bytes');
  assert.ok(privateSent < privateBytes / 3, 'Private updates should avoid repeated receipts');
});

void test('Changing heroes updates only the builder’s private defense profiles and reconnect restores them', () => {
  const { game, members, send } = testRoom(true, 2);
  const [player, peer] = members;
  try {
    const original = game.privateState(player.id);
    const other = game.privateState(peer.id);
    assert.deepEqual(
      original.placement?.map((item) => item.kind),
      player.deck[0].defenses.map((item) => item.id),
    );
    assert.equal(send(player.id, { type: 'switch', slot: 1 }), null);
    const changed = privateStep(original, game.privateState(player.id));
    assert.deepEqual(
      changed.placement?.map((item) => item.kind),
      player.deck[1].defenses.map((item) => item.id),
    );
    assert.notDeepEqual(changed.placement, original.placement);
    assert.equal(privateDelta(other, game.privateState(peer.id)), null);
    assert.ok(!JSON.stringify(game.snapshot()).includes('"placement"'));
    game.disconnect(player.id);
    game.reconnect(player.id);
    assert.deepEqual(wire(game.privateState(player.id)).placement, changed.placement);
  } finally {
    game.dispose();
  }
});

void test('protocol 7 carries stable cues through label changes and clears them on expiry', () => {
  const { game, arena } = testRoom(false, 1);
  try {
    const before = game.snapshot();
    arena.announce('Fixture', 50, 0);
    const player = arena.world.players[0];
    player.buffs = ['Fixture'];
    player.buffKinds = ['overclock'];
    arena.fx('warn', player, 3, 50, { hostile: true, text: 'Fixture', cueKind: 'slam' });
    arena.world.tick++;
    const active = game.snapshot();
    const seen = publicStep(before, active);
    assert.equal(seen.noticeBoss, 0);
    assert.equal(seen.effects.at(-1)?.cueKind, 'slam');
    assert.deepEqual(seen.players[0].buffKinds, ['overclock']);
    const translated = structuredClone(active);
    translated.tick++;
    translated.notice = 'Avis';
    translated.effects.at(-1)!.text = 'Danger';
    translated.players[0].buffs = ['Surcharge'];
    const renamed = publicStep(active, translated, seen);
    assert.equal(renamed.players[0].buffKinds, seen.players[0].buffKinds);
    const expired = publicStep(translated, { ...before, tick: translated.tick + 1 }, renamed);
    assert.ok(!Object.hasOwn(expired, 'noticeBoss'));
    assert.deepEqual(expired.players[0].buffKinds, []);
  } finally {
    game.dispose();
  }
});

void test('enemy steps on the wire grid replay exactly and never drift', () => {
  const { game, arena } = testRoom(false, 1);
  try {
    for (let i = 0; i < 200; i++) spawn(arena, i % 20, i % 3, -1, false, { x: i % 13, y: 0, z: -(i % 17) });
    let raw = game.snapshot();
    let sent = gridEnemies(structuredClone(raw));
    let received = decode(encode(sent)) as Snapshot;
    let steps = 0;
    for (let tick = 0; tick < 300; tick++) {
      raw = structuredClone(raw);
      raw.tick += 2;
      for (const e of raw.enemies) {
        if (e.id % 7 === 0) continue;
        e.x += Math.sin(e.id + tick * 0.1) * 0.13;
        e.z -= 0.117;
        e.yaw = Math.sin(e.id * 3 + tick) * Math.PI;
      }
      if (tick === 100) raw.enemies.splice(20, 60);
      if (tick === 150) raw.enemies.reverse();
      if (tick === 200) Object.assign(raw.enemies[3], { x: -4000.123, z: 4000.777 });
      const next = gridEnemies(structuredClone(raw));
      const packet = encode(delta(sent, next));
      if (tick === 50) steps = packet.byteLength / raw.enemies.length;
      received = applyDelta(received, decode(packet) as Patch)!;
      assert.deepEqual(received.enemies, next.enemies);
      for (const [i, e] of received.enemies.entries()) {
        const { x, z, yaw } = raw.enemies[i];
        assert.ok(Math.max(Math.abs(e.x - x), Math.abs(e.z - z), Math.abs(e.yaw - yaw)) < 0.0026);
      }
      sent = next;
    }
    assert.ok(steps < 7, `${steps} bytes for each moving enemy`);
  } finally {
    game.dispose();
  }
});

void test('a malformed enemy step is rejected', () => {
  const { game, arena } = testRoom(false, 1);
  try {
    spawn(arena, 0, 0);
    const s = gridEnemies(game.snapshot());
    for (const rows of [
      [0.5, 1, 2],
      [0, 1, 0.5],
      [9, 1, 2],
      [0, 1],
    ])
      assert.throws(() => applyDelta(s, { from: s.tick, fields: { sub: { enemies: { rows } } } }), /Invalid/);
  } finally {
    game.dispose();
  }
});
