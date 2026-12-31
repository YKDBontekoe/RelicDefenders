import assert from 'node:assert/strict';
import test from 'node:test';
import { boons, heartstoneHp, ModeId } from '../packages/content';
import { burdens, encounters, journeyRules, offerText, StopId, WareId } from '../packages/content/journey';
import { HZ, initPhysics, Mission, type HeroBuild } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { currentStop, reachable, undecided } from '../packages/sim/route';
import { resolveWave } from '../packages/sim/waves';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

function trip(overrides: Parameters<typeof config>[0] = {}, party = ['ash'], deck?: HeroBuild[]) {
  const game = new Mission(config({ mode: ModeId.Expedition, ...overrides }));
  for (const [i, id] of party.entries()) game.join(id, id, deck ?? [basicHero(i)]);
  const a = (game as unknown as { a: Arena }).a;
  return { game, a, m: a.members.get('ash')!, send: commands(game) };
}
type Trip = ReturnType<typeof trip>;
function vote({ a, send }: Trip, stop = reachable(a)[0], id = 'ash') {
  return send(id, { type: 'route', wave: a.world.wave, stop });
}
/** Give the first reachable stop a fixed kind, then travel there alone. */
function arrive(t: Trip, kind: number) {
  const [id] = reachable(t.a);
  t.a.world.journey!.stops[id].kind = kind;
  assert.equal(vote(t, id), null);
  t.game.step();
  assert.equal(currentStop(t.a)?.kind, kind);
}
/** Close the current wave as if its last enemy had just fallen. */
function clear(a: Arena) {
  a.world.phase = 'combat';
  a.queue.length = 0;
  a.world.toSpawn = 0;
  resolveWave(a);
}
const deal = (t: Trip, choice: number) => t.send('ash', { type: 'deal', wave: t.a.world.wave, choice });

void test('every seeded map offers two ways on, no repeated stop in a row and reaches every gate', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const { game, a } = trip({ seed });
    try {
      for (let act = 0; act < journeyRules.acts; act++) {
        const { stops } = a.world.journey!;
        const row = (n: number) => stops.filter((s) => s.row === n);
        assert.deepEqual([row(0).length, row(1).length, row(2).length], [3, 4, act === 2 ? 1 : 2]);
        for (const n of [0, 1]) assert.equal(new Set(row(n).map((s) => s.kind)).size, row(n).length);
        for (const s of row(0)) assert.equal(new Set(s.next).size, 2);
        assert.deepEqual(
          [...new Set(row(0).flatMap((s) => s.next))].sort((x, y) => x - y),
          [3, 4, 5, 6],
        );
        for (const id of row(1).flatMap((s) => s.next)) assert.equal(stops[id].kind, StopId.Gate);
        if (!act) for (const s of row(0)) assert.ok(s.kind !== StopId.Merchant && s.kind !== StopId.Shrine);
        // Nobody votes: starting each wave takes the leftmost stop.
        for (let wave = 0; wave < 3; wave++) {
          assert.equal(
            game.action('ash', {
              type: 'ready',
              requestId: `${act}-${wave}`,
              wave: a.world.wave,
              choice: true,
            }),
            null,
          );
          game.step();
          assert.equal(a.world.phase, 'combat');
          assert.ok(!undecided(a));
          clear(a);
        }
      }
      assert.equal(a.world.phase, 'postmatch');
      assert.equal(a.world.journey!.log.length, 2);
    } finally {
      game.dispose();
    }
  }
});

void test('the same seed draws the same map, and only the current region is published', () => {
  const [one, two] = [trip({ seed: 9 }), trip({ seed: 9 })];
  try {
    assert.deepEqual(one.a.world.journey, two.a.world.journey);
    assert.equal(one.game.roomSnapshot().journey!.stops.length, 9);
    assert.ok(!JSON.stringify(one.game.roomSnapshot()).includes('encounter'));
  } finally {
    one.game.dispose();
    two.game.dispose();
  }
});

void test('a solo vote travels at once, rejects unreachable and stale stops and never moves twice', () => {
  const t = trip();
  const { a, game, send } = t;
  try {
    for (const stop of [3, 7, 8]) assert.match(vote(t, stop)!, /No road/);
    assert.match(send('ash', { type: 'route', wave: 2, stop: 0 })!, /moved on/);
    assert.equal(send('ash', { type: 'route', wave: 1, stop: 99 }), 'Invalid command.');
    assert.equal(vote(t, 2), null);
    game.step();
    assert.deepEqual(a.world.journey!.path, [2]);
    assert.match(vote(t, 1)!, /already chosen/);
    clear(a);
    assert.match(vote(t, 3)!, /No road/);
    assert.equal(vote(t, 5), null);
  } finally {
    game.dispose();
  }
});

void test('a party waits for every vote or the clock, breaks ties to the left and shows the stop before the fight', () => {
  const t = trip({}, ['ash', 'oak', 'elm']);
  const { a, game, send } = t;
  try {
    assert.equal(vote(t, 2, 'ash'), null);
    assert.equal(vote(t, 1, 'oak'), null);
    game.step();
    assert.ok(undecided(a));
    assert.deepEqual(game.roomSnapshot().journey!.votes, { ash: 2, oak: 1 });
    // Ready without a vote means either way is fine, so it answers but does not start the wave.
    assert.equal(send('elm', { type: 'ready', wave: 1, choice: true }), null);
    game.step();
    assert.deepEqual(a.world.journey!.path, [1]);
    assert.equal(a.world.phase, 'prep');
    assert.ok([...a.members.values()].every((m) => !m.view.ready));

    clear(a);
    assert.equal(vote(t, 5, 'oak'), null);
    for (let i = 0; i < journeyRules.voteSeconds * HZ - 1; i++) game.step();
    assert.ok(undecided(a));
    game.step();
    game.step();
    assert.deepEqual(a.world.journey!.path, [1, 5]);

    // The last missing voter leaving settles the choice for those who stay.
    clear(a);
    assert.equal(vote(t, 8, 'ash'), null);
    assert.equal(vote(t, 8, 'oak'), null);
    game.step();
    assert.ok(undecided(a));
    game.leave('elm');
    game.step();
    assert.equal(currentStop(a)?.risky, true);
  } finally {
    game.dispose();
  }
});

void test('a late join that narrows the shared regions repoints a gate the party already took', () => {
  const t = trip();
  const { a, game } = t;
  try {
    a.world.journey!.path = [0, 3];
    a.world.wave = 3;
    assert.equal(vote(t, 8), null);
    game.step();
    game.shareRegions([0, 4, 7]);
    const gate = currentStop(a)!;
    assert.ok([4, 7].includes(gate.map!));
    clear(a);
    assert.equal(a.world.map, gate.map);
    assert.equal(a.danger, 1);
    assert.equal(a.world.journey!.path.length, 0);
    assert.deepEqual(a.world.journey!.log[0].kinds.length, 3);
  } finally {
    game.dispose();
  }
});

void test('supplies pay everyone, a warband brings elites and a draft, a shrine mends and lifts burdens', () => {
  const supplies = trip({}, ['ash', 'oak']);
  const warband = trip({ difficulty: 1 });
  const shrine = trip({ difficulty: 2 });
  try {
    supplies.a.world.journey!.stops[0].kind = StopId.Supplies;
    const before = supplies.a.world.players.map((p) => p.mana);
    vote(supplies, 0, 'ash');
    vote(supplies, 0, 'oak');
    supplies.game.step();
    assert.deepEqual(
      supplies.a.world.players.map((p, i) => p.mana - before[i]),
      [journeyRules.supplies, journeyRules.supplies],
    );

    const elites = () => warband.a.queue.filter((e) => e.elite).length / warband.a.queue.length;
    const usual = elites();
    arrive(warband, StopId.Warband);
    assert.ok(elites() > usual + 0.12, `${usual} to ${elites()}`);
    clear(warband.a);
    assert.equal(warband.m.data.boonOffer?.length, 3);

    const { a, m } = shrine;
    const base = heartstoneHp(ModeId.Expedition, 0, 2);
    const stats = structuredClone(m.build[0].stats);
    arrive(shrine, StopId.Encounter);
    m.data.stop = { encounter: 2 };
    assert.equal(deal(shrine, 0), null);
    const id = m.data.stop.burden!;
    assert.deepEqual(m.data.burdens, [id]);
    assert.notDeepEqual(m.build[0].stats, stats);
    clear(a);
    a.world.objectives[0].hp = 5;
    arrive(shrine, StopId.Shrine);
    assert.equal(a.world.objectives[0].hp, Math.round(base * 1.15));
    assert.equal(m.data.burdens, undefined);
    for (const [stat, value] of Object.entries(burdens[id].stats)) {
      assert.ok(value);
      assert.equal(m.build[0].stats?.[stat as 'move'] ?? 0, stats?.[stat as 'move'] ?? 0);
    }
  } finally {
    for (const t of [supplies, warband, shrine]) t.game.dispose();
  }
});

void test('Vesper sells each ware once for mana, privately and only until the wave starts', () => {
  const t = trip({}, ['ash', 'oak']);
  const { a, game, m } = t;
  try {
    assert.match(deal(t, 0)!, /Nobody/);
    a.world.journey!.stops[0].kind = StopId.Merchant;
    vote(t, 0, 'ash');
    vote(t, 0, 'oak');
    game.step();
    const wares = game.privateState('ash').stop!.wares!;
    assert.deepEqual(
      wares.map((w) => w.ware),
      [WareId.Boon, WareId.Boon, WareId.Balm, WareId.Storm],
    );
    assert.notEqual(wares[0].boon, wares[1].boon);
    assert.ok(!JSON.stringify(game.roomSnapshot()).includes('wares'));
    m.view.mana = 149;
    assert.match(deal(t, 0)!, /mana/);
    assert.match(deal(t, 2)!, /full health/);
    m.view.mana = 1000;
    assert.equal(deal(t, 0), null);
    assert.match(deal(t, 0)!, /sold/);
    assert.deepEqual(game.privateState('ash').boons, [wares[0].boon]);
    a.world.objectives[0].hp = 100;
    assert.equal(deal(t, 2), null);
    assert.equal(a.world.objectives[0].hp, 100 + Math.round(a.world.objectives[0].maxHp * journeyRules.balm));
    assert.equal(deal(t, 3), null);
    assert.ok(m.view.deck.every((h) => h.charge === 100));
    assert.equal(m.view.mana, 1000 - 150 - 90 - 60);
    assert.ok(game.privateState('oak').stop!.wares!.every((w) => !w.sold));
    game.join('elm', 'elm', [basicHero()]);
    assert.equal(game.privateState('elm').stop!.wares!.length, 4, 'A late arrival is served too');
    for (const id of ['ash', 'oak', 'elm']) t.send(id, { type: 'ready', wave: 1, choice: true });
    game.step();
    assert.equal(a.world.phase, 'combat');
    assert.equal(game.privateState('ash').stop, undefined);
    assert.match(deal(t, 1)!, /behind you/);
  } finally {
    game.dispose();
  }
});

void test('every encounter answers once with exactly what it stated', () => {
  for (const [encounter, { offers }] of encounters.entries())
    for (const [choice, offer] of offers.entries())
      for (const seed of [1, 2, 3, 4]) {
        const t = trip({ seed });
        const { m, game } = t;
        try {
          arrive(t, StopId.Encounter);
          m.data.stop = { encounter };
          m.view.deck[0].charge = 0;
          m.view.mana = 300;
          assert.equal(deal(t, choice), null, offerText(offer));
          assert.match(deal(t, choice)!, /already/);
          assert.equal(m.data.stop.won !== undefined, offer.chance !== undefined);
          const result = m.data.stop.won === false ? (offer.loss ?? {}) : offer.gain;
          assert.equal(m.view.mana, 300 - (offer.cost ?? 0) + (result.mana ?? 0));
          assert.equal(m.view.deck[0].charge, result.ultimate ? 100 : 0);
          assert.equal(!!m.data.boonOffer, result.boon === 'choose');
          assert.equal(m.data.boons?.length ?? 0, result.boon === 'random' ? 1 : 0);
          assert.equal(m.data.burdens?.length ?? 0, result.burden ? 1 : 0);
        } finally {
          game.dispose();
        }
      }
  for (const { offers } of encounters)
    assert.ok(!offers[2].cost && !offers[2].gain.burden && !offers[2].loss);
});

void test('a run meets each resident once, and an open draft never repeats a boon gained elsewhere', () => {
  const t = trip();
  const { a, m, game } = t;
  try {
    const met: number[] = [];
    for (let wave = 1; wave < 9; wave++) {
      if (wave % 3) {
        arrive(t, StopId.Encounter);
        met.push(m.data.stop!.encounter!);
      } else {
        vote(t);
        game.step();
      }
      clear(a);
    }
    assert.equal(met.length, 6);
    assert.equal(new Set(met).size, encounters.length);

    // Two bosses fell without an answer. Buying an offered boon must redraw the draft.
    assert.equal(m.boonsOwed, 2);
    const [offered] = m.data.boonOffer!;
    m.data.stop = { wares: [{ ware: WareId.Boon, boon: offered, price: 0 }] };
    if (undecided(a)) game.step();
    m.data.stop = { wares: [{ ware: WareId.Boon, boon: offered, price: 0 }] };
    assert.equal(deal(t, 0), null);
    assert.ok(!m.data.boonOffer!.includes(offered));
    for (let offer; (offer = m.data.boonOffer);)
      assert.equal(t.send('ash', { type: 'boon', boon: offer[0] }), null);
    assert.equal(new Set(m.data.boons).size, 3);
  } finally {
    game.dispose();
  }
});

void test('the expedition boons stay out of Endless Rift', () => {
  const pool = boons.flatMap((b, id) => (b.journey ? [id] : []));
  assert.equal(pool.length, 6);
  const rift = trip({ mode: ModeId.EndlessRift });
  try {
    rift.a.world.wave = 5;
    clear(rift.a);
    assert.ok(rift.m.data.boonOffer!.every((id) => !pool.includes(id)));
    assert.equal(rift.a.world.journey, undefined);
  } finally {
    rift.game.dispose();
  }
});
