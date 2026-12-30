import { unpackPrivate, type PrivateFrame } from '../packages/contracts/private';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { decode } from '@msgpack/msgpack';
import { applyDelta, applyPrivateDelta, type PrivatePatch, type Patch } from '../packages/contracts/patch';
import { indoorMaps, indoorSiege } from '../packages/content';
import type { Admission, Party, RoomInfo, Receipt } from '../packages/contracts';
import { isWeaponHits } from '../apps/client/validate';
import { HZ } from '../packages/sim/move';
import { improveCost } from '../packages/sim/build';
import type { Snapshot, PrivateState } from '../packages/sim/types';
import type { Profile } from '../packages/progression';
import type { Room } from '@colyseus/sdk';
import { setTimeout as delay } from 'node:timers/promises';

// The SDK uses the ws transport for cookie headers under Node.
Reflect.deleteProperty(globalThis, 'WebSocket');
const { ColyseusSDK } = await import('@colyseus/sdk');
export const origin = process.env.TEST_ORIGIN || 'http://localhost:4210';
if (!['localhost', '127.0.0.1'].includes(new URL(origin).hostname)) throw Error('Local test server required');
const version = await (await fetch(origin + '/api/release')).json();
export const waitFor = async (f: () => unknown, message: string, timeout = 5000) => {
  const start = Date.now();
  while (!f()) {
    if (Date.now() - start > timeout) throw Error('Timeout waiting for ' + message);
    await delay(33);
  }
};
export class Bot {
  cookie = '';
  s?: Snapshot;
  own?: PrivateState;
  party?: Party;
  profile!: Profile;
  room?: Room;
  bytes = 0;
  patches = 0;
  errors: string[] = [];
  receipts: Receipt[] = [];
  seq = 0;
  async api(path: string, body: object, fail = false) {
    const res = await fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { origin, cookie: this.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(path.startsWith('auth/') || path === 'patch-notes' ? {} : { realm: 'eternal' }),
        ...body,
      }),
    });
    const cookies = res.headers.getSetCookie();
    if (cookies.length) this.cookie = cookies.map((x) => x.split(';')[0]).join('; ');
    const data = await res.json();
    if (fail) {
      assert.ok(!res.ok, 'Unexpected success for ' + path);
      return data;
    }
    assert.ok(res.ok, path + ' ' + res.status + ' ' + data.message);
    return data;
  }
  async create(i = 0, cls = 2) {
    await this.api('auth/sign-in/anonymous', {});
    this.profile = await this.api('act', {
      action: { type: 'create', classId: cls, name: 'Sentry ' + (i + 1) },
      request: randomUUID(),
    });
    return this;
  }
  get me() {
    return this.s?.players.find((m) => m.id === this.profile.id);
  }
  action(cmd: object) {
    this.room?.send('a', { requestId: randomUUID(), ...cmd });
  }
  input(opts: object) {
    this.room?.send('i', { seq: ++this.seq, x: 0, z: 0, pitch: 0, yaw: 0, ...opts });
  }
  async join(args: Omit<Admission, 'content' | 'version' | 'realm'>) {
    const sdk = new ColyseusSDK(origin, { headers: { cookie: this.cookie, origin } });
    const seat = await this.api('admit', { version: version.protocol, content: version.content, ...args });
    const room = await sdk.consumeSeatReservation(seat);
    this.s = undefined;
    this.party = undefined;
    this.own = undefined;
    this.seq = 0;
    this.room = room;
    room.reconnection.enabled = false;
    room.onMessage('party', (p) => (this.party = p));
    room.onMessage('s', (data) => {
      this.bytes += data.byteLength;
      this.s = decode(data) as Snapshot;
    });
    room.onMessage('d', (data) => {
      this.bytes += data.byteLength;
      this.s = applyDelta(this.s!, decode(data) as Patch)!;
      this.patches++;
    });
    room.onMessage('p', (data) => {
      this.bytes += data.byteLength;
      this.own = unpackPrivate(decode(data) as PrivateFrame);
    });
    room.onMessage('q', (data) => {
      this.bytes += data.byteLength;
      assert.ok(this.own);
      this.own = applyPrivateDelta(this.own, decode(data) as PrivatePatch);
    });
    room.onMessage('reject', (err) => this.errors.push(err));
    room.onMessage('profile', (p) => {
      assert.equal(p.id, this.profile.id);
      this.profile = p;
    });
    room.onMessage('receipt', (r) => this.receipts.push(r));
    room.onMessage('chat', () => {});
    room.onMessage('hits', (batch: unknown) => {
      assert.ok(isWeaponHits(batch));
      assert.ok(batch.hits.every((f) => f.owner === this.profile.id));
    });
    room.send('resync');
    await waitFor(() => this.party && this.own && this.s, 'first snapshot');
  }
}
export async function testNetwork() {
  const page = await fetch(origin);
  assert.match(page.headers.get('content-security-policy') ?? '', /form-action 'self'/);
  const post = (path: string, from: string, body: string) =>
    fetch(origin + path, {
      method: 'POST',
      headers: { origin: from, 'content-type': 'application/json' },
      body,
    });
  assert.equal((await post('/matchmake/create/siege', origin, '{}')).status, 404);
  assert.equal((await post('/api/session', 'https://other.example', '{}')).status, 403);
  assert.equal((await post('/api/session', origin, JSON.stringify('x'.repeat(132000)))).status, 413);
  const [a, b] = await Promise.all([new Bot().create(0), new Bot().create(1)]);
  assert.notEqual(a.profile.id, b.profile.id);
  if (process.env.RELIC_VERSION) {
    const manifest = await (await fetch(origin + '/release-manifest.json')).json();
    assert.equal(version.version, process.env.RELIC_VERSION);
    assert.equal(version.build, process.env.RELIC_BUILD);
    assert.equal(manifest.version, version.version);
    assert.equal(manifest.build, version.build);
    const patch = Number(process.env.RELIC_PATCH);
    if (patch > 0) {
      const read = (bot: Bot) => bot.api('patch-notes', { player: bot.profile.id, build: version.build });
      const claims = await Promise.all([read(a), read(a)]);
      assert.deepEqual(
        claims.map(({ seen }) => seen).sort((x, y) => x - y),
        [0, patch],
      );
      assert.deepEqual(await read(a), { seen: patch });
      assert.deepEqual(await read(b), { seen: 0 });
      console.log('Verified the release manifest and one automatic patch prompt per player.');
    }
  }
  await a.api('admit', { version: 0, content: 'old' }, true);
  // A stale client must get a useful response even with an otherwise matching catalog.
  const stale = await a.api('admit', { version: version.protocol - 1, content: version.content }, true);
  assert.equal(stale.code, 'REFRESH');
  assert.equal(stale.message, 'The game has changed. Refresh this page.');
  for (const [mode, map] of [
    [0, 1],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
    [6, 0],
  ]) {
    const issue = await a.api(
      'admit',
      {
        version: version.protocol,
        content: version.content,
        choice: { mode, map, modifiers: [], difficulty: 0 },
      },
      true,
    );
    assert.match(issue.message, /Campaign/);
  }
  try {
    await a.join({ choice: { map: 0, mode: 0, modifiers: [], difficulty: 0 } });
    const room = a.room!.roomId;
    console.log('Private room online');
    const invite = a.party!.invite;
    await b.api('admit', { room, version: version.protocol, content: version.content }, true);
    await b.join({ room, invite });
    await waitFor(() => a.s!.players.length === 2, 'second player');
    assert.equal(a.s!.config.runId, b.s!.config.runId);
    const denied = await a.api(
      'act',
      { request: randomUUID(), action: { type: 'equip', hero: a.profile.heroes[0].id, slot: 0, item: null } },
      true,
    );
    assert.match(denied.message, /camp or headquarters/);
    assert.ok(!JSON.stringify(a.s).includes(b.profile.items[0].id));
    a.input({ z: 1 });
    a.input({ z: -1, seq: 1 });
    a.room!.send('hit', { damage: 1e6, target: 1 });
    a.action({ type: 'place', x: 200, y: 0, z: 0, yaw: 0, slot: 0 });
    await waitFor(() => a.me?.ack === 1 && a.errors.length === 2, 'server checks');
    assert.equal(a.s!.towers.length, 0);
    assert.equal(a.s!.du, 42);
    const spot = { type: 'place', slot: 0, x: 3, y: 0, z: 5, yaw: 0 };
    const same = { ...spot, requestId: randomUUID() };
    a.action(same);
    a.action(same);
    b.action(spot);
    await waitFor(() => a.s!.towers.length === 1 && b.s!.towers.length === 1, 'placement');
    assert.equal(a.s!.towers[0].owner, b.s!.towers[0].owner);
    assert.equal(a.s!.du, 37);
    assert.equal(b.s!.du, 37);
    const tower = a.s!.towers[0];
    const [builder, ally] = tower.owner === a.profile.id ? [a, b] : [b, a];
    const ownerMana = builder.me!.mana,
      allyMana = ally.me!.mana;
    const upgrade = { type: 'upgrade', id: tower.id, tier: 1, requestId: randomUUID() };
    ally.action(upgrade);
    ally.action(upgrade);
    ally.action({ type: 'target', id: tower.id, priority: 2 });
    ally.action({ type: 'sell', id: tower.id });
    await waitFor(
      () =>
        [builder, ally].every((p) => p.s!.towers[0]?.priority === 2) &&
        ally.errors.some((e) => /builder/.test(e)),
      'cooperative upgrades and owner-only sales',
    );
    for (const p of [builder, ally]) {
      assert.equal(p.s!.towers[0].owner, builder.profile.id);
      assert.equal(p.s!.towers[0].tier, 2);
    }
    assert.equal(builder.me!.mana, ownerMana);
    assert.equal(ally.me!.mana, allyMana - improveCost(tower));
    a.action({ type: 'ready', wave: 1, choice: true });
    await waitFor(
      () => b.s!.remaining > 0 && b.s!.players.find((m) => m.id === a.profile.id)?.ready,
      'replicated countdown',
    );
    a.action({ type: 'ready', wave: 1, choice: false });
    await waitFor(() => a.s!.remaining === -1 && b.s!.remaining === -1, 'withdrawn countdown');
    a.action({ type: 'ready', wave: 1, choice: true });
    b.action({ type: 'ready', wave: 1, choice: true });
    await waitFor(() => a.s!.phase === 'combat' && b.s!.phase === 'combat', 'combat');
    await b.room!.leave(false);
    await waitFor(() => a.s!.players.some((m) => !m.connected), 'reserve seat');
    await b.join({ room });
    await waitFor(
      () => b.s!.enemies.length > 0 && a.s!.players.every((m) => m.connected),
      'reconnected with wave',
      10000,
    );
    assert.equal(b.s!.config.runId, a.s!.config.runId);
    assert.equal(b.s!.towers[0].id, a.s!.towers[0].id);
    assert.equal(b.s!.du, 37);
    console.log({
      phase: a.s!.phase,
      players: b.s!.players.length,
      packets: a.patches,
      tick: a.s!.tick,
      bytes: a.bytes,
      checks: a.errors.concat(b.errors),
    });
  } finally {
    await Promise.all([a.room?.leave(), b.room?.leave()]);
  }
}

async function testSwitching() {
  const [host, member, friend] = await Promise.all([4, 5, 6].map((i) => new Bot().create(i)));
  const hq = { mode: 7, map: 10, modifiers: [], difficulty: 0 };
  const header = { version: version.protocol, content: version.content };
  const list = async (viewer: Bot, room: string) => {
    const status = await viewer.api('status', {});
    return (status.rooms as RoomInfo[]).find((g) => g.id === room);
  };
  const source = (p: Bot) => ({ room: p.room!.roomId, seat: p.room!.sessionId });
  try {
    await host.join({ choice: hq, visibility: 'public', name: 'North Watch' });
    const first = host.room!.roomId;
    const listing = await list(member, first);
    assert.equal(listing?.name, 'North Watch');
    assert.equal(listing?.joinable, true);
    assert.equal(listing?.currentMap, 10);
    assert.equal(listing?.leader, host.profile.id);
    assert.ok(!JSON.stringify(listing).includes(host.party!.invite));
    await member.join({ room: first });
    member.room!.send('privacy', { visibility: 'private' });
    await waitFor(() => member.errors.some((e) => /leader/.test(e)), 'nonleader rejection');
    host.room!.send('privacy', { visibility: 'friends' });
    await waitFor(() => member.party?.visibility === 'friends', 'in-place privacy update');
    assert.equal(member.party!.size, 2);
    assert.equal(await list(friend, first), undefined);
    const blocked = await friend.api('admit', { ...header, room: first }, true);
    assert.match(blocked.message, /friends/);
    await friend.api('social', {
      request: randomUUID(),
      action: { type: 'request', code: host.profile.code },
    });
    await host.api('social', {
      request: randomUUID(),
      action: { type: 'accept', player: friend.profile.id },
    });
    assert.equal((await list(friend, first))?.visibility, 'friends');
    await friend.join({ room: first });
    await waitFor(() => host.party?.size === 3, 'direct join by friend');
    host.room!.send('privacy', { visibility: 'private' });
    await waitFor(() => friend.party?.visibility === 'private', 'friends retained after hiding party');
    await friend.room!.leave();
    await waitFor(() => host.party?.size === 2, 'friend exit');
    assert.equal(await list(friend, first), undefined);
    await friend.join({ choice: hq, visibility: 'private' });
    const second = friend.room!.roomId;
    const denied = await host.api('admit', { ...header, room: second, from: source(host) }, true);
    assert.match(denied.message, /invitation/);
    assert.equal((await host.api('session', {})).active.id, first);
    assert.equal(host.party!.leader, host.profile.id);
    const oldInvite = host.party!.invite;
    await host.join({ room: second, from: source(host), invite: friend.party!.invite });
    await waitFor(
      () => member.party?.leader === member.profile.id && friend.party?.size === 2,
      'atomic leader transfer',
    );
    assert.notEqual(member.party!.invite, oldInvite);
    assert.equal(member.party!.size, 1);
    assert.equal(host.party!.id, second);
    member.room!.send('privacy', { visibility: 'public' });
    await waitFor(() => member.party?.visibility === 'public', 'new leader privacy');
    assert.equal((await list(friend, first))?.leader, member.profile.id);
    friend.room!.send('privacy', { visibility: 'friends' });
    await waitFor(() => host.party?.visibility === 'friends', 'friends only destination');
    await member.join({ room: second, from: source(member), invite: friend.party!.invite });
    await waitFor(
      () => friend.party?.size === 3 && host.s?.players.length === 3,
      'invited non-friend transfer',
    );
    assert.equal(await list(friend, first), undefined);
    assert.equal((await member.api('session', {})).active.id, second);
    console.log('Verified privacy, friend discovery, invited transfers, denied joins and leadership');
  } finally {
    await Promise.all([host.room?.leave(), member.room?.leave(), friend.room?.leave()]);
  }
}

async function testIndoorParty() {
  const [host, friend] = await Promise.all([new Bot().create(2), new Bot().create(3)]);
  const choice = { mode: indoorSiege, map: 3, modifiers: [], difficulty: 0 };
  const room = indoorMaps[choice.map];
  await host.api(
    'admit',
    {
      version: version.protocol,
      content: version.content,
      choice: { ...choice, map: indoorMaps.length },
    },
    true,
  );
  try {
    await host.join({ choice, visibility: 'private' });
    await friend.join({ room: host.room!.roomId, invite: host.party!.invite });
    await waitFor(() => host.s!.players.length === 2, 'indoor party');
    assert.equal(friend.s!.config.mode, indoorSiege);
    assert.equal(friend.s!.map, choice.map);
    assert.equal(friend.s!.waves, room.waves);
    assert.equal(friend.s!.objectives.length, room.objectives);
    assert.deepEqual(friend.party!.campaign?.cleared, []);
    // Cross the threshold of the track lever, then check the resulting
    // authoritative delta on the second connection.
    // A single burst ending in Stop is stale movement. Hold forward at the
    // browser's input cadence so the mission actually simulates the walk.
    for (let i = 0; i < 8; i++) {
      host.input({ z: 1 });
      await delay(1000 / HZ);
    }
    host.input({});
    await waitFor(() => host.own?.prompt === room.choices[1], 'track switch prompt');
    host.input({ interact: true });
    await waitFor(() => friend.s!.state === 1 && host.own?.prompt === room.choices[0], 'west to east track');
    for (const bot of [host, friend]) bot.action({ type: 'ready', wave: 1, choice: true });
    const opening = room.formation[0];
    await waitFor(
      () => friend.s!.enemies.length >= opening.length,
      'both gates of the first pack inside the crypt',
    );
    assert.deepEqual(
      friend.s!.enemies.slice(0, opening.length).map((enemy) => enemy.lane),
      opening,
    );
    assert.deepEqual(host.errors.concat(friend.errors), []);
    console.log('Indoor party entered the crypt, changed tracks and began the first wave');
  } finally {
    await Promise.all([host.room?.leave(), friend.room?.leave()]);
  }
}
if (process.argv[1]?.endsWith('/network.ts')) {
  await testNetwork();
  await testSwitching();
  await testIndoorParty();
}
