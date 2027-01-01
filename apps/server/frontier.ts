import { estateAccount } from '../../packages/progression/estate';
import { randomUUID } from 'node:crypto';
import { missionLoot, requireRule } from '../../packages/progression/loot';
import type { GameStore } from '../../packages/db';
import type { Profile } from '../../packages/progression/types';
import type { FrontierStore } from '../../packages/db/frontier';
import { biomeAt, field, cellKey, type Cell } from '../../packages/content/frontier/land';
import { metres } from '../../packages/content/frontier/placement';
import { destination } from '../../packages/content/frontier/roads';
import { siegeRules } from '../../packages/content/frontier/siege';
import { castleRules } from '../../packages/content/frontier/rules';
import { FrontierWorld } from '../../packages/sim/frontier/world';
import type { Siege } from '../../packages/sim/frontier/siege';
import type { Member } from '../../packages/sim/arena';
import { raiseLevels } from '../../packages/sim/party';
import type {
  Action,
  Config,
  FrontierCommand,
  HeroBuild,
  Input,
  PrivateState,
  Reward,
  Snapshot,
} from '../../packages/sim/types';
import { startFixedSteps } from './timestep';
import { metrics } from './metrics';
import { log } from './log';
import { settledCastle, stepField } from './observability/castles';
import { Strongholds } from './strongholds';
import { liveRewards } from './mission';

const radius = field.view + castleRules.reserve + field.chunk * 2;
const sector = (at: Cell) => ({ x: Math.floor(at.x / field.chunk), z: Math.floor(at.z / field.chunk) });
const secured = (result: { wave: number; gold: number }) =>
  'Secured wave ' + result.wave + ' · ' + result.gold + ' gold';

/** One process-wide world, independent of how many rooms are connected or who leads a party. */
export class FrontierHost {
  private scans = new Map<string, Promise<void>>();
  private changing = new Set<string>();
  private seen = new Set<string>();
  private work = new Set<Promise<void>>();
  private stop?: () => void;
  private readonly holds: Strongholds;
  private constructor(
    readonly store: FrontierStore,
    readonly world: FrontierWorld,
  ) {
    this.holds = new Strongholds(store, world, this.changing);
  }
  static async open(game: Pick<GameStore, 'frontier' | 'profile'>) {
    const store = game.frontier;
    const land = await store.land();
    const world = new FrontierWorld(land, randomUUID(), liveRewards());
    const host = new FrontierHost(store, world);
    world.now = Date.now();
    const interrupted = await store.battles();
    for (const save of interrupted) world.field.world.tick = Math.max(world.tick, save.battle!.tick);
    for (const save of interrupted) {
      // Early checkpoints predate the per-defender list. Only a missing list needs the
      // permanent unlock ledger. An empty list means no designs were known on entry.
      for (const defender of save.battle!.defenders) {
        if (defender.knownPlans) continue;
        const { estate } = await store.personal(defender.hero.id);
        defender.knownPlans = siegeRules.prizes.filter((kind) => estate.rewards.includes(kind));
      }
      world.load(save);
      // Offline owners still earn an unclaimed haul. Recreate their private drop rolls
      // before the first tick of a recovered siege, including any defenders still away.
      const battle = world.sieges.owners.get(save.owner)!;
      for (const [id, member] of battle.a.members) {
        const profile = await game.profile(id, 'eternal');
        member.lootContext = host.rolls(id, () => profile);
      }
    }
    host.stop = startFixedSteps(
      (tick) => host.advance(tick),
      (lost) => {
        metrics.dropped += lost;
      },
    );
    return host;
  }
  rolls(id: string, read: () => Profile) {
    return missionLoot(read, () => this.world.sieges.byMember.get(id)?.seat.get(id)?.spoils.loot);
  }
  async prepare(id: string) {
    const saved = await this.store.personal(id);
    this.world.load(saved);
    const at = this.world.explorers.get(id)?.member.view ?? saved.estate.position ?? field.spawn;
    await this.scan(at);
  }
  async execute(party: string, id: string, command: FrontierCommand) {
    const { action, revision, request } = command;
    const owner = this.world.sieges.target(id, action);
    await this.holds.wait(owner);
    requireRule(!this.changing.has(id) && !this.changing.has(owner), 'Wait for your last order to finish.');
    this.changing.add(id);
    this.changing.add(owner);
    const battle = this.world.sieges.owners.get(owner);
    try {
      if (action.type === 'survey') {
        const origin = this.world.surveyOrigin(party, id, command);
        const plot = await this.store.survey(this.world.terrain, origin);
        requireRule(plot, 'Land nearby is crowded. Try another district.');
        const message =
          'Follow the lights for ' +
          Math.round(metres(plot, origin)) +
          ' m to open land. The site is still unreserved.';
        return { plot, message, revision, profiles: [] };
      }
      if (action.type === 'ride' || action.type === 'travel' || action.type === 'circuit') {
        const save = this.world.estates.get(id);
        if (action.type === 'travel' && save) {
          const stop = destination(save.estate, action.to);
          requireRule(stop, 'Discover the destination first.');
          await this.scan(stop);
          this.world.towns.sync(this.world.field);
        }
        const message = this.world.travel(party, id, command);
        return { message, revision, profiles: [] };
      }
      const closing =
        action.type === 'secure' && battle
          ? this.world.sieges.secure(party, id, revision, action.wave, Date.now())
          : undefined;
      if (closing && battle) battle.pending = true;
      let message = 'This order was already processed.';
      const result = await this.store.change({
        owner,
        request,
        revision,
        kind: action.type,
        run: battle?.b.id,
        grants: closing?.grants,
        territory: action.type === 'claim' || action.type === 'relocate',
        apply: (profile, now, source) => {
          if (closing) {
            message = secured(closing.record);
            return closing.save;
          }
          requireRule(action.type !== 'secure', 'This siege has ended.');
          const proposed = this.world.change(
            party,
            id,
            command,
            estateAccount(profile, source),
            now,
            randomUUID(),
          );
          if (battle) battle.pending = true;
          message = proposed.message;
          return proposed.save;
        },
      });
      if (!result.duplicate && closing && battle) settledCastle(battle, closing.record);
      this.world.load(result.save);
      if (!result.duplicate && closing)
        for (const grant of closing.grants)
          this.world.sieges.unlock(grant.reward.playerId, grant.plans, this.world.estates);
      return { message, revision: result.save.estate.revision, profiles: result.profiles };
    } catch (error) {
      return await this.confirmCashOut(battle, command, error);
    } finally {
      if (battle) battle.pending = false;
      this.changing.delete(id);
      this.changing.delete(owner);
    }
  }
  private async confirmCashOut(
    battle: Siege | undefined,
    { action, revision }: FrontierCommand,
    error: unknown,
  ) {
    if (action.type !== 'secure' || !battle?.pending) throw error;
    const save = await this.holds.afterFailure(battle, revision, error);
    const record = save?.estate.history.records[0];
    if (!save || save.battle || !record || record.lost || record.wave !== action.wave) throw error;
    return { message: secured(record), revision: save.estate.revision, profiles: [] };
  }
  private scan(p: Cell) {
    const cell = sector(p),
      key = cellKey(cell);
    const active = this.scans.get(key);
    if (active) return active;
    const at = { x: (cell.x + 0.5) * field.chunk, z: (cell.z + 0.5) * field.chunk };
    const task = this.store
      .nearby(at, radius)
      .then((saves) => {
        for (const saved of saves) this.world.load(saved);
      })
      .finally(() => this.scans.delete(key));
    this.scans.set(key, task);
    return task;
  }
  private advance(tick: number) {
    const world = this.world;
    stepField(world, tick, Date.now());
    this.holds.step(tick);
    if (tick % 10) return;
    const visible = new Set<string>();
    for (const { member } of world.explorers.values()) {
      const p = member.view;
      const key = cellKey(sector(p));
      visible.add(key);
      if (!this.seen.has(key))
        void this.scan(p).catch(() => {
          this.seen.delete(key);
          log('frontier_load_error', {});
        });
    }
    this.seen = visible;
    if (tick % 300 === 0) this.unload();
  }
  private unload() {
    const { estates, explorers } = this.world;
    for (const [id, save] of estates) {
      if (explorers.has(id) || save.battle || this.changing.has(id)) continue;
      const t = save.estate.castle ?? save.estate.ruins;
      if (
        t &&
        [...explorers.values()].some(
          (e) => Math.hypot(e.member.view.x - t.x, e.member.view.z - t.z) < radius + field.chunk,
        )
      )
        continue;
      this.world.unload(id);
    }
  }
  leave(party: string, id: string) {
    const seat = this.world.explorers.get(id);
    if (seat?.party !== party) return;
    const { x, z } = seat.member.view;
    const save = this.world.estates.get(id);
    if (save && !save.battle && !this.world.sieges.byMember.has(id)) {
      save.estate.position = { x, z };
      const task = this.store
        .position(id, { x, z })
        .catch(() => {
          log('frontier_save_error', {});
        })
        .finally(() => this.work.delete(task));
      this.work.add(task);
    }
    this.world.leave(party, id);
  }
  async close() {
    this.stop?.();
    await Promise.allSettled([...this.scans.values(), ...this.work]);
    await this.holds.close();
    this.world.dispose();
  }
}

/** Adapt the shared simulation to the room interface without advancing time per room. */
export class FrontierParty {
  private roster = new Set<string>();
  constructor(
    readonly host: FrontierHost,
    readonly config: Config,
  ) {}
  private get world() {
    return this.host.world;
  }
  get status() {
    const busy = [...this.roster].some((id) => this.world.explorers.get(id)?.arena !== this.world.field);
    return { map: this.config.map, phase: busy ? ('combat' as const) : ('prep' as const), wave: 1 };
  }
  /** Resolve the active seat only. Other parties may be in view at the same time. */
  played(id: string) {
    const seat = this.world.explorers.get(id);
    if (seat?.party !== this.config.runId || !seat.member.view.connected) return;
    const p = seat.member.view;
    return { map: biomeAt(this.world.terrain, p.x, p.z), hero: p.deck[p.active]?.classId ?? -1 };
  }
  get beforeFirstWave() {
    return this.status.phase === 'prep';
  }
  join(id: string, name: string, deck: HeroBuild[]) {
    this.world.join(this.config.runId, id, name, deck, []);
    this.roster.add(id);
  }
  blocks(id: string, ids: string[]) {
    const seat = this.world.explorers.get(id);
    if (seat) seat.blocked = new Set(ids);
  }
  disconnect(id: string) {
    this.world.connect(id, false);
  }
  reconnect(id: string) {
    this.world.connect(id, true);
  }
  rename(id: string, name: string) {
    const seat = this.world.explorers.get(id);
    if (seat) seat.member.view.name = name;
    const save = this.world.estates.get(id);
    if (save) save.name = name;
  }
  raiseLevels(id: string, heroes: readonly { id: string; level: number }[]) {
    const seat = this.world.explorers.get(id);
    if (seat) raiseLevels(seat.member, heroes, seat.arena.tick);
  }
  leave(id: string) {
    this.roster.delete(id);
    this.host.leave(this.config.runId, id);
  }
  setLootContext(id: string, context: Member['lootContext']) {
    const seat = this.world.explorers.get(id);
    if (seat) seat.member.lootContext = context;
  }
  input(id: string, frame: Input) {
    return this.world.input(id, frame);
  }
  action(id: string, cmd: Action) {
    return this.world.action(id, cmd);
  }
  frame(id: string, prev?: Snapshot) {
    return this.world.frame(id, this.config, prev);
  }
  privateState(id: string, prev?: PrivateState) {
    return this.world.privateState(id, prev);
  }
  // Membership may end before a siege. Its final grants are committed together by the host.
  drainRewards(): Reward[] {
    return [];
  }
  canEquipAfterVictory() {
    return false;
  }
  hasDeparted() {
    return false;
  }
  dispose() {
    for (const id of this.roster) this.leave(id);
  }
}
