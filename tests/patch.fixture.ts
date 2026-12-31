import { applyAction, freshProfile, toLoadout } from '../packages/progression';
import { Mission, type PrivateState, type Snapshot } from '../packages/sim';
import { type Arena, at } from '../packages/sim/arena';
import { gridEnemies } from '../packages/contracts/patch';
import { point } from '../packages/content/layout';
import { spawn } from '../packages/sim/spawn';
import { rollLoot, settle } from '../packages/sim/rewards';
import { source } from './progress.fixture';
import { commands, config } from './sim.fixture';

/** Actual profile-to-deck conversion includes every hero's appearance, gear,
 * starter companion and passives. Include repeated classes but distinct IDs. */
export function participants(count = 8) {
  const ctx = source(2500);
  return Array.from({ length: count }, (_, i) => {
    const p = freshProfile(
      ctx.uuid(),
      'ID' + String(i).padStart(8, '0'),
      'Scout ' + (i + 1),
      'eternal',
      'eternal',
      ctx.now,
    );
    for (const [j, classId] of [2, 3, (i + 2) % 6, 0].entries())
      applyAction(p, { type: 'create', name: ['Ash', 'Maris', 'Hawke', 'Sable'][j], classId }, ctx);
    return { id: p.id, name: p.name, deck: toLoadout(p) };
  });
}

export function testRoom(hq = false, count = 8) {
  const game = new Mission(
    config(hq ? { map: 10, mode: 7 } : { map: 9, mode: count > 4 ? 4 : 6, difficulty: 2 }),
    20800,
  );
  const members = participants(count);
  for (const m of members) {
    game.join(m.id, m.name, m.deck);
  }
  // Only fixtures can seed a fight and stage loot without a full mission.
  const arena = (game as unknown as { a: Arena }).a;
  return { game, members, arena, send: commands(game) };
}

export interface Frame {
  world: Snapshot;
  pockets: Map<string, PrivateState>;
}

function sample(game: Mission): Frame {
  const world = gridEnemies(game.snapshot());
  const pockets = new Map<string, PrivateState>();
  for (const p of world.players) if (p.connected) pockets.set(p.id, game.privateState(p.id));
  return { world, pockets };
}

/** Deterministic room traffic, sampled every second tick. A fixture maintains
 * a horde, optionally pre-fills late-game receipts and keeps objectives alive.
 * Input, abilities, reports, effects, ownership, collection and movement are
 * processed by the same authoritative code used during normal play. */
export function* raidFrames(frames: number, foes: number, count = 8, receipts = 0): Generator<Frame> {
  const { game, arena, members, send } = testRoom(false, count);
  try {
    for (const [i, p] of members.entries()) {
      const m = arena.members.get(p.id)!;
      if (receipts) {
        for (let n = 0; n < receipts; n++) m.data.risk.push(rollLoot(arena, m, n % 11 === 0 ? 9 : -1));
        settle(arena, m, 'checkpoint');
      }
      send(p.id, { type: 'place', x: i * 3 - 10.5, y: 0, z: -5, yaw: 0, slot: i % 3 });
      send(p.id, { type: 'ready', wave: 1, choice: true });
    }
    game.drainRewards();
    yield sample(game);
    let serial = 0;
    for (let i = 1; i <= frames * 2; i++) {
      if (i === 2) {
        arena.queue = [{ kind: 0, due: 2 * frames + 900, lane: 0, boss: -1, elite: false }];
        for (const o of arena.world.objectives) o.hp = o.maxHp = 1e9;
      }
      if (count > 1 && i === 95) game.disconnect(members[1].id);
      if (count > 1 && i === 107) game.reconnect(members[1].id);
      while (arena.foes.length < foes) {
        const n = serial++;
        spawn(
          arena,
          n % 20,
          n % 10,
          n === 0 ? 9 : -1,
          n % 9 === 1,
          point((n % 17) * 1.6 - 12.8, (Math.floor(n / 17) % 14) * 1.6 + 1),
          true,
        );
      }
      for (const [index, p] of members.entries()) {
        const m = arena.members.get(p.id)!;
        m.invuln = 600;
        if (!m.view.connected) continue;
        const yaw = Math.sin(index * 0.3 + i * 0.038) * 0.62;
        game.input(p.id, {
          seq: i,
          x: Math.cos(i * 0.071 + index) * 0.45,
          z: 0,
          pitch: -0.035,
          yaw,
          fire: true,
          jump: (i + index) % 147 === 6,
          dodge: (i + index) % 200 === 33,
        });
        if (i % 35 === 3) send(p.id, { type: 'cast', slot: Math.floor(i / 35) % 4 });
        if (i % 93 === 13)
          send(p.id, {
            type: 'draw',
            points: [
              { x: 0, z: 0 },
              { x: index + 1, z: 4 },
              { x: index - 2, z: -3 },
            ],
          });
        if (i % 90 === 22) send(p.id, { type: 'weapon', slot: Math.floor(i / 90) % 2 });
        if (i === 80) send(p.id, { type: 'switch', slot: 1 + (index % 3) });
        if (i % 90 === index * 3 + 5) m.data.drops.push({ ...at(m.view), loot: rollLoot(arena, m, 9) });
        if (i % 90 === index * 3 + 7 && m.data.drops.length) {
          const id = m.data.drops[0].loot.id;
          send(p.id, { type: 'claim', id });
          send(p.id, { type: 'protect', id });
        }
        if (i % 600 === 340) settle(arena, m, 'checkpoint');
      }
      game.step();
      game.drainRewards();
      if (i % 2 === 0) yield sample(game);
    }
  } finally {
    game.dispose();
  }
}
