import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { Bot, origin, waitFor } from './network';
import { geometryOf } from '../packages/sim/arena';
import { dist2, clamp } from '../packages/sim/move';
import { improveCost } from '../packages/sim/build';

const count = Number(process.argv[2] || 4),
  mode = Number(process.argv[3] || 2);
const party = await Promise.all(Array.from({ length: count }, (_, i) => new Bot().create(i)));
const a = party[0];
const offsets = [
  [3, 3],
  [-3, 3],
  [3, 0],
  [-3, 0],
  [0, 4.2],
  [5, 5],
  [-5, 5],
  [0, -3],
  [3, -3],
  [-3, -3],
  [6, 0],
  [-6, 0],
];
const choice = { mode, map: 0, difficulty: 0, modifiers: [] };
try {
  await a.join({ choice: count === 8 ? { ...choice, mode: 7, map: 10 } : choice });
  const room = a.room!.roomId;
  await Promise.all(party.slice(1).map((p) => p.join({ room, invite: a.party!.invite })));
  await waitFor(() => party.every((p) => p.s?.players.length === count), 'party');
  if (count === 8) {
    assert.ok(party.every((p) => p.party?.home?.id === a.profile.id));
    console.log('Eight players at HQ');
    a.room!.send('propose', choice);
    await waitFor(() => party.every((p) => p.party?.proposal), 'proposal');
    party.slice(1).forEach((p) => p.room!.send('vote', true));
    await waitFor(() => party.every((p) => p.s?.phase === 'prep'), 'vote and transfer');
  }
  const runId = a.s!.config.runId;
  let wave = 0,
    batched = 0,
    quietSince = 0;
  const start = Date.now();
  while (Date.now() - start < 1000 * 60 * (mode === 0 ? 25 : mode === 4 ? 65 : 10)) {
    const s = a.s!;
    if (s.phase === 'victory' || s.phase === 'defeat') break;
    if (s.phase === 'prep' && s.wave !== wave) {
      wave = s.wave;
      console.log({
        wave,
        tick: s.tick,
        health: s.objectives.map((o) => o.hp),
        cores: s.objectives.length,
        errors: a.errors.slice(-3),
      });
      for (const [i, p] of party.entries()) {
        const me = p.me!;
        const assigned = offsets.filter((_, idx) => idx % count === i);
        for (const [x, z] of assigned.slice(0, Math.floor(me.du / 5))) {
          const core = s.objectives[i % s.objectives.length];
          p.action({ type: 'place', slot: 0, x: core.x + x, y: 0, z: core.z + z, yaw: 0 });
        }
      }
      await delay(350);
      for (const p of party) {
        let mana = p.me!.mana;
        for (const tower of p.s!.towers.filter((t) => t.owner === p.profile.id)) {
          if (tower.hp < tower.maxHp) p.action({ type: 'repair', id: tower.id });
          for (let tier = tower.tier; tier < 5; tier++) {
            const cost = improveCost({ ...tower, tier });
            if (mana < cost) break;
            mana -= cost;
            p.action({ type: 'upgrade', id: tower.id, branch: 1, tier });
          }
        }
      }
      party.forEach((p) => p.action({ type: 'ready', wave, choice: true }));
    } else if (s.phase === 'combat') {
      for (const p of party) {
        const me = p.me!;
        const h = me.deck[me.active];
        const enemy = p
          .s!.enemies.filter((e) => !e.hidden && e.hp > 0)
          .sort((a, b) => dist2(me, a) - dist2(me, b))[0];
        if (enemy) {
          const { height } = geometryOf(enemy);
          const dx = enemy.x - me.x,
            dz = enemy.z - me.z,
            dy = enemy.y + height * 0.67 - me.y - 1.35;
          p.input({
            yaw: Math.atan2(dx, dz),
            pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.55, 1.55),
            fire: true,
          });
          if (s.tick % 16 === 0 && h.resource > 25 && !h.cooldowns[0]) p.action({ type: 'cast', slot: 0 });
          if (h.charge >= 100 && h.cooldowns[4] === 0 && s.tick % 8 === 0)
            p.action({ type: 'cast', slot: 4 });
        } else p.input({ reload: h.ammo[0] < 10 });
      }
    }
    if (s.phase !== 'combat' || s.toSpawn || !s.enemies.length) quietSince = s.tick;
    if (++batched % 500 === 0 && s.tick - quietSince > 1200)
      console.log(
        'Wave tail',
        s.map,
        s.enemies.slice(0, 12).map((e) => [e.kind, e.boss, e.lane, e.x, e.z, e.hp, e.hidden]),
      );
    if (batched % 500 === 0)
      console.log(
        'Tick',
        s.tick,
        'live enemies',
        s.enemies.length,
        'still to spawn',
        s.toSpawn,
        'HP',
        s.objectives.map((o) => o.hp),
      );
    await delay(66);
  }
  const elapsed = (Date.now() - start) / 1000;
  console.log({
    phase: a.s!.phase,
    elapsed,
    simHz: a.s!.tick / elapsed,
    patchHz: a.patches / elapsed,
    bytesPerSec: a.bytes / elapsed,
  });
  await waitFor(
    () => party.every((p) => p.receipts.some((r) => r.result === a.s!.phase)),
    'durable settlements',
    10000,
  );
  assert.equal(a.s!.phase, 'victory');
  const items = new Set<string>();
  for (const p of party) {
    const { profile } = await p.api('session', {});
    assert.equal(profile.records.filter((r: { runId: string }) => r.runId === runId).length, 1);
    assert.ok(profile.items.length >= 3);
    for (const g of profile.items) {
      assert.ok(!items.has(g.id));
      items.add(g.id);
    }
  }
  console.log(
    'Verified private rewards for ' +
      count +
      ' players. ' +
      items.size +
      ' distinct gear IDs including starters.',
  );
  console.log(await (await fetch(origin + '/metrics')).text());
} finally {
  await Promise.all(party.flatMap((p) => (p.room ? [p.room.leave()] : [])));
}
