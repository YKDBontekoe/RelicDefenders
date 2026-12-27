import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { LocalLink, type Conditions } from './latency.link';
import { Motion } from './latency.motion';

// Only run against the temporary process created by the integration runner.
// Check the origin before importing network.ts, which requests /api/release.
const origin = process.env.TEST_ORIGIN ?? '';
if (
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  origin !== process.env.ORIGIN ||
  !/\/relic_ci_[a-f0-9]+_game$/.test(process.env.DATABASE_URL ?? '')
)
  throw Error('Run npm run test:latency with the local disposable game fixture.');
const port = Number(new URL(origin).port);
const { Bot, waitFor } = await import('./network');

class Client extends Bot {
  link?: LocalLink;
  constructor(
    private condition: Conditions,
    private seed: number,
    private holds: number[],
  ) {
    super();
  }
  override async api(path: string, body: object, fail = false) {
    const data = await super.api(path, body, fail);
    if (path !== 'admit' || fail) return data;
    this.link?.close();
    this.link = new LocalLink(port, this.condition, this.seed, this.holds);
    this.seed += 4;
    return { ...data, publicAddress: await this.link.listen() };
  }
}

const rounded = (n: number) => +n.toFixed(3);
function distribution(values: number[]) {
  assert.ok(values.length > 0 && values.every(Number.isFinite));
  const sorted = values.slice().sort((a, b) => a - b);
  const q = (fraction: number) => rounded(sorted[Math.ceil(sorted.length * fraction) - 1]);
  return { n: sorted.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) };
}
async function counters() {
  const response = await fetch(origin + '/metrics');
  assert.ok(response.ok);
  const text = await response.text();
  const get = (key: string) => {
    const match = new RegExp('^relic_' + key + ' ([0-9.]+)$', 'm').exec(text);
    assert.ok(match, 'Missing metric ' + key);
    return Number(match[1]);
  };
  return { dropped: get('dropped'), rejected: get('rejected'), repairs: get('resync_requests') };
}
async function run(condition: Conditions) {
  const holds: number[] = [];
  const leader = new Client(condition, 78420, holds);
  const guest = new Client(condition, 78422, holds);
  const party = [leader, guest];
  const motion = new Motion();
  const before = await counters();
  try {
    await Promise.all(party.map((client, i) => client.create(i)));
    await leader.join({ visibility: 'private', choice: { mode: 7, map: 10, modifiers: [], difficulty: 0 } });
    const room = leader.room!.roomId;
    await guest.join({ room, invite: leader.party!.invite });
    await waitFor(
      () => party.every((p) => p.s?.players.length === 2 && p.party?.home?.id === leader.profile.id),
      'private headquarters',
    );
    const headquarters = guest.s!.config.runId;
    await motion.move(guest, leader, 120);
    const choice = { mode: 0, map: 0, difficulty: 0, modifiers: [], scaling: 'sync' };
    const propose = async () => {
      leader.room!.send('propose', choice);
      await waitFor(() => party.every((p) => p.party?.proposal?.yes.length === 1), 'votes');
    };
    await propose();
    guest.room!.send('vote', false);
    await waitFor(() => party.every((p) => !p.party?.proposal), 'declined trip');
    assert.ok(party.every((p) => p.s?.config.runId === headquarters));
    await propose();
    const accepted = performance.now();
    guest.room!.send('vote', true);
    await waitFor(
      () =>
        party.every(
          (p) =>
            p.s?.phase === 'prep' &&
            p.s.config.scaling === 'sync' &&
            p.s.config.runId !== headquarters &&
            !p.party?.proposal,
        ),
      'unanimous trip',
    );
    const travelMs = performance.now() - accepted;
    const runId = guest.s!.config.runId;
    assert.ok(party.every((p) => p.s?.config.runId === runId));
    const build = { type: 'place', x: 3, y: 0, z: 5, yaw: 0, slot: 0, requestId: randomUUID() };
    guest.action(build);
    guest.action(build);
    await waitFor(
      () => party.every((p) => p.s?.towers.length === 1 && p.s.towers[0].owner === guest.profile.id),
      'one tower for a retried placement',
    );
    const tower = guest.s!.towers[0].id;
    await motion.move(guest, leader, 120);
    for (const p of party) p.action({ type: 'ready', wave: 1, choice: true });
    await waitFor(() => party.every((p) => p.s?.phase === 'combat'), 'combat');
    await motion.move(guest, leader, 120);
    const priorTick = guest.s!.tick;
    let disconnected = false;
    guest.room!.onLeave(() => {
      disconnected = true;
    });
    const cut = performance.now();
    guest.link!.close();
    await waitFor(
      () => disconnected && leader.s!.players.some((p) => !p.connected),
      'reserved disconnected seat',
    );
    const detectedMs = performance.now() - cut;
    await delay(350);
    await guest.join({ room });
    await waitFor(
      () => party.every((p) => p.s?.players.length === 2 && p.s.players.every((m) => m.connected)),
      'reconnected party',
    );
    const rejoinMs = performance.now() - cut;
    assert.ok(guest.s!.tick > priorTick && guest.own && guest.me?.ack === 0);
    assert.ok(
      party.every(
        (p) => p.s?.config.runId === runId && p.s.towers.length === 1 && p.s.towers[0].id === tower,
      ),
    );
    await motion.move(guest, leader, 90);
    assert.ok(party.every((p) => p.errors.length === 0 && p.patches > 100));
    assert.equal(motion.ack.length, 450);
    assert.ok(motion.rtt.length >= 50 && motion.correction.length >= 100);
    const after = await counters();
    assert.equal(after.rejected, before.rejected);
    const rtt = distribution(motion.rtt);
    assert.ok(rtt.p50 >= 2 * (condition.base - condition.jitter) - 1, 'Bypassed the latency relay');
    return {
      condition,
      holdMs: distribution(holds),
      pingMs: rtt,
      ackMs: distribution(motion.ack),
      updateGapMs: distribution(motion.gaps),
      correctionM: distribution(motion.correction),
      convergedM: rounded(Math.max(...motion.settled)),
      travelMs: rounded(travelMs),
      detectedMs: rounded(detectedMs),
      rejoinMs: rounded(rejoinMs),
      estimatedDropped: after.dropped - before.dropped,
      resyncs: after.repairs - before.repairs,
    };
  } finally {
    try {
      await Promise.allSettled(party.map(async (p) => p.room?.leave()));
    } finally {
      for (const p of party) p.link?.close();
    }
  }
}

const { protocol, content } = await (await fetch(origin + '/api/release')).json();
console.log('Loopback SDK scenario', { protocol, content, node: process.version });
for (const [base, jitter] of [
  [0, 0],
  [40, 12],
  [90, 30],
  [145, 60],
]) {
  console.log(JSON.stringify(await run({ base, jitter })));
}
