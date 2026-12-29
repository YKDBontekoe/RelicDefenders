import { validateContent, EnemyId } from '../content';
import { submitAction } from './actions';
import { type Member, Arena, alive, inPlay, playerCount } from './arena';
import { runEnemies } from './ai';
import { runDefenses } from './defenses';
import { tickMap, tickZones } from './encounters';
import { enqueue, readInput } from './input';
import { canTalk } from './interactions';
import { advanceLifts } from './lifts';
import { addPlayer, processRecovery, reconnect, updateDeck } from './party';
import { collectNearby, settle } from './rewards';
import { training } from './spawn';
import {
  configSchema,
  type Action,
  type Config,
  type HeroBuild,
  type Input,
  type Loot,
  type PrivateState,
  type Snapshot,
} from './types';
import { checkReady, finish, planRoutes, prepare, resolveWave, spawnWave, voters } from './waves';
import { projectiles } from './weapons';

export * from './types';
export { initPhysics } from './physics';
export { HZ, move } from './move';
export { validatePlacement, improveCost, repairCost, sellValue } from './build';

validateContent();
/** One authoritative 30 Hz room. The caller owns persistence and the transport. */
export class Mission {
  private readonly a: Arena;
  private disposed = false;
  constructor(config: Config, day?: number) {
    this.a = new Arena(configSchema.parse(config), day);
    if (this.a.training) training(this.a, EnemyId.TrainingDummy);
    else prepare(this.a);
  }
  join(id: string, name: string, deck: HeroBuild[]) {
    addPlayer(this.a, id, name, deck);
    prepare(this.a);
  }
  /** Recompute the route vote when a late join narrows the destinations.
   * Keep the active wave, enemies and random stream intact. */
  shareRegions(regions: number[]) {
    if (this.a.activity.rules.route === 'none') return;
    this.a.routePool = [...regions];
    planRoutes(this.a);
  }
  disconnect(id: string) {
    const m = this.a.members.get(id);
    if (m) reconnect(m, false);
  }
  reconnect(id: string) {
    const m = this.a.members.get(id);
    if (!m) throw Error('Seat expired.');
    reconnect(m, true);
  }
  /** Apply the account name already accepted by the profile service.
   * A reserved seat keeps this name through the next reconnect. */
  rename(id: string, name: string) {
    const m = this.a.members.get(id);
    if (m) m.view.name = name;
  }
  updateDeck(id: string, deck: HeroBuild[]) {
    const m = this.a.members.get(id);
    if (m) updateDeck(this.a, m, deck);
  }
  leave(id: string) {
    const a = this.a,
      m = a.members.get(id);
    if (!m) return;
    if (a.world.phase === 'prep' || a.inBattle) settle(a, m, 'leave');
    a.members.delete(id);
    m.view.state = 'extracted';
    if (!a.training) a.departed.add(id);
    else for (const t of a.structures) if (t.owner === m) t.view.hp = 0;
    a.sweep();
    a.world.players = a.world.players.filter((p) => p.id !== id);
    delete a.world.reports[id];
    prepare(a);
    if (!playerCount(a) && a.members.size && !a.training) finish(a, false);
  }
  /** Use only furnishings visible to this visitor, including after a host handoff. */
  setDecor(id: string, decor: Member['decor']) {
    const m = this.a.members.get(id);
    if (m && this.a.training) m.decor = decor;
  }
  setAutoPickup(id: string, accept: (loot: Loot) => boolean) {
    const m = this.a.members.get(id);
    if (m) m.auto = accept;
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
  step(holdStart = false) {
    const a = this.a,
      w = a.world;
    if (
      this.disposed ||
      w.phase === 'victory' ||
      w.phase === 'defeat' ||
      !a.members.size ||
      !voters(a).length
    )
      return;
    w.tick++;
    advanceLifts(a);
    if (a.lastNotice <= a.tick) {
      w.notice = '';
      delete w.noticeBoss;
    }
    if (!holdStart || !this.beforeFirstWave) checkReady(a);
    if (a.inBattle) spawnWave(a);
    for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
    if (a.delayed.length) a.delayed = a.delayed.filter((d) => d.at > a.tick);
    for (const m of a.members.values()) if (inPlay(m)) readInput(a, m);
    if (a.inBattle || a.training) {
      if (a.inBattle) {
        tickZones(a);
        tickMap(a);
      }
      runDefenses(a);
      projectiles(a);
      runEnemies(a);
      for (const m of a.members.values())
        if (inPlay(m)) {
          processRecovery(a, m);
          if (alive(m) && m.view.connected && m.data.drops.length) collectNearby(a, m);
        }
    }
    a.sweep();
    if (a.inBattle) resolveWave(a);
  }
  snapshot(): Snapshot {
    return structuredClone(this.a.world);
  }
  /** Revalidate a live conversation immediately before a steward service runs. */
  talkingTo(id: string): number | undefined {
    const m = this.a.members.get(id);
    if (this.disposed || !m?.view.connected || !alive(m) || !this.a.training) return;
    const i = m.data.talkingTo;
    if (i != null && canTalk(this.a, m, i, 4)) return i;
  }
  privateState(id: string): PrivateState {
    const m = this.a.members.get(id);
    if (!m) throw Error('Not a member of this mission.');
    const { xp, gold, essence, crystals, valor } = m.earn;
    return structuredClone({ ...m.data, pending: { xp, gold, essence, crystals, valor } });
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
