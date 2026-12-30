import assert from 'node:assert/strict';
import test from 'node:test';
import { castle } from '../packages/content/castle';
import { bodyAt, dist2, HZ, move } from '../packages/sim/move';
import type { Input } from '../packages/sim/types';
import { combatState, target } from './client.fixture';
import { aimAngles } from '../apps/client/play/targeting';
import { fixture } from './progress.fixture';
import { loadPrediction } from './client.prediction';

const game = await loadPrediction();
function street() {
  const s = combatState();
  s.map = 10;
  s.phase = 'fortress';
  const p = s.players[0];
  Object.assign(p, bodyAt({ x: 0, y: 0, z: -9 }));
  game.resetPrediction();
  game.pocket.value = undefined;
  game.profile.value = { ...fixture().p, id: p.id };
  game.receive(s);
  return { s, p };
}

void test('the camera and hero move every frame, with identical speed at 60, 90, 120 and 144 Hz', () => {
  for (const fps of [60, 90, 120, 144]) {
    const { s, p } = street();
    const cmd = { x: 0, z: 1, yaw: 0, pitch: 0 };
    for (let i = 0; i < 7; i++) game.predict(cmd, s);
    const original = structuredClone(p);
    let at = game.localPlayer(game.renderState(s, 0, 0, 0))!;
    for (let i = 1; i <= fps; i++) {
      const n = Math.floor((i * HZ) / fps);
      if (n > Math.floor(((i - 1) * HZ) / fps)) game.predict(cmd, s);
      const next = game.localPlayer(
        game.renderState(s, 1000 / fps, 0, 0, { fraction: (i * HZ) / fps - n, input: cmd }),
      )!;
      const speed = (next.z - at.z) * fps;
      assert.ok(Math.abs(speed - 6.7) < 0.002, `${fps} Hz frame ${i} moved at ${speed}`);
      at = next;
    }
    assert.deepEqual(p, original, 'display sampling mutated the network snapshot');
    assert.equal(game.predict(cmd, s).seq, 38, 'display sampling sent extra inputs');
  }
});
void test('short and long display frames preserve partial movement and send at most three inputs', () => {
  const { s } = street();
  const cmd = { x: 0, z: 1, yaw: 0, pitch: 0 };
  for (let i = 0; i < 7; i++) game.predict(cmd, s);
  const start = game.localPlayer(game.renderState(s, 0, 0, 0))!.z;
  let fraction = 0,
    sent = 0,
    time = 0;
  for (const ms of [29, 96, 5, 95, 4, 17, 100, 8, 2, 33, 22, 65, 77]) {
    const due = game.advanceInputs(fraction, ms);
    fraction = due.fraction;
    assert.ok(due.count <= 3 && fraction >= 0 && fraction < 1);
    for (let j = 0; j < due.count; j++) game.predict(cmd, s);
    sent += due.count;
    time += ms;
    assert.ok(Math.abs(sent + fraction - (time * HZ) / 1000) < 1e-8);
    const frame = game.renderState(s, ms, 0, 0, { fraction, input: cmd });
    assert.ok(Math.abs(game.localPlayer(frame)!.z - start - (time * 6.7) / 1000) < 0.002);
  }
  for (const carry of [0, 0.75, 1 - Number.EPSILON / 2]) {
    assert.deepEqual(game.advanceInputs(carry, 12000), { count: 3, fraction: carry });
  }
});

void test('a delayed correction cannot turn into a one-frame camera jump on the next fast frame', () => {
  const { s, p } = street();
  const ack = structuredClone(s);
  ack.tick += 2;
  const player = ack.players[0];
  player.z += 0.26;
  game.receive(ack);
  assert.ok(Math.abs(game.corrections.at(-1)! - 0.26) < 1e-6);
  let z = p.z;
  for (const ms of [84, 4, 17, 7, 90, 2]) {
    const next = game.localPlayer(game.renderState(ack, ms, 0, 0))!.z;
    assert.ok(next >= z && next <= player.z);
    const speed = ((next - z) * 1000) / ms;
    assert.ok(speed < 6.7, `correction moved the camera at ${speed} m/s in ${ms} ms`);
    z = next;
  }
  assert.ok(Math.abs(z - player.z) < 0.004);
  assert.equal(ack.players[0].z, p.z + 0.26);
});

void test('render previews preserve jump and dodge edges, run the shared collision code, and obey an ack', () => {
  for (const kind of ['jump', 'dodge', 'slide'] as const) {
    const { s, p } = street();
    const input: Omit<Input, 'seq'> = { x: 1, z: 0, pitch: 0, yaw: 0, [kind]: true };
    const copy = structuredClone(p);
    const body = { ...p };
    move(body, { ...input, seq: 1 }, game.scene(s));
    for (const fraction of [0.25, 0.5, 0.75, 0.999]) {
      const shown = game.localPlayer(game.renderState(s, 8, 0, 0, { fraction, input }))!;
      for (const axis of ['x', 'y', 'z'] as const)
        assert.ok(Math.abs(shown[axis] - p[axis] - (body[axis] - p[axis]) * fraction) < 0.00001);
      assert.equal(shown.dodges, p.dodges);
      assert.equal(shown.jumps, p.jumps);
      assert.equal(shown.held, p.held);
    }
    assert.deepEqual(p, copy);
    assert.equal(game.predict(input, s).seq, 1);
    const committed = game.localPlayer(game.renderState(s, 16, 0, 0))!;
    assert.equal(committed.held, body.held);
    assert.equal(dist2(committed, body), 0);
    const ack = structuredClone(s);
    Object.assign(ack.players[0], body, { ack: 1 });
    ack.tick++;
    game.receive(ack);
    assert.equal(game.corrections.at(-1), 0);
    assert.equal(dist2(game.localPlayer(game.renderState(ack, 16, 0, 0))!, body), 0);
  }
});
void test('a wall-limited sprint and a discontinuous visit cannot carry a render pose into solid scenery', () => {
  const { s, p } = street();
  const next = structuredClone(s);
  next.tick++;
  // The east edge of the square is now a cutout in the larger castle
  // footprint. A cutout leaves the same tiny contact gap as a solid.
  const edge = castle.court - 0.41 - 0.0001;
  Object.assign(next.players[0], bodyAt({ x: edge - 0.01, y: 0, z: -5 }));
  game.receive(next);
  const input = { x: 1, z: 0, yaw: 0, pitch: 0, sprint: true };
  const preview = game.localPlayer(game.renderState(next, 16, 0, 0, { fraction: 0.6, input }))!;
  assert.ok(preview.x <= edge && preview.x >= edge - 0.01);
  assert.ok(preview.x > p.x + 20, 'must cut immediately on long-distance travel');
  game.predict(input, next);
  assert.equal(game.localPlayer(game.renderState(next, 16, 0, 0))!.x, edge);
});

void test('remote movement follows simulation time when snapshots arrive in alternating bursts and gaps', () => {
  const { s } = street();
  game.resetPrediction();
  let tick = 0;
  let previous = -1;
  let observed = 0;
  for (let f = 0; f <= 120; f++) {
    const ms = (f * 1000) / 60;
    // Emulate differently scheduled WebSocket delivery of identical physics.
    while ((tick * 1000) / 30 + (tick % 4 ? 30 : 0) <= ms + 0.001) {
      s.tick = tick;
      s.players[1].z = tick * 0.2;
      game.receive(structuredClone(s), ms);
      tick += 2;
    }
    const pose = game.renderState(s, 1000 / 60, 0, 0, undefined, ms).players[1];
    if (f > 10) {
      assert.ok(Math.abs(pose.z - previous - 0.1) < 0.0001, `frame ${f} advanced ${pose.z - previous}`);
      observed++;
    }
    previous = pose.z;
  }
  assert.equal(observed, 110);
  const latest = game.renderState(s, 16, 0, 0, undefined, 5400);
  assert.equal(latest.players[1].z, s.players[1].z, 'after a stall, stop at the most recent known position');
  const next = structuredClone(s);
  next.tick = 0;
  next.config.runId = 'other-run';
  next.players[1].z = -12;
  game.receive(next, 5410);
  assert.equal(game.renderState(next, 16, 0, 0, undefined, 5420).players[1].z, -12);
});

void test('crowd interpolation retains identity, shortest turns and teleports as rows change order', () => {
  const { s } = street();
  game.resetPrediction();
  s.tick = 0;
  s.enemies = [
    target({ id: 1, x: 1 }),
    target({ id: 2, x: -3 }),
    target({ id: 3, x: 2, yaw: Math.PI - 0.1 }),
    target({ id: 4, x: -20 }),
  ];
  game.receive(structuredClone(s), 0);
  s.tick = 2;
  s.enemies = [
    target({ id: 1, x: 3 }),
    target({ id: 3, x: 4, yaw: -Math.PI + 0.1 }),
    target({ id: 4, x: 20 }),
    target({ id: 5, x: -9 }),
  ];
  const copy = structuredClone(s);
  game.receive(s, 2000 / HZ);
  const frame = game.renderState(s, 16, 0, 0, undefined, 5000 / HZ);
  assert.deepEqual(
    frame.enemies.map((row) => row.id),
    [1, 3, 4, 5],
  );
  assert.deepEqual(
    frame.enemies.map((row) => Math.round(row.x * 100)),
    [200, 300, 2000, -900],
  );
  assert.ok(Math.abs(frame.enemies[1].yaw - Math.PI) < 1e-6);
  assert.deepEqual(s, copy);
});

void test('the locked shoulder view orbits the interpolated target, preserving the submitted aim', () => {
  const { s, p } = street();
  game.resetPrediction();
  const foe = target({ x: -2, z: 5 });
  s.enemies = [foe];
  s.tick = 0;
  game.receive(structuredClone(s), 0);
  s.tick = 2;
  foe.x = 2;
  game.receive(s, 2000 / HZ);
  const shot = aimAngles(p, foe);
  const input = { ...shot, x: 1, z: 0 };
  const frame = game.renderState(
    s,
    16,
    shot.yaw,
    shot.pitch,
    { fraction: 0.5, input, focusEnemy: foe.id },
    5000 / HZ,
  );
  const hero = game.localPlayer(frame)!;
  assert.ok(Math.abs(frame.enemies[0].x) < 0.00001);
  assert.equal(hero.yaw, aimAngles(hero, frame.enemies[0]).yaw);
  assert.notEqual(hero.yaw, shot.yaw);
  assert.equal(game.predict(input, s).yaw, shot.yaw);
});

void test('playback resumes at the held moment instead of racing through the pause', () => {
  const s = combatState();
  const foe = target({ z: 30 });
  s.enemies = [foe];
  game.resetPrediction();
  game.profile.value = { ...fixture().p, id: s.players[0].id };
  let now = 0;
  const arrive = (tick: number, paused?: true) => {
    const next = structuredClone(s);
    next.tick = tick;
    next.enemies[0].z = 30 - tick * 0.1;
    if (paused) next.paused = paused;
    game.receive(next, now);
    return next;
  };
  for (let tick = 0; tick <= 20; tick += 2, now += 2000 / HZ) arrive(tick);
  for (let i = 0; i < 300; i++, now += 2000 / HZ) arrive(20, true);
  let last = -Infinity;
  for (let tick = 20; tick <= 60; tick += 2) {
    const latest = arrive(tick);
    for (let f = 0; f < 4; f++, now += 500 / HZ) {
      const shown = game.renderState(latest, 500 / HZ, 0, 0, undefined, now).remoteTick ?? tick;
      assert.ok(shown >= last - 1e-6 && shown <= tick);
      if (tick > 40) assert.ok(tick - shown >= 1 && tick - shown < 8, `tick ${tick} shown at ${shown}`);
      last = shown;
    }
  }
});
