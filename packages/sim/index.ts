import type { RewardInputs } from './streams';
import { impactOf } from '../content/impact';
import { validateContent, EnemyId } from '../content';
import { submitAction } from './actions';
import { canPause } from './build';
import { type Member, type StepTiming, Arena, alive, inPlay, playerCount } from './arena';
import { runEnemies } from './ai';
import { runDefenses, upgradePreview } from './defenses';
import { tickMap, tickZones } from './encounters';
import { enqueue, readInput } from './input';
import { confirmedBody } from './catchup';
import { recallPet, tickPets } from './companions';
import { collectCore } from './cores';
import { canTalk } from './interactions';
import { advanceLifts } from './lifts';
import { addPlayer, processRecovery, raiseLevels, reconnect, updateDeck } from './party';
import { privateView } from './private';
import { settle } from './rewards';
import { planJourney } from './route';
import { visitStop } from './stops';
import { training } from './spawn';
import {
  configSchema,
  type Action,
  type Config,
  type HeroBuild,
  type Input,
  type PrivateState,
  type Snapshot,
  type WeaponHits,
} from './types';
import {
  checkReady,
  finish,
  prepare,
  resolveWave,
  spawnWave,
  syncCountdown,
  tickJourney,
  voters,
} from './waves';
import { projectiles } from './weapons';

export * from './types';
export { initPhysics } from './physics';
export { HZ, move } from './move';
export { validatePlacement, improveCost, repairCost, sellValue } from './build';

validateContent();

// A profile of a busy raid puts structuredClone ahead of the AI. These
// tables have no nested references. A future nested field fails this constraint.
function detached<T extends { [K in keyof T]: string | boolean | number | undefined }>(row: T): T {
  return { ...row };
}
function stage(a: Arena, name: 'spawn' | 'ai' | 'towers' | 'projectiles', run: (arena: Arena) => void) {
  const sample = a.timing;
  if (!sample) return run(a);
  const started = sample.now();
  run(a);
  sample[name] += sample.now() - started;
}

/** Clear the notice and the named core reveal once their time is over. */
function expireNotices(a: Arena) {
  const w = a.world;
  if (a.lastNotice <= a.tick) {
    w.notice = '';
    delete w.noticeBoss;
  }
  if (w.relic && w.relic.end <= a.tick) delete w.relic;
}
/** One authoritative 30 Hz room. The caller owns persistence and the transport. */
export class Mission {
  private readonly a: Arena;
  private disposed = false;
  constructor(config: Config, day?: number, readySeconds?: number, rewards?: RewardInputs) {
    this.a = new Arena(configSchema.parse(config), day, readySeconds, rewards);
    if (this.a.training) training(this.a, EnemyId.TrainingDummy);
    else prepare(this.a);
  }
  join(id: string, name: string, deck: HeroBuild[]) {
    addPlayer(this.a, id, name, deck);
    syncCountdown(this.a);
    prepare(this.a);
    visitStop(this.a, id);
  }
  /** A defender who left a mission cannot receive another starting budget on the same run. */
  hasDeparted(id: string) {
    return this.a.departed.has(id);
  }
  /** Recompute the route vote when a late join narrows the destinations.
   * Keep the active wave, enemies and random stream intact. */
  shareRegions(regions: number[]) {
    if (this.a.activity.rules.route === 'none') return;
    this.a.routePool = [...regions];
    planJourney(this.a);
  }
  disconnect(id: string) {
    const m = this.a.members.get(id);
    if (m) {
      reconnect(m, false);
      syncCountdown(this.a);
    }
  }
  reconnect(id: string) {
    const m = this.a.members.get(id);
    if (!m) throw Error('Seat expired.');
    reconnect(m, true);
    syncCountdown(this.a);
  }
  /** Apply the account name already accepted by the profile service.
   * A reserved seat keeps this name through the next reconnect. */
  rename(id: string, name: string) {
    const m = this.a.members.get(id);
    if (m) m.view.name = name;
  }
  /** Show levels from a saved reward to the whole party. */
  raiseLevels(id: string, heroes: readonly { id: string; level: number }[]) {
    const m = this.a.members.get(id);
    if (m && !this.a.training) raiseLevels(m, heroes, this.a.tick);
  }
  updateDeck(id: string, deck: HeroBuild[]) {
    const m = this.a.members.get(id);
    if (m) updateDeck(this.a, m, deck);
  }
  /** Only a connected participant may change equipment during a victory interval. */
  canEquipAfterVictory(id: string) {
    const m = this.a.members.get(id);
    return this.a.world.phase === 'postmatch' && !!m?.view.connected && inPlay(m);
  }
  leave(id: string) {
    const a = this.a,
      m = a.members.get(id);
    if (!m) return;
    if (a.world.phase === 'prep' || a.inBattle) settle(a, m, 'leave');
    recallPet(a, m);
    a.members.delete(id);
    m.view.state = 'extracted';
    if (!a.training) a.departed.add(id);
    for (const t of a.structures)
      if (t.owner === m) {
        if (a.training) t.view.hp = 0;
        else t.view.ownerName = m.view.name;
      }
    a.sweep();
    a.world.players = a.world.players.filter((p) => p.id !== id);
    delete a.world.reports[id];
    syncCountdown(a);
    prepare(a);
    if (!playerCount(a) && a.members.size && !a.training) finish(a, false);
  }
  /** Use only furnishings visible to this visitor, including after a host handoff. */
  setDecor(id: string, decor: Member['decor']) {
    const m = this.a.members.get(id);
    if (m && this.a.training) m.decor = decor;
  }
  /** Snapshot recipient-specific level, pity and targeting only when creating a floor item. */
  setLootContext(id: string, context: Member['lootContext']) {
    const m = this.a.members.get(id);
    if (m) m.lootContext = context;
  }
  /** One accepted frame can affect one movement step. A backlog never buys extra speed. */
  input(id: string, frame: Input): boolean {
    return enqueue(this.a, id, frame);
  }
  action(id: string, command: Action): string | null {
    return submitAction(this.a, id, command);
  }
  get beforeFirstWave() {
    return this.a.world.phase === 'prep' && this.a.world.wave === 1;
  }
  /** Authoritative phase and region between replication ticks without cloning the entire battle. */
  get status() {
    const { phase, wave, map } = this.a.world;
    return { phase, wave, map };
  }
  /** Count all live floor items, including reserved seats, without cloning
   * private state or disclosing the recipient or roll to any other player. */
  get dropCount() {
    let total = 0;
    for (const member of this.a.members.values()) total += member.data.drops.length;
    return total;
  }
  step(holdStart = false, timing?: StepTiming) {
    const a = this.a,
      w = a.world;
    if (this.disposed || w.phase === 'victory' || w.phase === 'defeat' || !a.members.size) return;
    const online = voters(a);
    if (!online.length) return;
    if (w.paused) {
      if (canPause(w)) return;
      // Someone joined, so the battle belongs to more than one player.
      delete w.paused;
    }
    w.tick++;
    advanceLifts(a);
    expireNotices(a);
    tickJourney(a, online);
    if ((!holdStart || !this.beforeFirstWave) && checkReady(a, online)) return;
    a.timing = timing;
    if (a.inBattle) stage(a, 'spawn', spawnWave);
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    if (a.delayed.length) a.delayed = a.delayed.filter((d) => d.at > a.tick);
    for (const m of a.members.values())
      if (inPlay(m)) {
        readInput(a, m);
        collectCore(m);
      }
    if (a.inBattle || a.training) {
      if (a.inBattle) {
        tickZones(a);
        tickMap(a);
      }
      stage(a, 'towers', runDefenses);
      tickPets(a);
      stage(a, 'projectiles', projectiles);
      stage(a, 'ai', runEnemies);
      for (const m of a.members.values())
        if (inPlay(m)) {
          processRecovery(a, m);
        }
    }
    a.timing = undefined;
    a.sweep();
    if (a.inBattle) resolveWave(a);
  }
  /** Detach only this tick's confirmed weapon contacts, grouped by the firing seat. */
  weaponHits() {
    const { effects, config, map, tick, paused } = this.a.world;
    // This tick's contacts were already delivered before the wave was held.
    if (paused) return;
    let batches: Map<string, WeaponHits> | undefined;
    for (const f of effects) {
      if (
        f.start !== tick ||
        f.kind !== 'spark' ||
        !f.owner ||
        !f.amount ||
        f.hostile ||
        f.victim == null ||
        impactOf(f)?.source !== 'weapon'
      )
        continue;
      batches ??= new Map();
      let batch = batches.get(f.owner);
      if (!batch) {
        batch = { runId: config.runId, map, tick, hits: [] };
        batches.set(f.owner, batch);
      }
      if (batch.hits.length < 32) batch.hits.push({ ...f });
    }
    return batches;
  }
  snapshot(): Snapshot {
    const world = this.a.world;
    const frame = structuredClone({
      ...world,
      enemies: [],
      towers: [],
      projectiles: [],
      effects: [],
    } as Snapshot);
    frame.enemies = world.enemies.map(detached);
    this.a.statusCues(frame);
    frame.towers = world.towers.map(detached);
    frame.projectiles = world.projectiles.map(detached);
    frame.effects = world.effects.map((effect) => {
      const row = { ...effect };
      if (row.to) row.to = detached(row.to);
      return row;
    });
    return frame;
  }
  /** Attach replay timing and build-menu projections only to frames sent to players. */
  roomSnapshot(): Snapshot {
    const frame = this.snapshot();
    for (const p of frame.players) {
      const m = this.a.members.get(p.id);
      const confirmed = m && confirmedBody(m);
      if (confirmed) p.confirmed = confirmed;
    }
    for (const structure of this.a.structures) {
      const quote = upgradePreview(structure);
      if (quote) (frame.upgrades ??= {})[structure.view.id] = quote;
    }
    return frame;
  }
  /** Revalidate a live conversation immediately before a steward service runs. */
  talkingTo(id: string): number | undefined {
    const m = this.a.members.get(id);
    if (this.disposed || !m?.view.connected || !alive(m) || !this.a.training) return;
    const i = m.data.talkingTo;
    if (i != null && canTalk(this.a, m, i, 4)) return i;
  }
  /** Supply only this recipient's previous delivered frame to reuse unchanged receipts. */
  privateState(id: string, previous?: PrivateState): PrivateState {
    const m = this.a.members.get(id);
    if (!m) throw Error('Not a member of this mission.');
    const { xp, gold, essence, crystals, valor } = m.earn;
    const frame = privateView(m.data, previous);
    frame.pending = {
      xp,
      gold,
      essence,
      crystals,
      valor,
      ...(m.earn.shards ? { shards: m.earn.shards } : {}),
    };
    return frame;
  }
  drainRewards() {
    return this.a.rewards.splice(0);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.a.dispose();
  }
}
