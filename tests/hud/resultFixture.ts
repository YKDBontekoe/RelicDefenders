import assert from 'node:assert/strict';
import { approachHeight, layout } from '../../packages/content/layout';
import { random } from '../../packages/content/random';
import { applyReward, toLoadout } from '../../packages/progression';
import { initPhysics, Mission, type Snapshot } from '../../packages/sim';
import { drop, fixture, reward } from '../progress.fixture';
import { basicHero, config } from '../sim.fixture';

await initPhysics();

const seconds = 645;

/** Split a pinned combat total over five waves, retaining the exact sum. */
function damageBars(amount: number, seed: number) {
  const rand = random(seed);
  const weights = Array.from(
    { length: Math.ceil(seconds / 10) },
    (_, i) => (0.25 + Math.sin(((i % 13) * Math.PI) / 13)) * (0.55 + rand()) * (1 + i / 80),
  );
  const sum = weights.reduce((n, w) => n + w, 0);
  let running = 0;
  return weights.map((w) => {
    const before = Math.round(running);
    running += (amount * w) / sum;
    return Math.round(running) - before;
  });
}

function battle(state: Snapshot) {
  const scene = layout(state.map, state.config.seed, state.state, state.config.mode);
  const cell = (n: number) => Math.min(15, Math.max(0, Math.floor((n / scene.bounds + 1) * 8)));
  const rand = random(state.config.seed);
  const totals = [
    [159, 18420, 27380, 5620, 2],
    [138, 21600, 16140, 4810, 1],
    [204, 39280, 12750, 9350, 0],
    [176, 31840, 10320, 6420, 3],
  ];
  for (const [i, player] of state.players.entries()) {
    const [kills, damage, defenseDamage, bossDamage, revives] = totals[i];
    const defenses = damageBars(defenseDamage, i + 10);
    const report = state.reports[player.id];
    Object.assign(report, { kills, damage, defenseDamage, bossDamage, revives, crits: 48, repairs: 320 });
    report.timeline = damageBars(damage, i + 1).map((hero, n) => [hero, defenses[n]]);
    for (const row of report.deployments ?? []) {
      row.damage = i ? defenseDamage : row.kind === 8 ? 14200 : row.kind === 10 ? 9180 : 4000;
      row.kills = i ? 64 : row.kind === 8 ? 62 : row.kind === 10 ? 38 : 17;
      for (const t of state.towers.filter((t) => t.owner === player.id && t.kind === row.kind)) {
        t.damage = row.damage / row.placed;
        t.kills = row.kills / row.placed;
      }
    }
    for (let k = 0; k < kills; k++) {
      const lane = scene.lanes[k % scene.lanes.length];
      const { x, z } = lane[Math.floor(rand() * lane.length)];
      state.heat[cell(z) * 16 + cell(x)]++;
    }
  }
  state.objectives[0].hp = 1124;
  state.phase = 'victory';
  state.wave = state.waves;
  state.tick = seconds * 30;
  state.remaining = 0;
}

/** Offline report only. Use actual placements, equipment rolls, XP and salvage settlement. */
export function victoryFixture() {
  const { p: owner, h, ctx } = fixture(2);
  owner.name = h.name = 'Isen';
  owner.weapons[0] = 500;
  owner.weapons[1] = 156;
  owner.items[0].sockets[0] = owner.runes[0].id;
  owner.runes[0].kind = 0;
  owner.items[1].tier = 2;
  owner.lootRules = { tiers: [0] };
  const prior = structuredClone(owner);
  const cfg = config({ runId: ctx.uuid() });
  const scene = layout(cfg.map, cfg.seed, 0, cfg.mode);
  const game = new Mission(cfg);
  try {
    game.join(owner.id, owner.name, toLoadout(owner));
    game.join('guard', 'Bram', [basicHero(0)]);
    game.join('mage', 'Lyra', [basicHero(1)]);
    game.join('hunter', 'Vale', [basicHero(3)]);
    const seats = game.snapshot().players;
    for (const [i, slot, x, z] of [
      [0, 0, -23, 14],
      [0, 0, 9, 10],
      [0, 1, 24, -8],
      [0, 2, -10, 12],
      [1, 1, -29, -3],
      [2, 1, 12, 24],
      [3, 0, -9, -9],
    ]) {
      const y = approachHeight(scene, x, z);
      assert.equal(
        game.action(seats[i].id, { type: 'place', x, y, z, slot, yaw: Math.PI, requestId: ctx.uuid() }),
        null,
      );
    }
    const state = structuredClone(game.snapshot());
    const info = structuredClone(game.privateState(owner.id));
    battle(state);
    // Two Epic armor pieces, two Rare accessories, three Uncommon drops, two salvaged weapons.
    info.banked = [45281, 5605, 3703, 3385, 153, 6, 1080, 37, 66].map((seed, index) =>
      drop(owner, {
        seed,
        id: ctx.uuid(),
        source: index ? 'enemy' : 'boss',
        boss: index ? -1 : 0,
        roll: { level: 1, target: -1, pity: 0 },
      }),
    );
    const gains = { xp: 625, gold: 583, essence: 84, crystals: 1, valor: 3 };
    info.secured = { ...gains, count: info.banked.length, lost: 0 };
    const grant = reward(owner, {
      ...gains,
      config: cfg,
      partySize: seats.length,
      seconds,
      loot: info.banked,
      stats: state.reports[owner.id],
      weapons: { 0: 710, 1: 180 },
      defenses: { 8: 710, 9: 200, 10: 459 },
      kills: { 0: 129, 1: 30 },
    });
    applyReward(owner, grant, ctx);
    return { state, info, prior, owner };
  } finally {
    game.dispose();
  }
}
