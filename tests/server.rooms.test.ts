import { unpackPrivate, type PrivateFrame } from '../packages/contracts/private';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setImmediate as turn } from 'node:timers/promises';
import { CloseCode, type Client } from '@colyseus/core';
import { decode } from '@msgpack/msgpack';
import type { Service } from '../apps/server/registry';
import { admit, worldLock } from '../apps/server/admission';
import { FacilityId, ModeId, RegionId, indoorMaps, indoorSiege } from '../packages/content';
import { reconnectGraceMs } from '../apps/server/config';
import { Siege, active, rooms, requireStation, validateChoice } from '../apps/server/rooms';
import { metrics } from '../apps/server/metrics';
import { SettlementQueue } from '../apps/server/settlements';
import { initPhysics, Mission, type PrivateState, type Reward, type Snapshot } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { hit, originAttack } from '../packages/sim/damage';
import { rollLoot } from '../packages/sim/rewards';
import { spawn } from '../packages/sim/spawn';
import { finish } from '../packages/sim/waves';
import type { Party } from '../packages/contracts';
import { isWeaponHits } from '../apps/client/validate';
import { HitFeedback } from '../apps/client/play/feedback';
import { applyPrivateDelta, type Patch, type PrivatePatch } from '../packages/contracts/patch';
import { applyReward, economy, type Profile, type Social } from '../packages/progression';
import { fixture, reward, source } from './progress.fixture';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field } from '../packages/content/frontier/land';
import { toLoadout, missionLoot } from '../packages/progression';

await initPhysics();

function defender(name: string) {
  const { p } = fixture();
  p.id = randomUUID();
  p.name = name;
  p.heroes[0].id = randomUUID();
  p.deck = [p.heroes[0].id];
  return p;
}
function socket() {
  const packets: { kind: string; body: unknown }[] = [];
  const fail = new Set<string>();
  const client = {
    sessionId: randomUUID(),
    leave() {},
    send(kind: string, body: unknown) {
      if (fail.delete(kind)) throw Error('Closed transport');
      packets.push({ kind, body: structuredClone(body) });
    },
    sendBytes(kind: string, body: Uint8Array) {
      if (fail.delete(kind)) throw Error('Closed transport');
      const value = decode(body);
      packets.push({ kind, body: kind === 'p' ? unpackPrivate(value as PrivateFrame) : value });
    },
  } as unknown as Client;
  const all = (type: string) => packets.filter((packet) => packet.kind === type);
  const last = <T>(type: string) => all(type).at(-1)?.body as T;
  const reset = () => {
    packets.length = 0;
  };
  return { client, packets, all, last, reset, fail };
}

function harness(t: TestContext, mode = 7, save?: (id: string, r: Reward) => Promise<Profile>) {
  const a = defender('Rowan'),
    b = defender('Wren');
  const players = new Map([a, b].map((p) => [p.id, p]));
  const store = {
    profile: async (id: string) => structuredClone(players.get(id)!),
    social: async (): Promise<Social> => ({
      friends: [],
      incoming: [],
      outgoing: [],
      blocked: [],
      messages: [],
      trades: [],
      listings: [],
      history: [],
    }),
  };
  const settlements = new SettlementQueue({
    stageRewards: async () => {},
    pendingRewards: async () => [],
    settle: (id, _realm, r) => (save ? save(id, r) : store.profile(id)),
  });
  let step!: (tick: number) => void;
  let stops = 0;
  const maintenance = { draining: false, writing: false };
  const played: { id: string; mode: number; map: number; hero: number; ms: number }[] = [];
  const game: Service = {
    store,
    settlements,
    authenticate: async () => ({ authId: 'guest', playerId: a.id }),
    draining: () => maintenance.draining,
    writing: () => maintenance.writing,
    playtime: { add: (id, place, ms) => played.push({ id, ...place, ms }) },
  };
  const room = new Siege(game, (run) => {
    step = run;
    return () => {
      stops++;
      step = () => assert.fail('Disposed room was stepped');
    };
  });
  settlements.onRecovered = ({ reward }, profile) => room.recoverReward(reward, profile);
  room.roomId = randomUUID();
  const handlers = new Map<string, (client: Client, message: unknown) => void>();
  // Exercise all real message handlers and authoritative steps without a live
  // transport or a wall-clock interval making the race tests nondeterministic.
  Object.assign(room, {
    onMessage: (key: string, handler: (client: Client, data: unknown) => void) => handlers.set(key, handler),
  });
  const config = { ...reward(a).config, mode, map: mode === 7 ? 10 : 0, runId: randomUUID() };
  room.onCreate({ host: { owner: a.id, realm: 'eternal', visibility: 'private', config } });
  const ticket = (p: Profile) => ({
    authId: 'guest',
    playerId: p.id,
    realm: p.realm,
    expires: Date.now() + 14000,
    invite: room.invite,
  });
  const join = async (p: Profile, invite = room.invite) => {
    const target = socket();
    await room.onJoin(target.client, { ...ticket(p), invite });
    room.clients.push(target.client);
    return target;
  };
  const send = (target: ReturnType<typeof socket>, key: string, data?: unknown) =>
    handlers.get(key)!(target.client, data);
  const action = (target: ReturnType<typeof socket>, data: object) =>
    send(target, 'a', { requestId: randomUUID(), ...data });
  const tick = (n: number) => step(n);
  t.after(async () => {
    if (rooms.has(room.roomId)) await room.onDispose();
    await settlements.close();
    assert.equal(stops, 1);
  });
  return {
    game,
    room,
    a,
    b,
    join,
    ticket,
    config,
    send,
    action,
    tick,
    settlements,
    store,
    maintenance,
    players,
    played,
  };
}

void test('a buffered closing shot reaches only its shooter before the next snapshot and counts once', async (t) => {
  const { room, a, b, join, send, tick } = harness(t, 0);
  const shooter = await join(a);
  const ally = await join(b);
  const sim = (room as unknown as { sim: Mission }).sim;
  const arena = (sim as unknown as { a: Arena }).a;
  const player = arena.members.get(a.id)!.view;
  Object.assign(player, { x: 0, y: 0, z: -8 });
  tick(0);
  const before = shooter.last<Snapshot>('s');
  const feedback = new HitFeedback();
  feedback.ingest(before, a.id, 0);
  arena.world.phase = 'combat';
  arena.queue = [];
  const target = spawn(arena, 0, 0, -1, false, { x: 0, y: 0, z: -4 });
  target.view.hp = 1;
  for (let seq = 1; seq <= 6; seq++)
    send(shooter, 'i', { seq, x: 0, z: 0, pitch: -0.03, yaw: 0, fire: seq === 6 });
  tick(1);
  assert.equal(player.lastShot?.seq, 6);
  assert.equal(shooter.all('d').length, 0);
  assert.equal(ally.all('hits').length, 0);
  const batch = shooter.last<unknown>('hits');
  assert.ok(isWeaponHits(batch));
  assert.equal(batch.hits[0].victim, target.view.id);
  feedback.confirm(before, a.id, batch, 33);
  assert.equal(feedback.strikes[0].amount, 1);
  assert.equal(feedback.current(33)?.kind, 'kill');
  tick(2);
  assert.equal(shooter.all('hits').length, 1);
  assert.equal(shooter.all('d').length, 1);
  const after = sim.roomSnapshot();
  assert.equal(after.phase, 'prep');
  assert.ok(after.effects.some((f) => f.id === batch.hits[0].id));
  feedback.ingest(after, a.id, 66);
  assert.equal(feedback.strikes.length, 1);
  assert.equal(feedback.strikes[0].amount, 1);
  assert.equal(feedback.current(66)?.combo, 1);
});

void test('only the leader can change discovery and current invitations work in all three modes', async (t) => {
  const { room, a, b, join, ticket, send } = harness(t);
  const leader = await join(a),
    member = await join(b);
  const outsider = defender('Finch');
  const link = ticket(outsider);
  const direct = { ...link, invite: undefined };
  const alone = { friends: [], blocked: [] };
  const known = { friends: [{ id: a.id }], blocked: [] };
  send(member, 'privacy', { visibility: 'public' });
  assert.match(member.last<string>('reject'), /leader/);
  assert.equal(room.info().visibility, 'private');
  assert.throws(() => room.checkEntry(direct, known), /invitation/);
  room.checkEntry(link, alone);
  send(leader, 'privacy', { visibility: 'public', name: 'Keep Watch' });
  assert.equal(member.last<Party>('party').visibility, 'public');
  assert.equal(member.last<Party>('party').name, 'Keep Watch');
  assert.equal(room.info().size, 2);
  assert.ok(!JSON.stringify(room.info()).includes(link.invite));
  room.checkEntry(direct, alone);
  send(leader, 'privacy', { visibility: 'friends' });
  assert.equal(member.last<Party>('party').visibility, 'friends');
  assert.throws(() => room.checkEntry(direct, alone), /friends/);
  room.checkEntry(direct, known);
  room.checkEntry(link, alone);
  assert.throws(() => room.checkEntry(link, { ...known, blocked: [{ id: a.id }] }), /unavailable/);
  for (const bad of [{ visibility: 'any' }, { name: '\n<bad>' }, { leader: b.id }])
    send(leader, 'privacy', bad);
  assert.equal(room.info().visibility, 'friends');
  assert.equal(room.info().leader, a.id);
  assert.equal(room.info().name, 'Keep Watch');
  send(leader, 'privacy', { name: '' });
  assert.equal(member.last<Party>('party').name, a.name + '’s party');
});

void test('switches preserve the old seat through revalidation and transfer leadership exactly once', async (t) => {
  const old = harness(t);
  const other = harness(t);
  const third = harness(t);
  const captain = await old.join(old.a);
  const friend = await old.join(old.b);
  const invite = old.room.invite;
  for (const target of [other, third]) {
    target.players.set(old.a.id, old.a);
    await target.join(target.a);
  }
  const from = { room: old.room.roomId, seat: captain.client.sessionId };
  const transfer = (target: typeof other) => ({ ...target.ticket(old.a), from });
  const wrong = { ...transfer(other), invite: 'expired' };
  await assert.rejects(other.room.onJoin(socket().client, wrong), /invitation/);
  const stale = { ...transfer(other), from: { ...from, seat: 'wrong-seat' } };
  await assert.rejects(other.room.onJoin(socket().client, stale), /connection/);
  assert.equal(active.get(old.a.id), old.room);
  assert.equal(old.room.members.get(old.a.id)?.client, captain.client);
  assert.equal(old.room.info().leader, old.a.id);
  assert.equal(old.room.invite, invite);
  const race = await Promise.allSettled(
    [other, third].map((target) => target.room.onJoin(socket().client, transfer(target))),
  );
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  const next = active.get(old.a.id)!;
  assert.ok([other.room, third.room].includes(next));
  assert.equal([old, other, third].filter((h) => h.room.members.has(old.a.id)).length, 1);
  assert.equal(friend.last<Party>('party').leader, old.b.id);
  assert.notEqual(old.room.invite, invite);
  assert.equal(old.room.info().size, 1);
  old.room.onLeave(captain.client, CloseCode.CONSENTED);
  old.send(captain, 'privacy', { visibility: 'public' });
  assert.equal(old.room.info().visibility, 'private');
  assert.equal(active.get(old.a.id), next);
});

void test('two transfers competing for the last seat leave the unsuccessful player in their original party', async (t) => {
  const first = harness(t),
    second = harness(t),
    destination = harness(t, 0);
  const captain = await first.join(first.a),
    visitor = await second.join(second.a);
  await destination.join(destination.a);
  await destination.join(destination.b);
  const extra = defender('Third');
  for (const p of [first.a, second.a, extra]) destination.players.set(p.id, p);
  await destination.join(extra);
  assert.equal(destination.room.info().joinable, true);
  const candidates = [
    [first, captain],
    [second, visitor],
  ] as const;
  const results = await Promise.allSettled(
    candidates.map(([old, connection]) =>
      destination.room.onJoin(socket().client, {
        ...destination.ticket(old.a),
        from: { room: old.room.roomId, seat: connection.client.sessionId },
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  for (const [i, result] of results.entries()) {
    const [old, connection] = candidates[i];
    if (result.status === 'rejected') {
      assert.match(String(result.reason), /full/);
      assert.equal(active.get(old.a.id), old.room);
      assert.equal(old.room.members.get(old.a.id)?.client, connection.client);
    } else {
      assert.equal(active.get(old.a.id), destination.room);
      assert.equal(old.room.members.size, 0);
      assert.throws(() => old.room.checkEntry(old.ticket(old.a), { friends: [], blocked: [] }), /expired/);
    }
  }
  assert.equal(destination.room.info().joinable, false);
  assert.equal(destination.room.info().size, destination.room.info().limit);
});

void test('leaving a mission closes its listing to that player without granting another starting budget', async (t) => {
  const { room, join, a, b, ticket } = harness(t, 0);
  const leader = await join(a);
  const guest = await join(b);
  room.onLeave(guest.client, CloseCode.CONSENTED);
  assert.equal(leader.last<Party>('party').reconnecting, undefined);
  assert.equal(room.info(b.id).joinable, false);
  assert.equal(room.info(randomUUID()).joinable, true);
  assert.throws(() => room.checkEntry(ticket(b), { friends: [], blocked: [] }), /left this mission/);
  await assert.rejects(join(b), /left this mission/);
  assert.equal(room.info().size, 1);
});

void test('a wave starting during a switch keeps the player and towers with the active mission', async (t) => {
  const old = harness(t, 0),
    target = harness(t);
  const captain = await old.join(old.a);
  await target.join(target.a);
  target.players.set(old.a.id, old.a);
  const incoming = target.room.onJoin(socket().client, {
    ...target.ticket(old.a),
    from: { room: old.room.roomId, seat: captain.client.sessionId },
  });
  old.action(captain, { type: 'place', x: 5, y: 0, z: 19, yaw: 0, slot: 0 });
  old.action(captain, { type: 'ready', wave: 1, choice: true });
  old.tick(1);
  await assert.rejects(incoming, /Finish/);
  old.tick(2);
  assert.equal(captain.last<Snapshot>('s').towers.length, 1);
  assert.equal(captain.last<Snapshot>('s').phase, 'combat');
  assert.equal(active.get(old.a.id), old.room);
  assert.equal(target.room.info().size, 1);
});

void test('re-entry binds the same authenticated player and repairs only the reconnecting streams', async (t) => {
  const { room, a, b, join, ticket, send, tick } = harness(t);
  const headers = { headers: new Headers() } as Parameters<Siege['onAuth']>[2];
  const first = await join(a),
    second = await join(b);
  assert.deepEqual(await room.onAuth(first.client, ticket(a), headers), { player: a.id });
  assert.equal(await room.onAuth(first.client, ticket(b), headers), false);
  assert.equal(await room.onAuth(first.client, { ...ticket(a), expires: 1 }, headers), false);
  await assert.rejects(join(a), /active connection/);
  tick(2);
  for (const target of [first, second]) {
    assert.ok(target.last('s'));
    assert.ok(target.last('p'));
    assert.ok(!JSON.stringify(target.last('party')).includes(a.items[0].id));
    assert.ok(!JSON.stringify(target.last('s')).includes(a.items[0].id));
    target.reset();
  }
  for (let i = 0; i < 30; i++) send(first, 'resync');
  tick(4);
  assert.equal(first.all('s').length, 1);
  assert.equal(first.all('p').length, 1);
  assert.equal(first.all('party').length, 1);
  assert.equal(second.all('d').length, 1);
  assert.equal(second.all('party').length, 0);
  assert.equal(second.all('s').length, 0);
  assert.equal(second.all('p').length, 0);
  room.onLeave(first.client, CloseCode.WITH_ERROR);
  assert.equal(active.get(a.id), room);
  const held = second.last<Party>('party').reconnecting!;
  assert.deepEqual(
    held.map((r) => r.id),
    [a.id],
  );
  assert.ok(held[0].remainingMs > 0 && held[0].remainingMs <= reconnectGraceMs);
  assert.ok(!('reconnecting' in room.info()));
  const restored = await join(a);
  assert.equal(second.last<Party>('party').reconnecting, undefined);
  room.onLeave(first.client, CloseCode.CONSENTED);
  send(first, 'chat', 'delayed packet');
  send(first, 'voice', true);
  send(first, 'propose', { mode: 0, map: 0, difficulty: 0, modifiers: [] });
  assert.equal(second.all('chat').length, 0);
  assert.deepEqual(second.last<Party>('party').voice, []);
  assert.equal(second.last<Party>('party').proposal, undefined);
  assert.equal(room.members.get(a.id)?.client, restored.client);
  tick(6);
  assert.ok(restored.last('s'));
  assert.ok(restored.last('p'));
  assert.equal(restored.all('q').length, 0);
  assert.equal(restored.last<Profile>('profile').id, a.id);
});

void test('one boss kill gives each defender a private pile even at the same spot', async (t) => {
  const { room, a, b, join, tick, action, send } = harness(t, 0, async (id, r) => {
    const player = id === a.id ? a : b;
    applyReward(player, r, { ...source(), uuid: randomUUID });
    return player;
  });
  // Legacy auto-loot preferences must never collect on a player's behalf.
  a.pickup = 0;
  b.pickup = 8;
  const first = await join(a);
  const second = await join(b);
  for (const client of [first, second]) action(client, { type: 'ready', wave: 1, choice: true });
  tick(1);
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  const killer = arena.members.get(a.id)!;
  const boss = spawn(arena, -1, 0, 0, false, killer.view);
  arena.world.bossIntro = 0;
  boss.view.phase = 3;
  boss.view.hp = 1;
  hit(arena, originAttack(killer, 'weapon', { id: 0 }, 0, killer.view), boss, 50);
  tick(2);
  await turn();
  const manual = second.last<PrivateState>('p');
  assert.equal(manual.prompt, 'Collect loot');
  for (const { drops } of [manual, first.last<PrivateState>('p')]) {
    const ordinary = drops.filter(({ loot }) => !loot.roll?.signature);
    assert.equal(ordinary.length, economy.boss.count);
    assert.ok(ordinary.every(({ loot }) => loot.source === 'boss' && loot.minimum === 2));
    assert.equal(drops.filter(({ loot }) => loot.boss === 0).length, 1);
  }
  const drop = manual.drops[0].loot;
  const own = first.last<PrivateState>('p').drops[0].loot.id;
  assert.notEqual(own, drop.id);
  assert.equal(
    a.items.some((item) => item.sourceDrop),
    false,
  );
  assert.equal(first.all('receipt').length, 0);
  assert.equal(first.last<PrivateState>('p').drops[0].loot.id, own);
  assert.equal(second.all('receipt').length, 0);
  action(first, { type: 'claim', id: drop.id });
  assert.match(first.last<string>('reject'), /unavailable/);
  action(first, { type: 'claim', id: own });
  send(second, 'i', { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, interact: true, pickupId: drop.id });
  tick(3);
  await turn();
  tick(4);
  action(second, { type: 'claim', id: drop.id });
  assert.match(second.last<string>('reject'), /unavailable/);
  assert.deepEqual(
    b.items.flatMap((item) => item.sourceDrop ?? []),
    [drop.id],
  );
  assert.equal(first.all('receipt').length, 1);
  assert.equal(second.all('receipt').length, 1);
  assert.ok(!JSON.stringify(first.packets).includes(drop.id));
  assert.ok(!JSON.stringify(second.packets).includes(own));
});

void test('a dropped connection restores private loot and only the protected roll survives expiry', async (t) => {
  const receipts: Reward[] = [];
  const { room, a, b, join, tick, action, settlements } = harness(t, 6, async (id, r) => {
    const player = id === a.id ? a : b;
    receipts.push(r);
    applyReward(player, r, { ...source(), uuid: randomUUID });
    return player;
  });
  a.bests['0-0-0'] = b.bests['0-0-0'] = 601;
  a.salvage = 3;
  const first = await join(a),
    peer = await join(b);

  // Place fixture drops on the server. All subsequent commands, re-entry and
  // settlement go through the room, mission, queue and progression code.
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  const owner = arena.members.get(a.id)!;
  const { x, y, z } = owner.view;
  const keep = { ...rollLoot(arena, owner), seed: 7 },
    held = rollLoot(arena, owner),
    ground = rollLoot(arena, owner);
  owner.data.drops.push({ x, y, z, loot: keep }, { x, y, z, loot: held }, { x: x + 7, y, z, loot: ground });
  action(peer, { type: 'claim', id: keep.id });
  assert.match(peer.last<string>('reject'), /unavailable/);
  for (const loot of [held, keep]) {
    action(first, { type: 'claim', id: loot.id });
    action(first, { type: 'protect', id: loot.id });
  }
  tick(2);
  assert.equal(first.last<PrivateState>('p').protectedId, keep.id);
  room.onLeave(first.client, CloseCode.WITH_ERROR);
  tick(4);
  const restored = await join(a);
  tick(6);
  assert.equal(receipts.length, 0);
  const state = restored.last<PrivateState>('p');
  assert.equal(state.protectedId, keep.id);
  assert.deepEqual(
    state.risk.map((item) => item.id),
    [held.id, keep.id],
  );
  assert.deepEqual(
    state.drops.map((drop) => drop.loot.id),
    [ground.id],
  );
  room.onLeave(restored.client, CloseCode.WITH_ERROR);
  room.members.get(a.id)!.expires = Date.now() - 1;
  tick(8);
  tick(10);
  await settlements.wait(a.id, a.realm);
  assert.equal(room.members.has(a.id), false);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].result, 'leave');
  assert.equal(receipts[0].protectedId, keep.id);
  assert.deepEqual(receipts[0].loot, [keep]);
  assert.deepEqual(
    a.items.flatMap((item) => item.sourceDrop ?? []),
    [keep.id],
  );
  for (const loot of [keep, held, ground]) assert.ok(!JSON.stringify(peer.packets).includes(loot.id));
});

void test('expired seats cannot rejoin before the next tick and a failed profile read stays private', async (t) => {
  const { room, a, b, join, store } = harness(t);
  await join(a);
  const guest = await join(b);
  room.onLeave(guest.client, CloseCode.WITH_ERROR);
  room.members.get(b.id)!.expires = Date.now() - 1;
  await assert.rejects(join(b), /reservation expired/);
  assert.equal(active.has(b.id), false);
  assert.equal(room.members.has(b.id), false);
  const failed = t.mock.method(store, 'profile', async () => {
    throw Error('query failed ' + JSON.stringify(b.items));
  });
  await assert.rejects(join(b), { message: 'Could not load this character. Try again shortly.' });
  assert.equal(active.has(b.id), false);
  failed.mock.restore();
  await join(b);
  assert.equal(active.get(b.id), room);
});

void test('private invitations expire even between ticks and fresh links preserve the existing party', async (t) => {
  const { room, a, b, join, tick } = harness(t);
  const first = await join(a);
  const expired = room.invite;
  const future = Date.now() + 31 * 60_000;
  t.mock.method(Date, 'now', () => future);
  await assert.rejects(join(b, expired), /current invitation/);
  tick(2);
  const next = first.last<Party>('party').invite;
  assert.notEqual(next, expired);
  await assert.rejects(join(b, expired), /current invitation/);
  const second = await join(b, next);
  assert.equal(second.last<Party>('party').leader, a.id);
  assert.equal(room.members.size, 2);
});

void test('blocking removes existing voice peers in both directions and isolates signals, chat and home', async (t) => {
  const { room, a, b, join, send } = harness(t);
  const first = await join(a),
    second = await join(b);
  send(first, 'voice', true);
  send(second, 'voice', true);
  assert.deepEqual(first.last<Party>('party').voice, [a.id, b.id]);
  const before = first.all('party').length;
  send(first, 'voice', true);
  assert.equal(first.all('party').length, before);
  send(first, 'signal', { to: b.id, description: { type: 'offer', sdp: 'offer' } });
  assert.equal(second.all('signal').length, 1);
  room.updateBlocks(a.id, [b.id]);
  assert.deepEqual(first.last<Party>('party').voice, [a.id]);
  assert.deepEqual(second.last<Party>('party').voice, [b.id]);
  assert.equal(second.last<Party>('party').home, undefined);
  send(first, 'signal', { to: b.id, candidate: { candidate: 'candidate' } });
  send(second, 'signal', { to: a.id, candidate: { candidate: 'candidate' } });
  send(first, 'chat', 'from A');
  send(second, 'chat', 'from B');
  assert.equal(second.all('signal').length, 1);
  assert.equal(first.all('signal').length, 0);
  assert.equal(first.all('chat').length, 1);
  assert.equal(second.all('chat').length, 1);
  const invitation = room.invite;
  room.onLeave(first.client, CloseCode.CONSENTED);
  assert.equal(second.last<Party>('party').home?.id, b.id);
  assert.notEqual(room.invite, invitation);
  await assert.rejects(join(a, invitation), /invitation/);
});

void test('live renames update the current roster, headquarters owner and chat without regressing on stale responses', async (t) => {
  const { room, a, b, join, tick, send } = harness(t);
  const owner = await join(a),
    visitor = await join(b);
  const updated = { ...a, name: 'Juniper', revision: a.revision + 1 };
  room.refresh(updated);
  room.refresh(a);
  tick(2);
  assert.equal(visitor.last<Party>('party').host, updated.name);
  assert.equal(visitor.last<Party>('party').home?.name, updated.name);
  assert.equal(visitor.last<Snapshot>('s').players.find((player) => player.id === a.id)?.name, updated.name);
  send(owner, 'chat', 'Welcome');
  assert.equal(visitor.last<{ name: string }>('chat').name, updated.name);
  room.onLeave(owner.client, CloseCode.WITH_ERROR);
  const reconnected = await join(a);
  tick(4);
  assert.equal(
    reconnected.last<Snapshot>('s').players.find((player) => player.id === a.id)?.name,
    updated.name,
  );
  assert.equal(reconnected.last<Party>('party').home?.name, updated.name);
});

void test('a party member may propose travel but only the leader can change scaling', async (t) => {
  const { room, a, b, join, send } = harness(t);
  const owner = await join(a),
    visitor = await join(b);
  const mission = { mode: 0, map: 0, difficulty: 0, modifiers: [] };
  const home = { ...mission, mode: 7, map: 10 };
  send(visitor, 'propose', { ...mission, scaling: 'sync' });
  assert.match(visitor.last<string>('reject'), /leader can change level scaling/);
  assert.equal(owner.last<Party>('party').proposal, undefined);
  send(visitor, 'propose', { ...mission, scaling: 'open' });
  assert.equal(owner.last<Party>('party').proposal?.by, b.id);
  send(owner, 'vote', false);
  send(owner, 'propose', { ...mission, scaling: 'mentor' });
  send(visitor, 'vote', true);
  await turn();
  assert.equal(room.info().choice.scaling, 'mentor');
  for (const choice of [home, { ...home, scaling: 'open' }, { ...mission, scaling: 'sync' }]) {
    visitor.reset();
    send(visitor, 'propose', choice);
    assert.match(visitor.last<string>('reject'), /leader can change level scaling/);
    assert.equal(owner.last<Party>('party').proposal, undefined);
  }
  send(visitor, 'propose', { ...home, scaling: 'mentor' });
  send(owner, 'vote', true);
  await turn();
  assert.equal(room.info().choice.mode, 7);
  assert.equal(room.info().choice.scaling, 'mentor');
  room.onLeave(owner.client, CloseCode.CONSENTED);
  send(visitor, 'propose', { ...mission, scaling: 'sync' });
  await turn();
  assert.equal(room.info().leader, b.id);
  assert.equal(room.info().choice.scaling, 'sync');
});

void test('a previously opened vote cannot replace a mission once the wave has started', async (t) => {
  const { room, a, b, join, send, tick, action } = harness(t, 0);
  const first = await join(a),
    second = await join(b);
  tick(2);
  send(first, 'propose', { mode: 7, map: 10, difficulty: 0, modifiers: [] });
  assert.ok(first.last<Party>('party').proposal);
  for (const client of [first, second]) action(client, { type: 'ready', wave: 1, choice: true });
  tick(3); // Authoritative combat has started between outgoing deltas.
  send(second, 'vote', true);
  await turn();
  tick(4);
  assert.equal(room.info().choice.mode, 0);
  assert.equal(room.info().phase, 'combat');
  assert.equal(first.last<Party>('party').proposal, undefined);
});

void test('the roster is revalidated after every vote and the party can recover from a cancelled trip', async (t) => {
  const { room, a, b, join, send, tick } = harness(t);
  const first = await join(a),
    second = await join(b);
  tick(2);
  const choice = { mode: 0, map: 0, difficulty: 0, modifiers: [] };
  send(first, 'propose', choice);
  send(second, 'vote', true);
  room.onLeave(second.client, CloseCode.CONSENTED);
  await turn();
  assert.equal(room.info().choice.mode, 7);
  assert.equal(first.last<Party>('party').proposal, undefined);
  assert.match(first.last<string>('reject'), /Try a new vote/);
  send(first, 'propose', choice);
  await turn();
  tick(4);
  assert.equal(room.info().choice.mode, 0);
  assert.equal(first.last<Party>('party').home, undefined);
  assert.equal(first.all('p').length, 2);
  assert.equal(first.all('s').length, 2);
});

void test('pending loot is not advertised as secured while live interaction still reaches its owner', async (t) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { a, b, join, tick, send, action, config } = harness(t, 7, async () => {
    await wait;
    return { ...a, revision: a.revision + 1 };
  });
  const first = await join(a),
    second = await join(b);
  tick(2);
  const before = first.last<PrivateState>('p');
  const roll = reward(a, { config, key: 'delayed' });
  const pending = [roll];
  t.mock.method(Mission.prototype, 'drainRewards', () => pending.splice(0));
  const read = Mission.prototype.privateState;
  t.mock.method(Mission.prototype, 'privateState', function (this: Mission, id: string) {
    const state = read.call(this, id);
    if (id === a.id) {
      state.banked.push(...roll.loot);
      state.secured!.gold += roll.gold;
    }
    return state;
  });
  action(first, { type: 'visit', facility: 9 });
  send(first, 'i', { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, interact: true });
  tick(4);
  const during = applyPrivateDelta(before, first.last<PrivatePatch>('q'));
  release();
  await turn();
  assert.equal(during.talkingTo, 9);
  assert.equal(during.secured?.gold, before.secured?.gold);
  assert.deepEqual(during.banked, before.banked);
  assert.equal(first.all('receipt').length, 0);
  tick(6);
  const after = applyPrivateDelta(during, first.last<PrivatePatch>('q'));
  assert.equal(after.secured?.gold, roll.gold);
  assert.equal(after.banked[0].id, roll.loot[0].id);
  assert.equal(first.all('receipt').length, 1);
  assert.equal(second.all('receipt').length, 0);
  assert.ok(!JSON.stringify(second.packets).includes(roll.loot[0].id));
});

void test('a transport failure retries only delivery and preserves the committed receipt order', async (t) => {
  const committed: string[] = [];
  const { room, a, join, tick, config } = harness(t, 0, async (id, r) => {
    committed.push(r.key);
    return { ...a, id, revision: a.revision + committed.length };
  });
  const target = await join(a);
  tick(2);
  target.reset();
  const batch = ['one', 'two'].map((key) => reward(a, { config, key }));
  t.mock.method(Mission.prototype, 'drainRewards', () => batch.splice(0));
  const failures = metrics.deliveryFailures;
  target.fail.add('profile');
  tick(3);
  await turn();
  tick(4);
  assert.deepEqual(committed, ['one', 'two']);
  assert.equal(metrics.deliveryFailures, failures + 1);
  assert.equal(target.all('receipt').length, 0);
  tick(6);
  assert.equal(target.all('profile').length, 1);
  assert.equal(target.last<Profile>('profile').revision, a.revision + 2);
  assert.deepEqual(
    target.all('receipt').map((entry) => (entry.body as { key: string }).key),
    ['one', 'two'],
  );
  assert.equal(committed.length, 2);
  assert.equal(room.info().size, 1);
});

void test('a committed reward shows the new level to the party, but never before it is saved', async (t) => {
  let save = () => {};
  const saved = new Promise<void>((resolve) => (save = resolve));
  t.after(() => save());
  const { a, b, join, tick, config } = harness(t, 0, async (_id, r) => {
    await saved;
    const next = structuredClone(a);
    applyReward(next, r, source());
    next.revision++;
    return next;
  });
  await join(a);
  const mate = await join(b);
  tick(2);
  const batch = [reward(a, { config, xp: 250 })];
  t.mock.method(Mission.prototype, 'drainRewards', () => batch.splice(0));
  let frame = 0;
  const shown = () => {
    mate.reset();
    // Every 300th tick sends a full frame.
    tick((frame += 300));
    return mate.last<Snapshot>('s').players.find((p) => p.id === a.id)!;
  };
  assert.equal(shown().deck[0].level, 1);
  assert.equal(shown().rise, undefined);
  save();
  for (let i = 0; i < 4; i++) await turn();
  const risen = shown();
  assert.equal(risen.deck[0].level, 3);
  assert.deepEqual(risen.rise?.gains, [{ hero: a.heroes[0].id, from: 1, to: 3 }]);
});

void test('a slow connection skips stale updates and resumes from one full frame', async (t) => {
  const { a, b, join, tick } = harness(t, 7);
  const slow = await join(a),
    quick = await join(b);
  const ref = { bufferedAmount: 0, on() {}, off() {} };
  Object.assign(slow.client, { ref });
  tick(2);
  slow.reset();
  quick.reset();
  const withheld = metrics.congested;
  ref.bufferedAmount = 100_000;
  tick(4);
  // Partly drained is still behind. Wait for the queue to clear.
  ref.bufferedAmount = 20_000;
  tick(6);
  assert.equal(slow.packets.filter((packet) => 'sdpq'.includes(packet.kind)).length, 0);
  assert.equal(quick.all('d').length, 2, 'other viewers keep their own pace');
  assert.equal(metrics.congested, withheld + 2);
  ref.bufferedAmount = 0;
  tick(8);
  assert.equal(slow.all('s').length, 1);
  assert.equal(slow.all('p').length, 1);
  tick(10);
  assert.equal(slow.all('d').length, 1);
  assert.equal(quick.all('d').length, 4);
});

void test('a full frame larger than the limit does not count as falling behind', async (t) => {
  const { a, join, tick } = harness(t, 7);
  const { client, reset, all } = await join(a);
  const ref = { bufferedAmount: 0, on() {}, off() {} };
  Object.assign(client, { ref });
  // Pretend the crowd's full frame weighs 150 KB and leaves over several updates.
  const send = client.sendBytes.bind(client);
  t.mock.method(client, 'sendBytes', (type: string, bytes: Uint8Array) => {
    send(type, bytes);
    if (type === 's') Object.defineProperty(bytes, 'byteLength', { value: 150_000 });
  });
  tick(2);
  ref.bufferedAmount = 300_000;
  tick(4);
  ref.bufferedAmount = 0;
  reset();
  tick(6);
  assert.equal(all('s').length, 1);
  ref.bufferedAmount = 145_000;
  tick(8);
  ref.bufferedAmount = 75_000;
  tick(10);
  assert.equal(all('d').length, 2, 'updates keep following the full frame');
  assert.equal(all('s').length, 1);
  ref.bufferedAmount = 0;
  tick(12);
  ref.bufferedAmount = 100_000;
  tick(14);
  assert.equal(all('d').length, 3, 'a later queue is lag again');
});

void test('shutdown finalizes connected and reserved seats once, then waits for their writes', async (t) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const wrote: string[] = [];
  const { room, a, b, join, config, settlements } = harness(t, 0, async (id) => {
    await wait;
    wrote.push(id);
    return id === a.id ? a : b;
  });
  const first = await join(a),
    second = await join(b);
  const pending: Reward[] = [];
  const leave = Mission.prototype.leave;
  t.mock.method(Mission.prototype, 'leave', function (this: Mission, id: string) {
    leave.call(this, id);
    pending.push(reward(id === a.id ? a : b, { config, result: 'leave' }));
  });
  t.mock.method(Mission.prototype, 'drainRewards', () => pending.splice(0));
  room.onLeave(first.client, CloseCode.WITH_ERROR);
  room.onLeave(second.client, CloseCode.SERVER_SHUTDOWN);
  let disposed = false,
    fresh = false;
  const disposing = room.onDispose().then(() => {
    disposed = true;
  });
  const reading = settlements.wait(a.id, a.realm).then(() => {
    fresh = true;
  });
  await turn();
  assert.equal(disposed, false);
  assert.equal(fresh, false);
  assert.equal(active.has(a.id), false);
  assert.equal(active.has(b.id), false);
  release();
  await Promise.all([disposing, reading]);
  assert.equal(fresh, true);
  assert.equal(disposed, true);
  assert.deepEqual(wrote.sort(), [a.id, b.id].sort());
});

void test('merchant and blacksmith approval is limited to the active NPC and the current realm', async (t) => {
  const { room, a, join, action, send, tick } = harness(t);
  const player = await join(a);
  tick(2);
  const smith = () => requireStation(a.id, a.realm, 'act', { type: 'craft', op: 'upgrade' });
  const shop = () => requireStation(a.id, a.realm, 'act', { type: 'buy' });
  assert.throws(smith, /blacksmith/);
  assert.throws(shop, /merchant/);
  for (const type of ['favorite', 'equip', 'socket', 'rune', 'hatch', 'pet', 'skills'])
    requireStation(a.id, a.realm, 'act', { type });
  for (const type of ['trade', 'offer', 'confirm', 'cancel', 'message', 'block', 'remove'])
    requireStation(a.id, a.realm, 'social', { type });
  requireStation(a.id, a.realm, 'act', { type: 'craft', op: 'salvage' });
  const enter = (facility: number, seq: number) => {
    action(player, { type: 'visit', facility });
    send(player, 'i', { seq, x: 0, z: 0, pitch: 0, yaw: 0, interact: true });
    tick(seq * 2 + 2);
  };
  enter(1, 1);
  assert.equal(room.talkingTo(a.id, a.realm), 1);
  smith();
  requireStation(a.id, a.realm, 'act', { type: 'lock' });
  assert.throws(shop, /merchant/);
  assert.throws(() => requireStation(a.id, 'seasonal', 'act', { type: 'lock' }), /blacksmith/);
  const initial = player.last<PrivateState>('p');
  assert.equal(applyPrivateDelta(initial, player.last<PrivatePatch>('q')).talkingTo, 1);
  send(player, 'i', { seq: 2, x: 0, z: 0, pitch: 0, yaw: 0 });
  tick(6);
  enter(9, 3);
  assert.equal(room.talkingTo(a.id, a.realm), 9);
  assert.throws(smith, /blacksmith/);
  shop();
  for (const type of ['list', 'order', 'purchase', 'withdraw', 'bid'])
    requireStation(a.id, a.realm, 'social', { type });
  room.onLeave(player.client, CloseCode.WITH_ERROR);
  assert.throws(shop, /merchant/);
});

void test('a party leader cannot bring an uncleared player through a vote or an invitation', async (t) => {
  const { room, a, b, join, send } = harness(t);
  a.bests['0-0-5'] = 710;
  const first = await join(a),
    guest = await join(b);
  const choice = { mode: 2, map: 0, difficulty: 0, modifiers: [] };
  assert.deepEqual(first.last<Party>('party').campaign?.cleared, []);
  send(first, 'propose', choice);
  assert.match(first.last<string>('reject'), /Emberfall Keep in Campaign/);
  assert.equal(room.host.config.mode, 7);
  send(guest, 'propose', { ...choice, map: 1, mode: 0 });
  assert.match(guest.last<string>('reject'), /Emberfall Keep in Campaign/);
  room.onLeave(guest.client, CloseCode.CONSENTED);
  send(first, 'propose', choice);
  await turn();
  assert.equal(room.host.config.mode, 2);
  await assert.rejects(join(b), /Emberfall Keep in Campaign/);
  assert.equal(active.has(b.id), false);
  b.bests['0-0-0'] = 561;
  await join(b);
  assert.deepEqual(first.last<Party>('party').campaign?.cleared, [0]);
  assert.ok(!('campaign' in room.info()));
});
void test('fresh private parties may vote for any indoor map and rejoin without Campaign credit', async (t) => {
  const challenge = { mode: indoorSiege, difficulty: 0, modifiers: [] };
  assert.throws(() => validateChoice({ ...challenge, map: indoorMaps.length }));
  for (const [map, site] of indoorMaps.entries()) {
    const { room, a, b, join, send, tick } = harness(t);
    const first = await join(a),
      guest = await join(b);
    const choice = { ...challenge, map };
    assert.equal(validateChoice(choice).map, map);
    send(guest, 'propose', choice);
    assert.equal(first.last<Party>('party').proposal?.choice.map, map);
    send(first, 'vote', true);
    await turn();
    assert.equal(room.info().choice.mode, indoorSiege);
    assert.equal(room.info().choice.map, map);
    tick(2);
    const world = first.last<Snapshot>('s');
    assert.equal(world.waves, 4);
    assert.equal(world.objectives.length, site.objectives);
    assert.deepEqual(guest.last<Party>('party').campaign?.cleared, []);
    room.onLeave(guest.client, CloseCode.WITH_ERROR);
    const back = await join(b);
    tick(4);
    const resumed = back.last<Snapshot>('s');
    assert.equal(resumed.config.mode, indoorSiege);
    assert.equal(resumed.map, map);
    assert.equal(resumed.config.runId, world.config.runId);
    assert.deepEqual(back.last<Party>('party').campaign?.available, [0]);
  }
});

void test('travel rechecks every saved campaign victory after the last vote', async (t) => {
  const { room, a, b, join, send } = harness(t);
  a.bests['0-0-1'] = b.bests['0-0-0'] = 512;
  const first = await join(a),
    second = await join(b);
  send(first, 'propose', { mode: 0, map: 1, difficulty: 0, modifiers: [] });
  assert.ok(second.last<Party>('party').proposal);
  b.bests = {};
  b.revision++;
  send(second, 'vote', true);
  await turn();
  assert.equal(room.host.config.mode, 7);
  assert.match(first.last<string>('reject'), /Campaign/);
});

void test('the last saved Campaign victory opens travel without a reconnect or an extra vote', async (t) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { a, b, join, tick, config } = harness(t, 0, async (id, r) => {
    if (id === b.id) await wait;
    const updated = structuredClone(id === a.id ? a : b);
    applyReward(updated, r, { ...source(), uuid: randomUUID });
    return updated;
  });
  const first = await join(a),
    second = await join(b);
  tick(2);
  const pending = [a, b].map((p) => reward(p, { config, key: randomUUID(), loot: [] }));
  t.mock.method(Mission.prototype, 'drainRewards', () => pending.splice(0));
  try {
    tick(3);
    await turn();
    tick(6);
    assert.deepEqual(first.last<Party>('party').campaign, { cleared: [], available: [0] });
    assert.equal(first.all('receipt').length, 1);
    assert.equal(second.all('receipt').length, 0);
  } finally {
    release();
  }
  await turn();
  tick(8);
  for (const client of [first, second]) {
    assert.deepEqual(client.last<Party>('party').campaign, { cleared: [0], available: [0, 1] });
    assert.equal(client.all('receipt').length, 1);
  }
});

void test('a visitor only collides with furnishings they can see', async (t) => {
  const { room, a, b, join, tick, send } = harness(t);
  a.home.decor.push({ id: randomUUID(), kind: 4, variant: 0, x: -1.7, y: 0, z: -6, yaw: 0 });
  await join(a);
  const visitor = await join(b);
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  const hero = arena.members.get(b.id)!.view;
  let seq = 0;
  function walk(n: number) {
    for (let i = 0; i < n; i++) {
      send(visitor, 'i', { seq: ++seq, x: 0, z: 1, yaw: 0, pitch: 0 });
      tick(seq);
    }
  }
  walk(20);
  assert.ok(hero.z > -7 && hero.z < -6.8, String(hero.z));
  room.updateBlocks(a.id, [b.id]);
  assert.equal(visitor.last<Party>('party').home, undefined);
  walk(10);
  assert.ok(hero.z > -6);
});

void test('drain cancels outstanding votes, admission and travel racing profile loads', async (t) => {
  const { room, a, b, join, maintenance, send, tick } = harness(t);
  const first = await join(a);
  const pending = join(b);
  maintenance.draining = true;
  await assert.rejects(pending, /unavailable/);
  maintenance.draining = false;
  const second = await join(b);
  const mission = { mode: 0, map: 0, difficulty: 0, modifiers: [] };
  send(first, 'propose', mission);
  maintenance.draining = true;
  tick(2);
  assert.equal(first.last<Party>('party').proposal, undefined);
  send(second, 'vote', true);
  send(first, 'propose', mission);
  assert.match(first.last<string>('reject'), /Update pending/);
  maintenance.draining = false;
  tick(4);
  send(first, 'propose', mission);
  send(second, 'vote', true);
  maintenance.draining = true;
  tick(6);
  maintenance.draining = false;
  tick(8);
  await turn();
  assert.equal(room.info().choice.mode, 7);
  assert.equal(first.last<Party>('party').maintenance, undefined);
  send(first, 'propose', mission);
  send(second, 'vote', true);
  await turn();
  assert.equal(room.info().choice.mode, 0);
});

void test('drain pauses first-wave ready votes and automatic starts but allows safe return', async (t) => {
  const { room, a, join, maintenance, tick, send, action } = harness(t, 0);
  const first = await join(a);
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  arena.world.remaining = 1;
  action(first, { type: 'ready', wave: 1, choice: true });
  maintenance.draining = true;
  tick(2);
  action(first, { type: 'ready', wave: 1, choice: true });
  assert.match(first.last<string>('reject'), /Update pending/);
  assert.equal(room.info().phase, 'prep');
  send(first, 'propose', { mode: 7, map: 10, difficulty: 0, modifiers: [] });
  await turn();
  assert.equal(room.info().choice.mode, 7);
});

void test('AFK headquarters respects grace, disconnected seats and outstanding saves', async (t) => {
  const { room, a, b, join, maintenance, tick, settlements } = harness(t);
  const first = await join(a);
  room.onLeave((await join(b)).client, CloseCode.WITH_ERROR);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const close = t.mock.method(room, 'disconnect', async () => room.onDispose());
  maintenance.draining = true;
  tick(2);
  assert.equal(first.last<Party>('party').maintenance?.seconds, 60);
  now += 59999;
  tick(4);
  assert.equal(close.mock.callCount(), 0);
  now++;
  maintenance.writing = true;
  tick(6);
  maintenance.writing = false;
  const blocked = t.mock.method(settlements, 'blocked', (id: string) => id === b.id);
  tick(8);
  assert.equal(close.mock.callCount(), 0);
  blocked.mock.restore();
  tick(10);
  await turn();
  assert.equal(close.mock.callCount(), 1);
  assert.ok(!active.has(a.id) && !active.has(b.id));
});

void test('combat retains reconnect during drain and starts grace only after the terminal grant', async (t) => {
  const saved: Reward[] = [];
  const { room, a, join, maintenance, tick, action } = harness(t, 0, async (_, grant) => {
    saved.push(grant);
    return a;
  });
  const first = await join(a);
  action(first, { type: 'ready', wave: 1, choice: true });
  tick(2);
  assert.equal(room.info().phase, 'combat');
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  maintenance.draining = true;
  tick(4);
  room.onLeave(first.client, CloseCode.WITH_ERROR);
  now += 61000;
  tick(6);
  const restored = await join(a);
  assert.deepEqual(restored.last<Party>('party').maintenance, { seconds: undefined });
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  arena.world.objectives[0].hp = 0;
  tick(8);
  await turn();
  tick(10);
  tick(12);
  assert.equal(room.info().phase, 'defeat');
  assert.equal(restored.last<Party>('party').maintenance?.seconds, 60);
  assert.deepEqual(
    saved.map((g) => g.result),
    ['defeat'],
  );
  await room.onDispose();
  assert.equal(saved.length, 1);
});

void test('a disconnect while victory saves preserves the grant, clears readiness and permits equipment on return', async (t) => {
  const grants: Reward[] = [];
  let release!: () => void;
  const saving = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { room, a, b, players, join, action, tick } = harness(t, 0, async (id, grant) => {
    if (id === a.id) await saving;
    const p = players.get(id)!;
    grants.push(grant);
    applyReward(p, grant, { ...source(), uuid: randomUUID });
    return p;
  });
  const first = await join(a),
    second = await join(b);
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  const w = arena.world;
  w.phase = 'combat';
  w.wave = w.waves;
  arena.queue.length = 0;
  tick(2);
  const ready = { type: 'ready', phase: 'postmatch', wave: w.wave, choice: true };
  try {
    assert.equal(w.phase, 'postmatch');
    assert.equal(room.info().joinable, false);
    const late = defender('Late');
    players.set(late.id, late);
    await assert.rejects(join(late), /unavailable/);
    action(first, ready);
    assert.ok(w.remaining > 0);
    room.onLeave(first.client, CloseCode.WITH_ERROR);
    assert.equal(w.remaining, -1);
    assert.equal(room.canEquipAfterVictory(a.id), false);
  } finally {
    release();
  }
  await turn();
  const restored = await join(a);
  tick(4);
  assert.equal(restored.last<Snapshot>('s').phase, 'postmatch');
  assert.equal(restored.all('receipt').length, 1);
  assert.equal(w.players.find((p) => p.id === a.id)?.ready, false);
  assert.equal(room.canEquipAfterVictory(a.id), true);
  const updated = structuredClone(a);
  updated.revision++;
  const gear = updated.heroes[0].gear;
  [gear[0], gear[1]] = [gear[1], gear[0]];
  const previous = arena.members.get(a.id)!.view.deck[0].weapons;
  room.refresh(updated);
  assert.deepEqual(arena.members.get(a.id)!.view.deck[0].weapons, [previous[1], previous[0]]);
  for (const client of [restored, second]) action(client, ready);
  tick(6);
  tick(8);
  assert.equal(w.phase, 'victory');
  assert.equal(room.canEquipAfterVictory(a.id), false);
  assert.equal(grants.length, 2);
  for (const p of [a, b]) {
    const personal = grants.filter((g) => g.playerId === p.id);
    assert.deepEqual(
      personal.map((g) => g.result),
      ['victory'],
    );
    assert.equal(p.items.filter((i) => i.sourceDrop === personal[0].loot[0].id).length, 1);
  }
});

for (const result of ['victory', 'defeat'] as const) {
  void test('the party returns together from ' + result + ' only after unanimous approval', async (t) => {
    const saved: Reward[] = [];
    const { room, config, a, b, join, action, send, tick } = harness(t, 0, async (id, grant) => {
      saved.push(grant);
      return id === a.id ? a : b;
    });
    const leader = await join(a);
    const visitor = await join(b);
    const members = [leader, visitor];
    send(leader, 'privacy', { visibility: 'friends', name: 'Sky Keep' });
    const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
    const w = arena.world;
    w.phase = 'combat';
    w.wave = w.waves;
    arena.queue.length = 0;
    if (result === 'defeat') w.objectives[0].hp = 0;
    tick(2);
    await turn();
    const home = { mode: 7, map: 10, modifiers: [], difficulty: 0, scaling: config.scaling ?? 'open' };
    if (result === 'victory') {
      assert.equal(w.phase, 'postmatch');
      send(leader, 'propose', home);
      assert.match(leader.last<string>('reject'), /Finish/);
      for (const p of members) action(p, { type: 'ready', phase: 'postmatch', wave: w.wave, choice: true });
    }
    tick(4);
    assert.equal(room.info().phase, result);
    send(leader, 'propose', home);
    assert.deepEqual(visitor.last<Party>('party').proposal?.yes, [a.id]);
    send(visitor, 'vote', false);
    assert.equal(leader.last<Party>('party').proposal, undefined);
    assert.equal(room.info().phase, result);
    send(visitor, 'propose', home);
    assert.equal(leader.last<Party>('party').proposal?.by, b.id);
    send(visitor, 'vote', true);
    assert.equal(room.info().phase, result);
    send(leader, 'vote', true);
    send(leader, 'vote', true);
    await turn();
    tick(6);
    assert.equal(room.info().phase, 'fortress');
    assert.equal(room.info().leader, a.id);
    assert.equal(room.info().visibility, 'friends');
    assert.equal(room.info().name, 'Sky Keep');
    assert.equal(room.info().size, 2);
    assert.notEqual(room.host.config.runId, config.runId);
    for (const p of members) {
      assert.equal(p.last<Party>('party').home?.id, a.id);
      assert.equal(p.last<Snapshot>('s').phase, 'fortress');
      assert.equal(p.all('receipt').length, 1);
    }
    assert.deepEqual(
      saved.map((g) => g.result),
      [result, result],
    );
    assert.equal(new Set(saved.map((g) => g.playerId)).size, 2);
  });
}

void test('each reservation keeps its own deadline across roster changes', async (t) => {
  const { room, a, b, join, players, tick } = harness(t);
  const c = defender('Lark');
  players.set(c.id, c);
  const leader = await join(a);
  const second = await join(b);
  const third = await join(c);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  room.onLeave(second.client, CloseCode.WITH_ERROR);
  now += 500;
  room.onLeave(third.client, CloseCode.WITH_ERROR);
  assert.deepEqual(leader.last<Party>('party').reconnecting, [
    { id: b.id, remainingMs: reconnectGraceMs - 500 },
    { id: c.id, remainingMs: reconnectGraceMs },
  ]);
  now += reconnectGraceMs - 500;
  tick(2);
  assert.deepEqual(leader.last<Party>('party').reconnecting, [{ id: c.id, remainingMs: 500 }]);
  await join(c);
  assert.equal(leader.last<Party>('party').reconnecting, undefined);
});

void test('the results roster shows a held seat until reconnection or expiry without advancing combat', async (t) => {
  const { room, a, b, join, tick, send } = harness(t, 0);
  const leader = await join(a);
  const visitor = await join(b);
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  arena.world.phase = 'combat';
  arena.world.objectives[0].hp = 0;
  tick(2);
  await turn();
  tick(4);
  const final = leader.last<Snapshot>('s');
  assert.equal(final.phase, 'defeat');
  leader.reset();
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  room.onLeave(visitor.client, CloseCode.WITH_ERROR);
  tick(6);
  assert.deepEqual(leader.last<Party>('party').reconnecting, [{ id: b.id, remainingMs: reconnectGraceMs }]);
  assert.equal(leader.last<Snapshot>('s')?.players.find((m) => m.id === b.id)?.connected, false);
  assert.equal(arena.tick, final.tick);
  now += 500;
  send(leader, 'privacy', { visibility: 'friends' });
  assert.equal(leader.last<Party>('party').reconnecting?.[0].remainingMs, reconnectGraceMs - 500);
  const restored = await join(b);
  tick(8);
  assert.equal(leader.last<Party>('party').reconnecting, undefined);
  assert.equal(restored.last<Snapshot>('s').players.find((m) => m.id === b.id)?.connected, true);
  room.onLeave(restored.client, CloseCode.WITH_ERROR);
  now += reconnectGraceMs;
  tick(10);
  assert.equal(leader.last<Party>('party').reconnecting, undefined);
  assert.deepEqual(
    leader.last<Snapshot>('s').players.map((m) => m.id),
    [a.id],
  );
  assert.equal(leader.all('receipt').length, 0);
  assert.equal(arena.tick, final.tick);
});

void test('later waves continue through maintenance and victory loot commits once before grace', async (t) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const grants: Reward[] = [];
  const { room, a, join, maintenance, tick, action } = harness(t, 0, async (_, grant) => {
    await wait;
    grants.push(grant);
    applyReward(a, grant, { ...source(), uuid: randomUUID });
    return a;
  });
  const first = await join(a);
  const arena = (room as unknown as { sim: { a: Arena } }).sim.a;
  arena.world.wave = arena.world.waves;
  action(first, { type: 'ready', wave: arena.world.wave, choice: true });
  maintenance.draining = true;
  tick(2);
  assert.equal(room.info().phase, 'combat');
  finish(arena, true);
  tick(4);
  assert.equal(room.info().phase, 'postmatch');
  assert.equal(room.canEquipAfterVictory(a.id), true);
  const pending = first.last<Party>('party').maintenance;
  release();
  await turn();
  assert.equal(pending?.seconds, undefined);
  action(first, { type: 'ready', wave: arena.world.wave, phase: 'postmatch', choice: true });
  tick(6);
  tick(8);
  assert.equal(room.info().phase, 'victory');
  assert.equal(room.canEquipAfterVictory(a.id), false);
  assert.equal(first.last<Party>('party').maintenance?.seconds, 60);
  assert.equal(first.all('receipt').length, 1);
  await room.onDispose();
  assert.equal(grants.length, 1);
  assert.equal(grants[0].result, 'victory');
  const drop = grants[0].loot[0].id;
  assert.equal(a.items.filter((item) => item.sourceDrop === drop).length, 1);
});

void test('a held wave keeps its connection live without repeating the last hits', async (t) => {
  const { a, b, join, action, tick } = harness(t, 0);
  const solo = await join(a);
  action(solo, { type: 'ready', wave: 1, choice: true });
  for (let n = 1; n <= 6; n++) tick(n);
  assert.equal(solo.last<Snapshot>('s').phase, 'combat');
  action(solo, { type: 'pause', paused: true });
  tick(7);
  tick(8);
  assert.equal(solo.last<Patch>('d').fields.set?.paused, true);
  solo.reset();
  for (let n = 9; n <= 60; n++) tick(n);
  assert.equal(solo.all('hits').length, 0);
  const frames = solo.all('d').map((packet) => packet.body as Patch);
  assert.ok(frames.length > 20);
  assert.equal(new Set(frames.map((frame) => frame.from)).size, 1);
  await join(b);
  tick(61);
  tick(62);
  assert.ok(solo.last<Patch>('d').fields.drop?.includes('paused'));
});

void test('playtime counts active connected seats and skips pauses, idling and held seats', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { a, b, room, join, action, send, tick, played } = harness(t, 0);
  const solo = await join(a);
  tick(2);
  let n = 2;
  const hero = (p: Profile) => p.heroes[0].classId;
  const pass = (ms: number) => {
    played.length = 0;
    now += ms;
    tick(++n);
    tick(++n);
    return played.map((entry) => [entry.id, entry.mode, entry.map, entry.hero, entry.ms]);
  };
  assert.deepEqual(pass(1000), [[a.id, 0, 0, hero(a), 1000]]);
  assert.deepEqual(pass(400), []);
  action(solo, { type: 'ready', wave: 1, choice: true });
  for (let i = 0; i < 6; i++) tick(++n);
  action(solo, { type: 'pause', paused: true });
  pass(1000);
  assert.deepEqual(pass(1000), []);
  const other = await join(b);
  pass(1000);
  assert.deepEqual(pass(1000), [
    [a.id, 0, 0, hero(a), 1000],
    [b.id, 0, 0, hero(b), 1000],
  ]);
  const still = { x: 0, z: 0, yaw: 1, pitch: 0 };
  send(other, 'i', { ...still, seq: 1 });
  now += 5 * 60_000;
  send(other, 'i', { ...still, seq: 2 });
  assert.deepEqual(pass(1000), []);
  send(other, 'i', { ...still, yaw: 1.2, seq: 3 });
  assert.deepEqual(pass(1000), [[b.id, 0, 0, hero(b), 1000]]);
  room.onLeave(other.client, 1006);
  assert.deepEqual(pass(1000), []);
});

void test('Open World playtime follows the active biome and excludes nearby parties and held seats', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { room, game, a, b, played, join, action, tick, send } = harness(t);
  const world = new FrontierWorld({ seed: 47213, version: field.version }, randomUUID());
  t.after(() => world.dispose());
  const host: Pick<NonNullable<Service['frontier']>, 'world' | 'prepare' | 'rolls' | 'leave'> = {
    world,
    prepare: async (id) => world.load({ owner: id, name: id, estate: emptyEstate() }),
    rolls: (_id, read) => missionLoot(read),
    leave: (party, id) => world.leave(party, id),
  };
  game.frontier = host as NonNullable<Service['frontier']>;
  const owner = await join(a);
  tick(2);
  action(owner, { type: 'visit', facility: FacilityId.Outskirts });
  send(owner, 'i', { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, interact: true });
  tick(4);
  const mode = ModeId.Frontier;
  send(owner, 'propose', { mode, map: RegionId.EmberfallKeep, difficulty: 0, modifiers: [] });
  await turn();
  assert.equal(room.info().choice.mode, mode);
  world.load({ owner: b.id, name: b.name, estate: emptyEstate() });
  world.join(randomUUID(), b.id, b.name, toLoadout(b), []);
  tick(6);
  let frame = 6;
  function sample(ms = 1000) {
    played.length = 0;
    now += ms;
    tick(++frame);
    tick(++frame);
    return played.slice();
  }
  const seat = { id: a.id, mode, hero: a.heroes[0].classId, ms: 1000 };
  assert.deepEqual(sample(), [{ ...seat, map: 0 }]);
  Object.assign(world.explorers.get(a.id)!.member.view, { x: -480, z: 0 });
  assert.deepEqual(sample(), [{ ...seat, map: 2 }]);
  assert.deepEqual(sample(5 * 60_000), []);
  send(owner, 'i', { seq: 2, x: 0, z: 0, pitch: 0, yaw: 0.5 });
  assert.deepEqual(sample(), [{ ...seat, map: 2 }]);
  room.onLeave(owner.client, 1006);
  assert.deepEqual(sample(), []);
});

void test('the Outskirts gate checks deployment, realm and resident attendance again at the deciding vote', async (t) => {
  const { room, game, a, b, join, action, tick, send } = harness(t);
  const choice = { mode: ModeId.Frontier, map: RegionId.EmberfallKeep, difficulty: 0, modifiers: [] };
  const travel = validateChoice(choice);
  for (const settings of [
    { map: RegionId.Headquarters },
    { difficulty: 1 },
    { modifiers: [0] },
    { scaling: 'sync' },
  ]) {
    assert.throws(() => validateChoice({ ...choice, ...settings }));
  }
  assert.match(worldLock(game, 'eternal', travel), /closed/);
  const direct = (realm: 'seasonal' | 'eternal') => admit(game, 'guest', a.id, realm, { choice });
  await assert.rejects(direct('eternal'), /closed/);
  // A denied proposal must never pre-load a destination or advance either account.
  let attempts = 0;
  const gate: Pick<NonNullable<Service['frontier']>, 'prepare'> = {
    prepare: async () => {
      attempts++;
      throw new Error('unexpected preparation');
    },
  };
  game.frontier = gate as NonNullable<Service['frontier']>;
  await assert.rejects(direct('seasonal'), /Eternal/);
  await assert.rejects(direct('eternal'), /Visit Rowan/);
  assert.equal(worldLock(game, 'eternal', travel), '');
  const owner = await join(a);
  const companion = await join(b);
  tick(2);
  send(owner, 'propose', choice);
  assert.match(owner.last<string>('reject'), /Talk to Rowan/);
  action(owner, { type: 'visit', facility: FacilityId.Outskirts });
  send(owner, 'i', { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, interact: true });
  tick(4);
  assert.equal(room.talkingTo(a.id, a.realm), FacilityId.Outskirts);
  send(owner, 'propose', choice);
  assert.deepEqual(companion.last<Party>('party').proposal?.yes, [a.id]);
  action(owner, { type: 'visit', facility: FacilityId.Blacksmith });
  assert.equal(room.talkingTo(a.id, a.realm), undefined);
  send(companion, 'vote', true);
  await turn();
  for (const client of [owner, companion]) {
    assert.match(client.last<string>('reject'), /Return to Rowan/);
    assert.equal(client.last<Party>('party').proposal, undefined);
  }
  assert.equal(room.info().choice.mode, ModeId.Headquarters);
  assert.equal(attempts, 0);
});
