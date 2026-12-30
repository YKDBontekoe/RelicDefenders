import assert from 'node:assert/strict';
import test from 'node:test';
import { decode, encode } from '@msgpack/msgpack';
import { applyDelta, delta, type Patch } from '../packages/contracts/patch';
import { initPhysics, Mission, type Input } from '../packages/sim';
import { basicHero, config } from './sim.fixture';
import { fixture } from './progress.fixture';
import { loadPrediction } from './client.prediction';

await initPhysics();
const client = await loadPrediction();
const walk = { x: 1, z: 0, yaw: 0, pitch: 0 };
function mission(t: test.TestContext) {
  const game = new Mission(config());
  t.after(() => game.dispose());
  game.join('p', 'Ash', [basicHero()]);
  const send = (seq: number, patch: Partial<Input> = {}) =>
    assert.ok(game.input('p', { ...walk, seq, ...patch }));
  const step = () => {
    game.step();
    return game.roomSnapshot().players[0];
  };
  return { game, send, step };
}

void test('a stalled hold cannot create a second jump but a real release and press still can', (t) => {
  const { game, send, step } = mission(t);
  send(1, { jump: true });
  assert.equal(step().jumps, 1);
  for (let i = 0; i < 5; i++) step();
  const moving = step();
  const idle = step();
  assert.ok(idle.vx < moving.vx, 'stale movement must expire');
  assert.equal(idle.ack, 1);
  send(2, { jump: true });
  const held = step();
  assert.equal(held.jumps, 1);
  assert.equal(held.flip, undefined);
  assert.ok(held.vy < idle.vy);
  assert.equal(game.input('p', { ...walk, seq: 2 }), false);
  send(3);
  send(4, { jump: true });
  assert.equal(step().jumps, 1);
  assert.equal(step().flip?.seq, 4);
});

void test('late movement cannot leave a permanent backlog ahead of a stop or a shot', (t) => {
  const { send, step } = mission(t);
  send(1);
  for (let i = 0; i < 5; i++) step();
  for (let i = 2; i < 6; i++) send(i);
  send(6, { x: 0, fire: true });
  const stop = step();
  assert.equal(stop.ack, 6);
  assert.ok(stop.vx < 3);
  send(7, { x: 0 });
  assert.equal(step().ack, 7);
});

void test('a burst preserves taps and releases even when redundant samples overflow the queue', (t) => {
  const { send, step } = mission(t);
  send(1, { jump: true });
  send(2);
  for (let i = 3; i <= 12; i++) send(i);
  send(13, { jump: true });
  assert.equal(step().jumps, 1);
  assert.equal(step().held & 1, 0);
  assert.equal(step().flip?.seq, 13);
});

void test('a room delta does not make prediction repeat movement already simulated during jitter', (t) => {
  const { game, step } = mission(t);
  client.resetPrediction();
  client.profile.value = { ...fixture().p, id: 'p' };
  client.pocket.value = game.privateState('p');
  let s = game.roomSnapshot();
  client.receive(s);
  function update() {
    const next = game.roomSnapshot();
    s = applyDelta(s, decode(encode(delta(s, next))) as Patch)!;
    assert.deepEqual(s, next);
    client.receive(s);
  }
  const jump = { ...walk, jump: true };
  assert.ok(game.input('p', client.predict(jump, s)));
  step();
  update();
  const delayed = Array.from({ length: 5 }, () => client.predict(jump, s));
  for (let i = 0; i < 4; i++) step();
  update();
  assert.ok(client.corrections.at(-1)! < 1e-8, 'replayed four extra movement ticks');
  for (const frame of delayed) assert.ok(game.input('p', frame));
  step();
  update();
  assert.ok(client.corrections.at(-1)! < 1e-8);
  assert.equal(s.players[0].ack, 6);
  game.disconnect('p');
  game.reconnect('p');
  const rejoined = game.roomSnapshot().players[0];
  assert.equal(rejoined.ack, 0);
  assert.equal(rejoined.inputGap, undefined);
  assert.equal(rejoined.held, 0);
});

void test('stationary aim does not delay a shot, while a short jitter buffer absorbs a missing walking frame', (t) => {
  const { send, step } = mission(t);
  send(1, { x: 0 });
  send(2, { x: 0, fire: true });
  assert.equal(step().ack, 2);
  send(3);
  step();
  send(4);
  send(5);
  assert.equal(step().ack, 4);
  assert.equal(step().ack, 5);
  send(6);
  for (let seq = 7; seq <= 37; seq++) {
    send(seq);
    assert.equal(step().ack, seq - 1);
  }
  assert.equal(step().ack, 37, 'the spare frame still covers a missing step after a second');
  for (let gap = 1; gap <= 4; gap++) {
    assert.equal(step().inputGap, gap < 4 ? undefined : gap);
  }
});

void test('a gap while stationary cannot swallow a new run or rewind a newly pressed jump', (t) => {
  const { game, send, step } = mission(t);
  client.resetPrediction();
  client.profile.value = { ...fixture().p, id: 'p' };
  client.pocket.value = game.privateState('p');
  send(1, { x: 0 });
  for (let i = 0; i < 10; i++) step();
  const base = game.roomSnapshot();
  client.receive(base);
  for (let i = 0; i < 6; i++) client.predict({ ...walk, jump: i >= 2 }, base);
  step();
  client.receive(game.roomSnapshot());
  assert.ok(client.corrections.at(-1)! < 1e-8);
});
