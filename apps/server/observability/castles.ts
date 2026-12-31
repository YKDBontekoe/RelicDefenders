import type { SiegeRecord } from '../../../packages/content/frontier/estate';
import { cellKey, cellsAround, field, type Cell } from '../../../packages/content/frontier/land';
import { challenges, siegeRules } from '../../../packages/content/frontier/siege';
import { parts, cores, castleRules } from '../../../packages/content/frontier/rules';
import { defenses } from '../../../packages/content/defenses';
import type { FrontierWorld } from '../../../packages/sim/frontier/world';
import type { Siege } from '../../../packages/sim/frontier/siege';
import { HZ } from '../../../packages/sim/move';
import { measure } from './measurements';

const fieldSample = {
  open_world_chunks: 0,
  open_world_castles: 0,
  open_world_sieges: 0,
  open_world_enemies: 0,
  open_world_defenses: 0,
  open_world_ruins: 0,
  open_world_explorers: 0,
};
for (const result of ['cash_out', 'defeat'])
  for (const owner of ['present', 'away']) measure.castleResult.initialize({ result, owner });
for (const kind of ['investment', 'gross', 'expenses', 'lost', 'rebuild'])
  measure.castleGold.initialize({ kind });
for (const risk of Object.keys(challenges)) measure.castleRisk.initialize({ risk });
for (const result of ['reached', 'cleared']) measure.castleBoss.initialize({ result });

/** Only numeric gauges from the single world process. Dormant holdings are not active castles. */
export function currentField() {
  return fieldSample;
}
function population(world: FrontierWorld) {
  const chunks = new Set<string>();
  const visit = (p: Cell, r: number) => {
    for (const cell of cellsAround(p, r)) chunks.add(cellKey(cell));
  };
  let explorers = 0,
    enemies = world.field.foes.length,
    towers = 0,
    castles = 0,
    ruins = 0;
  for (const { member } of world.explorers.values())
    if (member.view.connected) {
      explorers++;
      visit(member.view, field.active);
    }
  for (const { a, c } of world.sieges.owners.values()) {
    visit(c, cores[c.level - 1].radius + castleRules.approach);
    enemies += a.foes.length;
    towers += a.structures.length;
  }
  for (const { estate } of world.estates.values()) {
    if (estate.castle) castles++;
    if (estate.ruins) ruins++;
  }
  Object.assign(fieldSample, {
    open_world_chunks: chunks.size,
    open_world_castles: castles,
    open_world_sieges: world.sieges.owners.size,
    open_world_enemies: enemies,
    open_world_defenses: towers,
    open_world_ruins: ruins,
    open_world_explorers: explorers,
  });
}

/** Sample path and target selection once per simulation second. Time an active world step
 * only once, regardless of how many independent rooms are receiving its snapshots. */
export function stepField(world: FrontierWorld, tick: number, now: number) {
  const active = world.explorers.size || world.sieges.owners.size;
  const sample = tick % HZ === 0;
  if (!active) {
    world.step(now);
    if (sample) population(world);
    return;
  }
  const start = performance.now();
  const timing = sample
    ? { now: () => performance.now(), spawn: 0, path: 0, ai: 0, towers: 0, projectiles: 0 }
    : undefined;
  if (timing) {
    world.field.timing = timing;
    for (const fight of world.sieges.owners.values()) fight.a.timing = timing;
  }
  try {
    world.step(now);
  } finally {
    if (timing) {
      world.field.timing = undefined;
      for (const fight of world.sieges.owners.values()) fight.a.timing = undefined;
    }
  }
  measure.fieldTick.record(performance.now() - start);
  if (timing) {
    measure.fieldPath.record(timing.path);
    population(world);
  }
}

function losses(siege: Siege, lost: boolean) {
  const counts = new Map(Object.entries(siege.b.deaths));
  if (lost) {
    counts.set('core', 1);
    for (const p of siege.c.parts) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  }
  for (const [kind, count] of counts)
    if (kind === 'defense' || kind === 'core' || Object.hasOwn(parts, kind))
      measure.castleLoss.record(count, { kind });
}
function defensesUsed(siege: Siege) {
  for (const m of siege.a.members.values()) {
    for (const row of m.data.report.deployments ?? []) {
      const kind = defenses[row.kind]?.name;
      if (!kind) continue;
      for (const effect of ['damage', 'kills', 'repairs', 'healing', 'control', 'assists'] as const) {
        const value = row[effect];
        if (value) measure.castleTower.record(value, { kind, effect });
      }
    }
  }
}

/** Observe committed, unique outcomes. Private gear rolls, account identifiers, player
 * names, arbitrary text, coordinates and party identifiers never become metric labels. */
export function settledCastle(fight: Siege, record: SiegeRecord) {
  try {
    outcome(fight, record);
  } catch {
    // A missing sample must never suppress the committed payout or its receipt.
    measure.errors.record(1, { source: 'castle' });
  }
}
function outcome(fight: Siege, record: SiegeRecord) {
  const { a, b } = fight;
  const result = record.lost ? 'defeat' : 'cash_out';
  const owner = a.members.get(b.owner)?.view.connected ? 'present' : 'away';
  measure.castleResult.record(1, { result, owner });
  measure.castleWave.record(record.wave, { result });
  measure.castleParty.record(b.defenders.length);
  for (const risk of b.risks) if (Object.hasOwn(challenges, risk)) measure.castleRisk.record(1, { risk });
  if (b.startingInvestment != null) measure.castleGold.record(b.startingInvestment, { kind: 'investment' });
  measure.castleGold.record(record.gold, { kind: 'gross' });
  measure.castleGold.record(record.repairs + record.rebuilt, { kind: 'expenses' });
  measure.castleGold.record(record.destroyedValue ?? 0, { kind: 'lost' });
  measure.castleBoss.record(Math.floor(b.wave / siegeRules.restoreEvery), { result: 'reached' });
  measure.castleBoss.record(Math.floor(record.wave / siegeRules.restoreEvery), { result: 'cleared' });
  losses(fight, record.lost);
  defensesUsed(fight);
}
