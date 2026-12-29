import { ModeId } from '../content/ids';
import { castle } from '../content/castle';
import { inField } from '../content/footprint';
import { npcs, validateContent } from '../content';
import {
  type Member,
  Arena,
  active,
  alive,
  at,
  buildOf,
  close,
  inPlay,
  movementStats,
  playerCount,
  still,
} from './arena';
import { area, originAttack } from './damage';
import { cast } from './abilities';
import { runEnemies } from './ai';
import { build, runDefenses } from './defenses';
import { controlText, tickMap, tickZones, useControl } from './encounters';
import { advanceLifts, cageAt } from './lifts';
import { HZ, bodyAt, move } from './move';
import { addPlayer, changeHero, clockMember, processRecovery, reconnect, updateDeck } from './party';
import { claim, collectNearby, foundSecret, protect, settle } from './rewards';
import { spawn, training } from './spawn';
import {
  actionSchema,
  configSchema,
  inputSchema,
  type Action,
  type Config,
  type HeroBuild,
  type Input,
  type Loot,
  type PrivateState,
  type Snapshot,
} from './types';
import { checkReady, finish, planRoutes, prepare, resolveWave, spawnWave, voteRoutes, voters } from './waves';
import { fire, projectiles } from './weapons';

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
    if (this.a.training) training(this.a, 20);
    else prepare(this.a);
  }
  join(id: string, name: string, deck: HeroBuild[]) {
    addPlayer(this.a, id, name, deck);
    prepare(this.a);
  }
  /** Recompute the route vote when a late join narrows the destinations.
   * Keep the active wave, enemies and random stream intact. */
  shareRegions(regions: number[]) {
    if (this.a.mode !== ModeId.Expedition && this.a.mode !== ModeId.Raid) return;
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
    const a = this.a,
      m = a.members.get(id);
    if (!m || !m.view.connected || !inPlay(m) || a.world.phase === 'victory' || a.world.phase === 'defeat')
      return false;
    const incoming = inputSchema.safeParse(frame);
    if (!incoming.success || incoming.data.seq <= m.seq) return false;
    m.seq = frame.seq;
    if (m.queue.length >= 6) m.queue.shift();
    m.queue.push(incoming.data);
    m.lastInput = a.tick;
    return true;
  }
  action(id: string, command: Action): string | null {
    const m = this.a.members.get(id);
    if (!m || !m.view.connected) return 'Reconnect first.';
    const incoming = actionSchema.safeParse(command);
    if (!incoming.success) return 'Invalid command.';
    const key = incoming.data.requestId;
    if (m.requests.has(key)) return m.requests.get(key)!;
    const result = act(this.a, m, incoming.data);
    m.requests.set(key, result);
    if (m.requests.size > 4096) m.requests.delete(m.requests.keys().next().value!);
    return result;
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
    if (a.lastNotice <= a.tick) w.notice = '';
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
function act(a: Arena, m: Member, c: Action): string | null {
  const w = a.world,
    p = m.view;
  if (!inPlay(m) || w.phase === 'defeat' || w.phase === 'victory') return 'This run has ended.';
  switch (c.type) {
    case 'switch':
      return changeHero(a, m, c.slot);
    case 'weapon': {
      const h = active(m);
      if (!alive(m)) return 'Recover before switching weapons.';
      if (h.weapon !== c.slot) {
        m.cadence = undefined;
        h.weapon = c.slot;
        h.draw = 0;
        h.block = false;
        h.reload = 0;
        h.fire = Math.max(6, h.fire);
      }
      return null;
    }
    case 'cast':
      return cast(a, m, c.slot);
    case 'place':
    case 'move':
    case 'sell':
    case 'upgrade':
    case 'target':
    case 'repair':
      return build(a, m, c);
    case 'claim':
      if (!alive(m)) return 'Recover before collecting loot.';
      return claim(a, m, c.id);
    case 'protect':
      return protect(a, m, c.id);
    case 'ping':
    case 'draw': {
      if (a.tick - m.lastPing < 9) return 'Wait before signaling again.';
      const points = c.type === 'ping' ? [{ x: c.x, z: c.z }] : c.points;
      if (points.some((q) => !inField(a.scene, q.x, q.z))) return 'Signal outside arena.';
      m.lastPing = a.tick;
      w.signals.push({ owner: p.id, points, end: a.tick + 5 * HZ });
      if (w.signals.length > 40) w.signals.shift();
      return null;
    }
    case 'ready':
      if (w.phase !== 'prep' || w.wave !== c.wave) return 'Vote expired.';
      if (a.mode === ModeId.Raid && w.wave === 1 && voters(a).length < 4)
        return 'Raids need four defenders to start.';
      p.ready = c.choice;
      return null;
    case 'route':
      if (w.phase !== 'prep' || !w.routeOptions?.length) return 'No route vote is open.';
      m.data.route = c.risk;
      voteRoutes(a);
      return null;
    case 'skip':
      if (!w.bossIntro) return 'No entrance to skip.';
      w.bossIntro = 0;
      return null;
    case 'visit': {
      const q = a.scene.visits[c.facility];
      if (!a.training || w.phase !== 'fortress' || !q || !alive(m))
        return 'Travel between rooms inside headquarters.';
      // Discard input captured at the old location, including any held Use.
      // Only a new interaction at the destination can authorize a service.
      Object.assign(p, bodyAt(q), { yaw: q.yaw, ack: m.seq });
      active(m).draw = 0;
      m.cadence = undefined;
      active(m).block = false;
      m.queue.length = 0;
      m.frame = still(p);
      m.lastInput = a.tick;
      m.slam = false;
      delete m.data.talkingTo;
      interactions(a, m, false);
      if (a.tick - m.lastVisit >= 9) {
        a.fx('portal', p, 1.1, 14, { owner: p.id });
        m.lastVisit = a.tick;
      }
      return null;
    }
    case 'dismiss':
      if (!a.training) return 'Visit headquarters first.';
      delete m.data.talkingTo;
      interactions(a, m, false);
      return null;
    case 'train':
      if (!a.training) return 'Visit the Training Grounds first.';
      if (a.tick - m.lastPing < 9) return 'Wait before resetting targets.';
      m.lastPing = a.tick;
      return training(a, c.kind);
    case 'extract':
      if (!a.risk || w.phase !== 'prep' || w.wave === 1)
        return 'Extract between waves in a high-risk activity.';
      settle(a, m, 'extract');
      p.state = 'extracted';
      p.ready = false;
      prepare(a);
      if (!playerCount(a)) finish(a, true);
      return null;
  }
}

function readInput(a: Arena, m: Member) {
  const p = m.view;
  clockMember(a, m);
  const frame = m.queue.shift() ?? (a.tick - m.lastInput > 6 ? still(p) : m.frame);
  m.frame = frame;
  p.ack = frame.seq;
  if (p.state === 'dead') return;
  const interact = !!frame.interact && !(p.held & 16);
  const objects = { world: a.world, decor: m.decor };
  const wasGrounded = p.grounded;
  const skillTicks = p.skillTicks;
  if (alive(m)) {
    move(p, frame, a.scene, movementStats(m), buildOf(m).mobility, objects);
    if (!skillTicks && p.skillTicks > 0 && frame.moveSkill === 'slam') m.slam = true;
    if (!wasGrounded && p.grounded && m.slam) {
      m.slam = false;
      if (a.mode !== ModeId.Survival && (a.inBattle || a.training)) {
        const attack = originAttack(m, 'spell', { id: -1 }, 0, p);
        attack.heavy = true;
        attack.stun = 28;
        a.fx('shock', p, 5, 14, { owner: p.id });
        area(a, attack, p, 5, 145);
      }
    }
    if (!wasGrounded && p.grounded) a.fx('jump', p, 0.5, 8, { owner: p.id });
    if (p.dodgeTicks === 8) a.fx('dash', p, 0.5, 10, { owner: p.id });
  } else {
    p.yaw = frame.yaw;
    p.pitch = frame.pitch;
    move(p, still(p), a.scene, {}, [], objects);
  }
  if (!p.connected) return;
  if (m.data.talkingTo == null && !(a.training && interact)) fire(a, m, frame);
  if (alive(m)) interactions(a, m, interact);
}
function canTalk(a: Arena, m: Member, i: number, radius: number) {
  const q = a.scene.npcs[i];
  return !!q && close(m.view, q, radius) && a.physics.clear(at(m.view, 1.35), at(q, 1.35));
}
const throneFront = { ...castle.throne, z: castle.throne.z - 1.1 };
function interactions(a: Arena, m: Member, pressed: boolean) {
  const p = m.view,
    data = m.data;
  data.prompt = '';
  if (data.talkingTo != null) {
    if (canTalk(a, m, data.talkingTo, 4)) return;
    delete data.talkingTo;
  }
  const ally = [...a.members.values()].find((c) => c !== m && c.view.state === 'down' && close(c.view, p, 3));
  if (ally) {
    data.prompt = 'Hold to revive ' + ally.view.name;
    return;
  }
  const nearby = data.drops.find((d) => close(p, d, 3.5));
  if (nearby) {
    data.prompt = 'Collect loot';
    if (pressed) claim(a, m, nearby.loot.id);
    return;
  }
  const cage = p.grounded && cageAt(a, p);
  if (cage) {
    if (a.world.liftStep == null) {
      data.prompt = cage.h < 1 ? 'Ride up to the skyway' : 'Descend to the prison';
      if (pressed) useControl(a, m, 0, { x: cage.x, y: cage.h, z: cage.z });
    }
    return;
  }
  const i = a.scene.switches.findIndex((q) => close(p, q, 3));
  if (i >= 0 && a.world.liftStep == null) {
    data.prompt = controlText(a, i);
    if (pressed) useControl(a, m, i);
    return;
  }
  const index = a.scene.secrets.findIndex((q) => close(p, q, 1.9));
  if (index >= 0 && !m.secrets.has(a.training ? index : a.world.map * 10 + index)) {
    data.prompt = a.training ? 'Explore hidden room' : 'Unseal cache and summon an echo';
    if (pressed && foundSecret(a, m, index)) {
      if (a.training) a.announce('Hidden room discovered.');
      else if (a.inBattle) spawn(a, -1, 0, (a.world.map + 9) % 10, false, undefined, false, true);
      else {
        a.bonusSummoned = true;
        prepare(a);
      }
    }
    return;
  }
  if (a.training) {
    // The throne opens the ordinary mission picker. Travel still requires
    // the same validated proposal and party vote as the map at camp.
    if (close(p, throneFront, 3.15) && a.physics.clear(at(p, 1.35), at(throneFront, 1.35))) {
      data.prompt = castle.siegePrompt;
      return;
    }
    const facility = a.scene.npcs.findIndex((_, n) => canTalk(a, m, n, 3.2));
    if (facility >= 0) {
      const npc = npcs[facility];
      if (pressed) {
        active(m).draw = 0;
        active(m).block = false;
        data.talkingTo = facility;
      } else data.prompt = 'Talk to ' + npc.name + ' · ' + npc.role;
    }
  }
}
