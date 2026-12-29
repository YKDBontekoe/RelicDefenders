/** Eight independent clients on the disposable local server. No test hooks
 * in the shipped renderer, no profile grants, no recording of room data. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Effect } from '../packages/sim/types';
import { LocalLink } from './latency.link';

const origin = process.env.TEST_ORIGIN ?? '';
if (
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  origin !== process.env.ORIGIN ||
  !/\/relic_ci_[a-f0-9]{16}_game$/.test(process.env.DATABASE_URL ?? '')
)
  throw Error('Run node scripts/quality/integration.mjs --spells against disposable local services.');
const { Bot, waitFor } = await import('./network');
const holds: number[] = [];
const slow = process.env.VFX_LATENCY === '1';
const link = new LocalLink(Number(new URL(origin).port), { base: 80, jitter: 22 }, 137, holds);
class DelayedPeer extends Bot {
  override async api(path: string, body: object, fail = false) {
    const data = await super.api(path, body, fail);
    if (path !== 'admit' || fail) return data;
    return { ...data, publicAddress: await link.listen() };
  }
}
const party = await Promise.all(
  Array.from({ length: 8 }, (_, i) => (slow && i === 6 ? new DelayedPeer() : new Bot()).create(i, 1)),
);
const leader = party[0],
  guest = party[7];
try {
  await leader.join({ visibility: 'private', choice: { mode: 7, map: 10, modifiers: [], difficulty: 0 } });
  const room = leader.room!.roomId;
  await Promise.all(party.slice(1).map((p) => p.join({ room, invite: leader.party!.invite })));
  await waitFor(
    () => party.every((p) => p.s?.players.length === 8 && p.me?.deck[0].charge === 100),
    'eight charged Arcanists',
  );
  const bytes = party.map((p) => p.bytes);
  const patches = party.map((p) => p.patches);
  const arrivals = party.map(() => new Map<number, { event: Effect; age: number }>());
  for (const p of party) {
    const cmd = { type: 'cast', slot: 4, requestId: randomUUID() };
    p.action(cmd);
    p.action(cmd); // Retransmission.
    p.action({ type: 'cast', slot: 4 }); // Distinct attempt on cooldown.
  }
  await waitFor(() => {
    for (const [i, p] of party.entries()) {
      const s = p.s!;
      const seen = new Set<number>();
      for (const f of s.effects) {
        if (f.ultimate !== 25) continue;
        assert.ok(!seen.has(f.id));
        seen.add(f.id);
        if (!arrivals[i].has(f.id)) arrivals[i].set(f.id, { event: f, age: s.tick - f.start });
      }
    }
    return arrivals.every((map) => [...map.values()].filter((r) => r.event.kind === 'explosion').length >= 8);
  }, 'confirmed impacts on every client');
  let maxAge = 0;
  let minStart = Infinity,
    maxStart = 0;
  for (const [i, map] of arrivals.entries()) {
    const pick = (kind: Effect['kind']) =>
      [...map.values()].map((r) => r.event).filter((f) => f.kind === kind);
    const casts = pick('summon'),
      impacts = pick('explosion'),
      marks = pick('mark');
    assert.equal(casts.length, 8);
    assert.equal(new Set(casts.map((f) => f.owner)).size, 8);
    assert.equal(impacts.length, 8);
    assert.equal(marks.length, 8);
    assert.deepEqual(party[i].errors, ['Recharging.']);
    for (const root of casts) {
      const match = (f: Effect) => f.owner === root.owner && f.cast === root.id;
      const impact = impacts.find(match),
        mark = marks.find(match);
      assert.ok(impact && mark);
      assert.equal(mark.start, root.start);
      assert.equal(impact.start, root.start + 22);
      assert.deepEqual([impact.x, impact.y, impact.z, impact.radius], [mark.x, mark.y, mark.z, mark.radius]);
      minStart = Math.min(minStart, root.start);
      maxStart = Math.max(maxStart, root.start);
      for (const f of [root, mark, impact]) {
        const reference = arrivals[0].get(f.id)?.event;
        assert.ok(
          reference &&
            f.start === reference.start &&
            f.end === reference.end &&
            f.cast === reference.cast &&
            f.owner === reference.owner,
        );
        const age = map.get(f.id)!.age;
        assert.ok(age >= 0 && age < f.end - f.start);
        maxAge = Math.max(maxAge, age);
      }
    }
  }
  const bytesReceived = party.map((p, i) => p.bytes - bytes[i]);
  const deltas = party.map((p, i) => p.patches - patches[i]);

  await guest.room!.leave(false);
  await waitFor(() => leader.s?.players.some((p) => !p.connected), 'reserved seat');
  leader.action({ type: 'cast', slot: 3 });
  const pull = () => leader.s!.effects.find((f) => f.kind === 'pull' && f.ability === 7);
  await waitFor(pull, 'Singularity');
  const active = pull()!;
  await waitFor(() => leader.s!.tick > active.start, 'field in progress');
  await guest.join({ room });
  const resumed = guest.s!.effects.filter((f) => f.id === active.id);
  assert.equal(resumed.length, 1);
  assert.equal(resumed[0].cast, active.cast);
  assert.equal(resumed[0].start, active.start);
  assert.equal(resumed[0].end, active.end);
  const rejoinAge = guest.s!.tick - active.start;
  assert.ok(rejoinAge > 0 && rejoinAge < active.end - active.start);
  await waitFor(() => party.every((p) => p.s!.tick >= active.end), 'end of gravity field');
  assert.ok(party.every((p) => p.s!.effects.every((f) => f.id !== active.id)));
  assert.ok(!slow || holds.length > 0);
  holds.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      clients: party.length,
      casts: 8,
      impactObservations: 64,
      rejected: 8,
      duplicateRequests: 8,
      delayedPeers: slow ? 1 : 0,
      medianRelayHoldMs: holds[Math.floor(holds.length / 2)] ?? 0,
      releaseSpanTicks: maxStart - minStart,
      delayTicks: 22,
      maxObservedAgeTicks: maxAge,
      rejoinAgeTicks: rejoinAge,
      bytesReceived,
      deltas,
    }),
  );
} finally {
  await Promise.allSettled(party.map(async (p) => p.room?.leave()));
  link.close();
}
