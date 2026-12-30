import assert from 'node:assert/strict';
import test from 'node:test';
import { packImpact, type Impact } from '../packages/content/impact';
import type { Effect } from '../packages/sim/types';
import { contact, HitFeedback, staleCast } from '../apps/client/play/feedback';
import { isWeaponHits } from '../apps/client/validate';
import { combatState } from './client.fixture';

void test('late cast rejections disappear after combat without hiding pickup, credit or vault notices', () => {
  const actions = ['Recharging.', 'Combat has ended.', 'Ultimate needs full charge.'];
  const durable = [
    'Rewards banked · 1 items · 30 gold',
    'The vault is recovering. Check your rewards after reconnecting.',
    'Move closer to collect this item.',
    'Item equipped',
    'Vote expired.',
  ];
  for (const phase of ['postmatch', 'victory', 'defeat'] as const) {
    const queued = [...actions, ...durable];
    assert.deepEqual(
      queued.filter((line) => !staleCast(phase, line)),
      durable,
    );
    for (const line of actions) assert.ok(staleCast(phase, line));
  }
  for (const phase of ['prep', 'combat', 'fortress'] as const)
    for (const line of actions) assert.ok(!staleCast(phase, line));
});

const spark = (id: number, flags: Partial<Impact> = {}, patch: Partial<Effect> = {}): Effect => ({
  id,
  kind: 'spark',
  owner: 'a',
  victim: 4,
  amount: 20,
  radius: 1,
  element: 0,
  hostile: false,
  start: 1,
  end: 11,
  x: 1,
  y: 2,
  z: 5,
  impact: packImpact({
    kind: 1,
    boss: -1,
    source: 'weapon',
    weapon: 1,
    yaw: 0,
    pitch: 0,
    guard: false,
    weak: false,
    broken: false,
    interrupt: false,
    lethal: false,
    ...flags,
  }),
  ...patch,
});
function setup() {
  const s = combatState(),
    feedback = new HitFeedback();
  s.tick = 0;
  feedback.ingest(s, 'a', 0);
  function emit(tick: number, now: number, ...effects: Effect[]) {
    s.tick = tick;
    s.effects = effects;
    feedback.ingest(s, 'a', now);
  }
  return { feedback, emit, s };
}
void test('predicted firing opens the sight without inventing damage or replaying a hit', () => {
  const { feedback, emit } = setup();
  feedback.fire(1, true, 22, 23, 1);
  assert.ok(feedback.recoil(1) > 0 && feedback.recoil(1) <= 13);
  assert.ok(feedback.recoil(21) < feedback.recoil(1));
  assert.equal(feedback.current(23), undefined);
  assert.equal(feedback.recoil(410), 0);
  const fx = spark(1);
  emit(2, 35, fx);
  emit(2, 66, fx);
  emit(3, 95, fx);
  assert.equal(feedback.strikes.length, 1);
  assert.equal(feedback.strikes[0].at, 35);
  assert.equal(feedback.current(38)?.kind, 'hit');
  assert.equal(feedback.current(211), undefined);
  emit(9, 710, fx);
  assert.equal(feedback.strikes.length, 0);
});
void test('a killing pellet and its matching death count once, with all pellet damage', () => {
  const { feedback, emit } = setup();
  const group = [
    spark(1),
    spark(2, { weak: true }),
    spark(3, { lethal: true }),
    spark(4, { lethal: true }, { kind: 'death', amount: undefined }),
  ];
  emit(2, 70, ...group);
  assert.deepEqual(
    feedback.strikes.map((h) => [h.kind, h.amount, h.count]),
    [['kill', 60, 3]],
  );
  assert.equal(feedback.current(71)?.combo, 1);
  emit(3, 110, ...group, spark(5, { source: 'spell', lethal: true }, { victim: 6, start: 3 }));
  assert.equal(feedback.current(111)?.combo, 2);
  for (let t = 10; t <= 40; t += 10) emit(t, t * 34);
  emit(46, 1560, spark(6, { lethal: true }, { victim: 7, start: 45 }));
  assert.equal(feedback.current(1561)?.combo, 1);
});
void test('a personal hit excludes pets, defenses, allies, old contacts, hazards and late joins', () => {
  const { feedback, emit, s } = setup();
  emit(
    9,
    300,
    spark(1),
    spark(2, { source: 'defense' }, { start: 9 }),
    spark(3, { source: 'pet' }, { start: 9 }),
    spark(4, {}, { start: 9, owner: 'b' }),
    spark(5, {}, { start: 9, hostile: true }),
    spark(6, {}, { start: 9, victim: undefined }),
  );
  assert.equal(feedback.current(301), undefined);
  emit(10, 318, spark(7, { source: 'spell' }, { start: 9 }));
  assert.equal(feedback.current(318)?.kind, 'hit');
  s.config.runId = 'other';
  emit(11, 333, spark(8, { lethal: true }, { start: 10 }));
  assert.equal(feedback.current(333), undefined);
  assert.equal(feedback.strikes.length, 0);
  emit(46, 1581, spark(9, { lethal: true }, { start: 46 }));
  assert.equal(feedback.current(1581), undefined);
});
void test('contact priority, guard, weak spot and bounded queues', () => {
  assert.equal(contact(spark(1, { guard: true }, { crit: true })), 'guard');
  assert.equal(contact(spark(1, { weak: true })), 'weak');
  assert.equal(contact(spark(1, { weak: true }, { crit: true })), 'critical');
  assert.equal(contact(spark(1, { interrupt: true, weak: true })), 'interrupt');
  assert.equal(contact(spark(1, { broken: true, guard: true })), 'break');
  assert.equal(contact(spark(1, { lethal: true, broken: true })), 'kill');
  assert.equal(contact(spark(1, {}, { amount: 0 })), undefined);
  const { feedback, emit } = setup();
  emit(1, 34, ...Array.from({ length: 60 }, (_, i) => spark(i + 1, {}, { victim: i + 1 })));
  assert.equal(feedback.strikes.length, 32);
  assert.equal(feedback.strikes.at(-1)?.victim, 60);
});

void test('early confirmations reject stale or unrelated contacts and preserve other snapshot effects', () => {
  const { s, feedback, emit } = setup();
  const hits = [spark(2), spark(3)];
  const batch = { tick: 1, runId: s.config.runId, map: s.map, hits };
  assert.ok(isWeaponHits(batch));
  assert.ok(!isWeaponHits({ ...batch, hits: Array(33).fill(hits[0]) }));
  assert.ok(!isWeaponHits({ ...batch, hits: [spark(2, {}, { x: NaN })] }));
  for (const patch of [
    { tick: 0 },
    { map: s.map + 1 },
    { runId: 'old' },
    { hits: [spark(2, { source: 'pet' }), spark(3, {}, { owner: 'b' })] },
  ])
    feedback.confirm(s, 'a', { ...batch, ...patch }, 1);
  assert.equal(feedback.strikes.length, 0);
  feedback.confirm(s, 'a', batch, 2);
  feedback.confirm(s, 'a', batch, 3);
  assert.equal(feedback.strikes[0].amount, 40);
  emit(2, 33, spark(1, { source: 'spell' }, { victim: 7 }), ...hits, spark(4, {}, { start: 2 }));
  assert.deepEqual(
    feedback.strikes.map((h) => [h.victim, h.amount, h.at]),
    [
      [4, 40, 2],
      [7, 20, 33],
      [4, 20, 33],
    ],
  );
});
