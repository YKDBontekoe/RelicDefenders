import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WeaponId } from '../packages/content/ids';
import type { Impact } from '../packages/content/impact';
import type { Effect } from '../packages/sim/types';
import { drawEnemy, heldEnemy, prepareBestiary } from '../apps/client/render/bestiary/bestiary';
import { Joint } from '../apps/client/render/bestiary/bestiary-sculpt';
import { Director } from '../apps/client/render/core/camera';
import { heavy, HitReader, HitStop, hitWeight, holdTicks } from '../apps/client/render/core/heavyHit';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { at, type M } from '../apps/client/render/core/sculpt';
import { regionStyle } from '../apps/client/render/world/regions';
import { RumbleReader } from '../apps/client/play/rumblePulse';
import { combatState, target } from './client.fixture';
import { sampleImpact } from './sim.impact.fixture';

const contact = (patch: Partial<Impact>, crit = false, tick = 10): Effect => ({
  ...sampleImpact(target(), tick, patch, crit),
  kind: 'spark',
  owner: 'a',
  end: tick + 10,
});
const weigh = (patch: Partial<Impact>, crit = false) => hitWeight(contact(patch, crit), 'a');

void test('slow weapons, breaks and boss kills weigh enough to freeze, rapid fire never does', () => {
  for (const weapon of [WeaponId.Hammer, WeaponId.Greatsword, WeaponId.Shotgun, WeaponId.SniperRifle])
    assert.ok(weigh({ weapon }) >= heavy, String(weapon));
  for (const weapon of [WeaponId.AssaultRifle, WeaponId.Minigun, WeaponId.DualDaggers, WeaponId.Wand])
    assert.ok(weigh({ weapon, weak: true, lethal: true }, true) < heavy, String(weapon));
  assert.ok(weigh({ weapon: WeaponId.Minigun, broken: true }) > 0.8);
  assert.ok(weigh({ weapon: WeaponId.Hammer }, true) > weigh({ weapon: WeaponId.Hammer }));
  assert.ok(weigh({ weapon: WeaponId.Hammer, guard: true }) < heavy);
  assert.equal(weigh({ weapon: WeaponId.Wand, boss: 0, lethal: true }), 1);
  assert.equal(hitWeight(contact({ weapon: WeaponId.Hammer }), 'b'), 0);
  assert.equal(weigh({ weapon: -1, source: 'defense', broken: true }), 0);
  assert.equal(hitWeight({ ...contact({ weapon: WeaponId.Hammer, lethal: true }), kind: 'death' }, 'a'), 0);
  assert.ok(holdTicks(1) / 30 < 0.12);
});

void test('a hit is read once and never replayed after a join or a gap', () => {
  const s = combatState();
  const reader = new HitReader();
  s.tick = 10;
  s.effects = [contact({ weapon: WeaponId.Hammer })];
  assert.equal(reader.read(s, 'a'), 0, 'joining sets a baseline');
  s.tick = 12;
  assert.equal(reader.read(s, 'a'), 0);
  s.effects.push({ ...contact({ weapon: WeaponId.Hammer }, false, 13), id: 99000 });
  s.tick = 14;
  assert.ok(reader.read(s, 'a') >= heavy);
  assert.equal(reader.read(s, 'a'), 0, 'the next frame shares the snapshot');
  s.tick = 60;
  s.effects = [{ ...contact({ weapon: WeaponId.Hammer }, false, 59), id: 99001 }];
  assert.equal(reader.read(s, 'a'), 0);
});

void test('a heavy hit pauses the swing for about a tenth of a second and then lets it finish', () => {
  for (const still of [false, true]) {
    const s = combatState();
    const stop = new HitStop();
    s.tick = 10;
    s.effects = [];
    const dt = 1 / 60;
    stop.sample(s, 'a', dt, still);
    let lost = 0;
    for (let frame = 0; frame < 90; frame++) {
      if (frame % 4 === 0) {
        s.tick += 2;
        // A crowd struck on neighbouring ticks shares one freeze.
        if (frame < 12)
          s.effects.push({ ...contact({ weapon: WeaponId.Hammer }, true, s.tick), id: 99000 + frame });
      }
      lost += dt - stop.sample(s, 'a', dt, still);
    }
    if (still) assert.equal(lost, 0);
    else assert.ok(lost > 0.05 && lost < 0.12, `paused ${lost} s`);
  }
});

function field() {
  const camera = new Director();
  const env: Environment = {
    ...{ camera, time: 0, dt: 1 / 30, low: false, resolution: 1 },
    mood: regionStyle(0).mood,
  };
  const chests: M[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _body, _root, _color, _alpha, _layer, joints = []) {
      if (key.startsWith('foe/')) chests.push([...joints[Joint.chest]!] as M);
    },
  };
  const s = combatState();
  s.effects = [];
  /** Walk an enemy past while it is struck on tick 10, and return each drawn position. */
  const walk = (hit: Effect | undefined, me = 'a', still = false) => {
    env.still = still;
    const rows: { x: number; lean: number }[] = [];
    for (let tick = 6; tick < 40; tick++) {
      s.tick = tick;
      s.effects = hit && tick >= 10 && tick < 20 ? [hit] : [];
      const mob = target({ id: 3, kind: 0, x: tick * 0.1, z: -4 });
      prepareBestiary(s, camera, tick, me, still);
      const drawn = heldEnemy(camera, mob);
      drawEnemy(stage, drawn, env, camera);
      const chest = at(chests.pop()!, [0, 1.44, 0]);
      rows.push({ x: drawn.x - mob.x, lean: chest[2] - drawn.z });
      env.time += env.dt;
    }
    return rows;
  };
  return walk;
}

void test('a struck enemy hangs for an instant, staggers further and rejoins its real position', () => {
  const blow = contact({ weapon: WeaponId.Hammer, yaw: 0 }, true);
  const calm = field()(undefined);
  const struck = field()(blow);
  const peer = field()(blow, 'someone');
  assert.ok(Math.min(...struck.map((r) => r.x)) < -0.15, 'held behind its walk');
  assert.ok(struck.slice(14).every((r) => r.x === 0));
  assert.ok(peer.every((r) => r.x === 0));
  const swing = (rows: typeof struck) => Math.max(...rows.map((r, i) => Math.abs(r.lean - calm[i].lean)));
  assert.ok(swing(struck) > swing(peer) * 1.5, `${swing(struck)} against ${swing(peer)}`);
  assert.ok(Math.abs(struck.at(-1)!.lean - calm.at(-1)!.lean) < 0.02);
  assert.ok(
    field()(blow, 'a', true).every((r) => r.x === 0),
    'reduced motion never holds',
  );
});

void test('the controller pulses for heavy hits and real damage, not for rapid fire or scratches', () => {
  const s = combatState();
  const reader = new RumbleReader();
  const me = s.players[0].id;
  const hero = s.players[0].deck[0];
  s.effects = [];
  s.tick = 10;
  const next = (fx?: Effect) => {
    s.tick += 2;
    if (fx) s.effects = [{ ...fx, id: 99000 + s.tick, owner: me, start: s.tick }];
    return reader.read(s, me);
  };
  assert.equal(reader.read(s, me), undefined);
  assert.equal(next(contact({ weapon: WeaponId.Minigun }, true)), undefined);
  const blow = next(contact({ weapon: WeaponId.Hammer }, true))!;
  assert.ok(blow.strong > blow.weak && blow.length < 170);
  hero.hp -= hero.maxHp * 0.01;
  assert.equal(next(), undefined);
  hero.hp -= hero.maxHp * 0.3;
  const hurt = next()!;
  assert.ok(hurt.weak > hurt.strong);
  s.players[0].deck[0] = { ...hero, id: 'other', hp: 1 };
  assert.equal(next(), undefined, 'swapping heroes is not damage');
});
