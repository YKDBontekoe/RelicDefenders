import assert from 'node:assert/strict';
import test from 'node:test';
import { decode, encode } from '@msgpack/msgpack';
import { applyDelta, delta, type Patch } from '../packages/contracts/patch';
import { liftHeight, liftStop, liftTicks, upperStop, lowerStop } from '../packages/content/lifts';
import { layout, point, beneath } from '../packages/content/layout';
import { Mission, initPhysics, type Input } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { useControl } from '../packages/sim/encounters';
import { advanceLifts } from '../packages/sim/lifts';
import { addPlayer } from '../packages/sim/party';
import { move } from '../packages/sim/move';
import { validatePlacement } from '../packages/sim/build';
import { basicHero, config } from './sim.fixture';
import { loadPrediction } from './client.prediction';
import { fixture } from './progress.fixture';
import { combatState } from './client.fixture';

await initPhysics();

void test('solo travel from the prison court to the upper skyway uses ordinary movement and interact inputs', () => {
  const game = new Mission(config({ map: 8 }));
  try {
    game.join('rider', 'Rider', [basicHero()]);
    let seq = 0;
    let world = game.snapshot();
    const advance = (action: Partial<Input> = {}) => {
      const f = { x: 0, z: 0, pitch: 0, yaw: 0, ...action, seq: ++seq };
      assert.ok(game.input('rider', f));
      game.step();
      const next = game.snapshot();
      const patch = decode(encode(delta(world, next))) as Patch;
      const merged = applyDelta(world, patch)!;
      assert.equal(merged.liftStep, next.liftStep);
      assert.equal(merged.state, next.state);
      assert.equal(merged.players[0].y, next.players[0].y);
      world = next;
      return world.players[0];
    };
    const low = layout(8).solids.find((q) => q.kind === 'lift' && q.h === lowerStop)!;
    let p = world.players[0];
    for (let n = 0; n < 100; n++) {
      const dx = low.x - p.x,
        dz = low.z - p.z;
      if (Math.hypot(dx, dz) < 0.27) break;
      p = advance({ z: 1, yaw: Math.atan2(dx, dz) });
    }
    for (let n = 0; n < 6; n++) p = advance();
    assert.ok(beneath(low, p.x, p.z, -1));
    assert.equal(p.y, lowerStop);
    assert.match(game.privateState('rider').prompt, /skyway/);
    advance({ interact: true });
    assert.equal(world.liftStep, 0);
    for (let n = 1; n <= liftTicks; n++) {
      p = advance({ interact: n === liftTicks - 2 });
      assert.equal(p.y, liftHeight(low.x, n));
      assert.ok(p.grounded);
      assert.equal(world.state, 1, 'in-transit switch is locked');
    }
    assert.equal(world.liftStep, undefined);
    assert.equal(p.y, upperStop);
    assert.match(game.privateState('rider').prompt, /Descend/);
    for (let n = 0; n < 30; n++) p = advance({ z: 1 });
    assert.ok(p.z > 5 && p.grounded && p.y === upperStop);
  } finally {
    game.dispose();
  }
});

void test('counterweights reverse together, lift a grounded ally, release a jumper and reject permanent builds', () => {
  const a = new Arena(config({ map: 8 }));
  try {
    const west = addPlayer(a, 'west', 'West', [basicHero()]);
    const east = addPlayer(a, 'east', 'East', [basicHero()]);
    const console = addPlayer(a, 'switch', 'Winch', [basicHero()]);
    Object.assign(console.view, a.scene.switches[0]);
    const cages = a.scene.solids.filter((s) => s.kind === 'lift').sort((a, b) => a.x - b.x);
    const [left, right] = cages;
    Object.assign(west.view, point(left.x, left.z, left.h));
    Object.assign(east.view, point(right.x, right.z, right.h));
    useControl(a, console, 0);
    for (let seq = 1; seq <= liftTicks; seq++) {
      a.world.tick++;
      advanceLifts(a);
      assert.ok(Math.abs(left.h + right.h - lowerStop - upperStop) < 1e-8);
      assert.equal(left.h, west.view.y);
      assert.equal(right.h, east.view.y);
      for (const q of cages) {
        const anchor = { ...point(q.x, q.z, q.h), slot: 0, yaw: 0 };
        assert.equal(
          validatePlacement(a.scene, a.world, console.view, anchor),
          'Choose a permanent surface.',
        );
        assert.ok(a.nav.blocked(q.x, q.z));
      }
    }
    useControl(a, console, 0);
    for (let seq = 1; seq <= liftTicks; seq++) {
      a.world.tick++;
      advanceLifts(a);
      move(east.view, { x: 0, z: 0, yaw: 0, pitch: 0, seq, jump: seq === 2 }, a.scene);
      if (seq === 8) assert.ok(east.view.y > right.h + 1 && !east.view.grounded);
      assert.equal(west.view.y, left.h);
    }
    assert.equal(right.h, lowerStop);
    assert.equal(left.h, upperStop);
    assert.equal(a.world.liftStep, undefined);
  } finally {
    a.dispose();
  }
});

void test('two passenger views stay level with the counterweights between 15 Hz updates', async () => {
  const game = await loadPrediction();
  game.resetPrediction();
  const s = combatState();
  s.map = 8;
  s.state = 1;
  const right = s.players[0];
  game.pocket.value = undefined;
  game.profile.value = { ...fixture().p, id: right.id };
  const left = { ...structuredClone(right), id: 'peer' };
  s.players = [right, left];
  Object.assign(right, point(10, 0, lowerStop), { grounded: true });
  Object.assign(left, point(-10, 0, upperStop), { grounded: true });
  let previous = 0;
  for (let f = 0; f <= 2 * (liftTicks + 4); f++) {
    const ms = (f * 1000) / 60;
    if (f % 4 === 0) {
      s.tick = f / 2;
      if (s.tick < liftTicks) s.liftStep = s.tick;
      else delete s.liftStep;
      for (const p of s.players) p.y = liftHeight(p.x, s.liftStep ?? liftStop(s.state));
      game.receive(structuredClone(s), ms);
    }
    const state = game.renderState(s, 1000 / 60, 0, 0, undefined, ms);
    const step = state.liftStep ?? liftStop(state.state);
    if (f > 8) assert.ok(step > previous, 'platform should move every frame');
    assert.ok(Math.abs(state.players[0].y - liftHeight(10, step)) < 0.001);
    assert.ok(Math.abs(state.players[1].y - liftHeight(-10, step)) < 0.016);
    assert.equal(right.y, liftHeight(10, s.liftStep ?? liftStop(s.state)));
    previous = step;
  }
  game.resetPrediction();
});
